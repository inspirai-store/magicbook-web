package handlers

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
)

// ImportQueueKey Redis 队列 key
const ImportQueueKey = "task:queue:import"

// CreateImportTask 创建导入任务
func CreateImportTask(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		// 从 JWT 获取当前用户 ID
		var creatorID uint
		if userID, exists := c.Get("user_id"); exists {
			creatorID = uint(userID.(float64))
		}

		// 获取上传的 ZIP 文件
		file, err := c.FormFile("file")
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "获取文件失败"})
			return
		}

		// 验证文件类型
		if file.Header.Get("Content-Type") != "application/zip" &&
			file.Header.Get("Content-Type") != "application/x-zip-compressed" &&
			file.Header.Get("Content-Type") != "application/octet-stream" {
			// 放宽验证，某些浏览器可能发送 octet-stream
		}

		// 打开文件
		f, err := file.Open()
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "读取文件失败"})
			return
		}
		defer f.Close()

		// 读取文件内容
		fileData := make([]byte, file.Size)
		if _, err := f.Read(fileData); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "读取文件内容失败"})
			return
		}

		// 上传到临时存储
		tempKey := fmt.Sprintf("import-temp/%s.zip", uuid.New().String())
		if objectStore == nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储未初始化"})
			return
		}
		if err := objectStore.PutObject(c.Request.Context(), cfg.MinIOBucket, tempKey, fileData, "application/zip"); err != nil {
			log.Printf("[ImportTask] 上传临时文件失败: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "上传文件失败"})
			return
		}

		// 创建导入任务记录
		task := db.ImportTask{
			Status:      db.ImportTaskStatusPending,
			ZipFilename: file.Filename,
			ZipSize:     file.Size,
			ZipTempKey:  tempKey,
			CreatorID:   creatorID,
		}
		if err := db.DB.Create(&task).Error; err != nil {
			log.Printf("[ImportTask] 创建任务失败: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "创建任务失败"})
			return
		}

		// 推送到 Redis 队列
		if err := db.RDB.RPush(c.Request.Context(), ImportQueueKey, task.ID).Err(); err != nil {
			log.Printf("[ImportTask] 任务入队失败: %v", err)
			// 更新任务状态为失败
			task.Status = db.ImportTaskStatusFailed
			task.ErrorMessage = "任务入队失败"
			db.DB.Save(&task)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "任务入队失败"})
			return
		}

		log.Printf("[ImportTask] ✅ 创建导入任务成功: ID=%d, 文件=%s", task.ID, file.Filename)
		c.JSON(http.StatusOK, task)
	}
}

// ListImportTasks 获取导入任务列表
func ListImportTasks() gin.HandlerFunc {
	return func(c *gin.Context) {
		// 从 JWT 获取当前用户 ID
		var creatorID uint
		if userID, exists := c.Get("user_id"); exists {
			creatorID = uint(userID.(float64))
		}

		// 解析分页参数
		page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
		pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
		if page < 1 {
			page = 1
		}
		if pageSize < 1 || pageSize > 100 {
			pageSize = 20
		}

		// 查询总数
		var total int64
		db.DB.Model(&db.ImportTask{}).Where("creator_id = ?", creatorID).Count(&total)

		// 查询列表
		var tasks []db.ImportTask
		offset := (page - 1) * pageSize
		if err := db.DB.Where("creator_id = ?", creatorID).
			Order("created_at DESC").
			Offset(offset).Limit(pageSize).
			Find(&tasks).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "查询任务列表失败"})
			return
		}

		c.JSON(http.StatusOK, gin.H{
			"total": total,
			"items": tasks,
		})
	}
}

// GetImportTask 获取导入任务详情
func GetImportTask() gin.HandlerFunc {
	return func(c *gin.Context) {
		taskID, err := strconv.ParseUint(c.Param("id"), 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的任务 ID"})
			return
		}

		var task db.ImportTask
		if err := db.DB.Preload("Items").First(&task, taskID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "任务不存在"})
			return
		}

		c.JSON(http.StatusOK, task)
	}
}

// CancelImportTask 取消导入任务
func CancelImportTask() gin.HandlerFunc {
	return func(c *gin.Context) {
		taskID, err := strconv.ParseUint(c.Param("id"), 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的任务 ID"})
			return
		}

		var task db.ImportTask
		if err := db.DB.First(&task, taskID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "任务不存在"})
			return
		}

		// 只能取消 pending 或 running 状态的任务
		if task.Status != db.ImportTaskStatusPending && task.Status != db.ImportTaskStatusRunning {
			c.JSON(http.StatusBadRequest, gin.H{
				"error": fmt.Sprintf("无法取消状态为 %s 的任务", task.Status),
			})
			return
		}

		// 更新状态
		task.Status = db.ImportTaskStatusCancelled
		if err := db.DB.Save(&task).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "更新任务状态失败"})
			return
		}

		log.Printf("[ImportTask] ✅ 取消任务成功: ID=%d", task.ID)
		c.JSON(http.StatusOK, gin.H{
			"message": "任务已取消",
			"id":      task.ID,
			"status":  task.Status,
		})
	}
}

// CleanupImportTask 清理导入任务
func CleanupImportTask(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		taskID, err := strconv.ParseUint(c.Param("id"), 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的任务 ID"})
			return
		}

		var task db.ImportTask
		if err := db.DB.Preload("Items").First(&task, taskID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "任务不存在"})
			return
		}

		// 只能清理 cancelled 或 failed 状态的任务
		if task.Status != db.ImportTaskStatusCancelled && task.Status != db.ImportTaskStatusFailed {
			c.JSON(http.StatusBadRequest, gin.H{
				"error": fmt.Sprintf("无法清理状态为 %s 的任务，只能清理已取消或已失败的任务", task.Status),
			})
			return
		}

		deletedBooks := 0
		deletedObjects := 0
		ctx := c.Request.Context()

		// 遍历所有子项
		for _, item := range task.Items {
			// 删除已创建的绘本
			if item.BookID != nil {
				if err := db.DB.Delete(&db.Book{}, *item.BookID).Error; err == nil {
					deletedBooks++
				}
			}

			// 删除已上传的 OSS 对象
			if item.UploadedKeys != "" {
				var keys []string
				if err := json.Unmarshal([]byte(item.UploadedKeys), &keys); err == nil {
					for _, key := range keys {
						if err := objectStore.RemoveObject(ctx, cfg.MinIOBucket, key); err == nil {
							deletedObjects++
						}
					}
				}
			}
		}

		// 删除临时 ZIP 文件
		if task.ZipTempKey != "" {
			if err := objectStore.RemoveObject(ctx, cfg.MinIOBucket, task.ZipTempKey); err == nil {
				deletedObjects++
			}
		}

		// 更新任务状态
		now := c.Request.Context().Value("now")
		if now == nil {
			nowTime := db.DB.NowFunc()
			task.CleanedAt = &nowTime
		}
		task.Status = db.ImportTaskStatusCleaned
		if err := db.DB.Save(&task).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "更新任务状态失败"})
			return
		}

		log.Printf("[ImportTask] ✅ 清理任务成功: ID=%d, 删除绘本=%d, 删除对象=%d", task.ID, deletedBooks, deletedObjects)
		c.JSON(http.StatusOK, gin.H{
			"message":             "清理完成",
			"id":                  task.ID,
			"status":              task.Status,
			"deleted_books":       deletedBooks,
			"deleted_oss_objects": deletedObjects,
			"cleaned_at":          task.CleanedAt,
		})
	}
}

// RetryImportTaskItem 重试导入任务子项
func RetryImportTaskItem() gin.HandlerFunc {
	return func(c *gin.Context) {
		taskID, err := strconv.ParseUint(c.Param("id"), 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的任务 ID"})
			return
		}

		itemID, err := strconv.ParseUint(c.Param("item_id"), 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的子项 ID"})
			return
		}

		// 查询任务
		var task db.ImportTask
		if err := db.DB.First(&task, taskID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "任务不存在"})
			return
		}

		// 检查任务状态
		if task.Status == db.ImportTaskStatusCleaned {
			c.JSON(http.StatusBadRequest, gin.H{"error": "任务已清理，无法重试"})
			return
		}

		// 查询子项
		var item db.ImportTaskItem
		if err := db.DB.Where("id = ? AND import_task_id = ?", itemID, taskID).First(&item).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "子项不存在"})
			return
		}

		// 只能重试失败的子项
		if item.Status != db.ImportTaskItemStatusFailed {
			c.JSON(http.StatusBadRequest, gin.H{
				"error": fmt.Sprintf("无法重试状态为 %s 的子项，只能重试失败的子项", item.Status),
			})
			return
		}

		// 重置子项状态
		item.Status = db.ImportTaskItemStatusPending
		item.ErrorMessage = ""
		if err := db.DB.Save(&item).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "更新子项状态失败"})
			return
		}

		// 如果任务已完成或失败，重置为 running 并重新入队
		if task.Status == db.ImportTaskStatusCompleted || task.Status == db.ImportTaskStatusFailed {
			task.Status = db.ImportTaskStatusRunning
			task.Phase = db.ImportTaskPhaseProcessing
			if err := db.DB.Save(&task).Error; err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "更新任务状态失败"})
				return
			}

			// 重新入队
			if err := db.RDB.RPush(c.Request.Context(), ImportQueueKey, task.ID).Err(); err != nil {
				log.Printf("[ImportTask] 重试入队失败: %v", err)
			}
		}

		log.Printf("[ImportTask] ✅ 重试子项: TaskID=%d, ItemID=%d", task.ID, item.ID)
		c.JSON(http.StatusOK, gin.H{
			"message": "子项已重新加入队列",
			"item_id": item.ID,
			"status":  item.Status,
		})
	}
}
