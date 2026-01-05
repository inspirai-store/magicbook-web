package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/db"
	"gorm.io/gorm"
)

// CreateBatchTaskRequest 创建批任务请求
type CreateBatchTaskRequest struct {
	Type   string          `json:"type" binding:"required"`   // characters, books
	Config json.RawMessage `json:"config" binding:"required"` // 不同 type 的配置 JSON
}

// BatchTaskResponse 批任务响应
type BatchTaskResponse struct {
	ID           uint   `json:"id"`
	Type         string `json:"type"`
	Status       string `json:"status"`
	CurrentIndex int    `json:"current_index"`
	TotalItems   int    `json:"total_items"`
	SuccessCount int    `json:"success_count"`
	FailedCount  int    `json:"failed_count"`
	ErrorMessage string `json:"error_message,omitempty"`
	CreatedAt    string `json:"created_at"`
	UpdatedAt    string `json:"updated_at"`
}

// BatchTaskItemResponse 批任务子项响应
type BatchTaskItemResponse struct {
	ID                 uint  `json:"id"`
	BatchTaskID        uint  `json:"batch_task_id"`
	ItemIndex          int   `json:"item_index"`
	Status             string `json:"status"`
	ErrorMessage       string `json:"error_message,omitempty"`
	CharacterProfileID *uint `json:"character_profile_id,omitempty"`
	GenerationTaskID   *uint `json:"generation_task_id,omitempty"`
	BookID             *uint `json:"book_id,omitempty"`
	CreatedAt          string `json:"created_at"`
	UpdatedAt          string `json:"updated_at"`
}

// batchTaskToResponse 转换批任务模型为响应
func batchTaskToResponse(t *db.BatchTask) BatchTaskResponse {
	return BatchTaskResponse{
		ID:           t.ID,
		Type:         t.Type,
		Status:       t.Status,
		CurrentIndex: t.CurrentIndex,
		TotalItems:   t.TotalItems,
		SuccessCount: t.SuccessCount,
		FailedCount:  t.FailedCount,
		ErrorMessage: t.ErrorMessage,
		CreatedAt:    t.CreatedAt.Format("2006-01-02 15:04:05"),
		UpdatedAt:    t.UpdatedAt.Format("2006-01-02 15:04:05"),
	}
}

// batchTaskItemToResponse 转换子项模型为响应
func batchTaskItemToResponse(i *db.BatchTaskItem) BatchTaskItemResponse {
	return BatchTaskItemResponse{
		ID:                 i.ID,
		BatchTaskID:        i.BatchTaskID,
		ItemIndex:          i.ItemIndex,
		Status:             i.Status,
		ErrorMessage:       i.ErrorMessage,
		CharacterProfileID: i.CharacterProfileID,
		GenerationTaskID:   i.GenerationTaskID,
		BookID:             i.BookID,
		CreatedAt:          i.CreatedAt.Format("2006-01-02 15:04:05"),
		UpdatedAt:          i.UpdatedAt.Format("2006-01-02 15:04:05"),
	}
}

// ListBatchTasks 获取批任务列表
func ListBatchTasks(c *gin.Context) {
	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	// 分页参数
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	status := c.Query("status")
	taskType := c.Query("type")

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	offset := (page - 1) * pageSize

	query := db.DB.Model(&db.BatchTask{}).Where("creator_id = ?", creatorID)
	if status != "" {
		query = query.Where("status = ?", status)
	}
	if taskType != "" {
		query = query.Where("type = ?", taskType)
	}

	var total int64
	query.Count(&total)

	var tasks []db.BatchTask
	if err := query.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&tasks).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	resp := make([]BatchTaskResponse, len(tasks))
	for i := range tasks {
		resp[i] = batchTaskToResponse(&tasks[i])
	}

	c.JSON(http.StatusOK, gin.H{
		"tasks":     resp,
		"total":     total,
		"page":      page,
		"page_size": pageSize,
	})
}

// CreateBatchTask 创建批任务
func CreateBatchTask(c *gin.Context) {
	var req CreateBatchTaskRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	// 基础校验
	if req.Type != db.BatchTaskTypeCharacters && req.Type != db.BatchTaskTypeBooks {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的批任务类型"})
		return
	}
	if len(req.Config) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "config 不能为空"})
		return
	}

	task := db.BatchTask{
		Type:           req.Type,
		Status:         db.BatchTaskStatusPending,
		RequestPayload: string(req.Config),
		CreatorID:      creatorID,
	}
	if err := db.DB.Create(&task).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建批任务失败"})
		return
	}

	// 入队（Redis List）
	ctx := context.Background()
	if err := db.RDB.RPush(ctx, "task:queue:batch", task.ID).Err(); err != nil {
		task.Status = db.BatchTaskStatusFailed
		task.ErrorMessage = "批任务入队失败: " + err.Error()
		db.DB.Save(&task)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "批任务入队失败"})
		return
	}

	c.JSON(http.StatusCreated, batchTaskToResponse(&task))
}

// GetBatchTask 获取批任务详情（含子项）
func GetBatchTask(c *gin.Context) {
	taskID := c.Param("id")

	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	var task db.BatchTask
	if err := db.DB.Where("id = ? AND creator_id = ?", taskID, creatorID).First(&task).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "批任务不存在"})
		return
	}

	var items []db.BatchTaskItem
	_ = db.DB.Where("batch_task_id = ?", task.ID).Order("item_index ASC").Find(&items).Error

	itemResp := make([]BatchTaskItemResponse, len(items))
	for i := range items {
		itemResp[i] = batchTaskItemToResponse(&items[i])
	}

	c.JSON(http.StatusOK, gin.H{
		"task":  batchTaskToResponse(&task),
		"items": itemResp,
	})
}

// ResumeBatchTask 恢复批任务（从停止的地方继续，并尝试重试失败项）
func ResumeBatchTask(c *gin.Context) {
	taskID := c.Param("id")

	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	var task db.BatchTask
	if err := db.DB.Where("id = ? AND creator_id = ?", taskID, creatorID).First(&task).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "批任务不存在"})
		return
	}

	// 只有失败或取消的可以恢复
	if task.Status != db.BatchTaskStatusFailed && task.Status != db.BatchTaskStatusCancelled {
		c.JSON(http.StatusBadRequest, gin.H{"error": "当前任务状态无需恢复: " + task.Status})
		return
	}

	// 将所有失败的子项重置为 pending，以便 worker 重新执行
	var failedCount int64
	db.DB.Model(&db.BatchTaskItem{}).
		Where("batch_task_id = ? AND status = ?", task.ID, db.BatchTaskItemStatusFailed).
		Count(&failedCount)

	if failedCount > 0 {
		if err := db.DB.Model(&db.BatchTaskItem{}).
			Where("batch_task_id = ? AND status = ?", task.ID, db.BatchTaskItemStatusFailed).
			Update("status", db.BatchTaskItemStatusPending).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "重置子项状态失败"})
			return
		}
		// 更新失败计数
		task.FailedCount -= int(failedCount)
		if task.FailedCount < 0 {
			task.FailedCount = 0
		}
	}

	// 更新主任务状态为 pending
	task.Status = db.BatchTaskStatusPending
	task.ErrorMessage = ""
	if err := db.DB.Save(&task).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新任务状态失败"})
		return
	}

	// 重新入队
	ctx := context.Background()
	if err := db.RDB.RPush(ctx, "task:queue:batch", task.ID).Err(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "重新入队失败"})
		return
	}

	c.JSON(http.StatusOK, batchTaskToResponse(&task))
}

// CancelBatchTask 取消批任务
func CancelBatchTask(c *gin.Context) {
	taskID := c.Param("id")

	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	var task db.BatchTask
	if err := db.DB.Where("id = ? AND creator_id = ?", taskID, creatorID).First(&task).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "批任务不存在"})
		return
	}

	if task.Status != db.BatchTaskStatusRunning && task.Status != db.BatchTaskStatusPending {
		c.JSON(http.StatusBadRequest, gin.H{"error": "当前任务状态不可取消"})
		return
	}

	task.Status = db.BatchTaskStatusCancelled
	if err := db.DB.Save(&task).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新任务状态失败"})
		return
	}

	c.JSON(http.StatusOK, batchTaskToResponse(&task))
}

// DeleteBatchTask 删除批任务
func DeleteBatchTask(c *gin.Context) {
	taskID := c.Param("id")

	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	var task db.BatchTask
	if err := db.DB.Where("id = ? AND creator_id = ?", taskID, creatorID).First(&task).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "批任务不存在"})
		return
	}

	// 不可删除运行中的任务
	if task.Status == db.BatchTaskStatusRunning {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请先取消运行中的任务再删除"})
		return
	}

	// 开启事务删除任务和关联子项
	err := db.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("batch_task_id = ?", task.ID).Delete(&db.BatchTaskItem{}).Error; err != nil {
			return err
		}
		if err := tx.Delete(&task).Error; err != nil {
			return err
		}
		return nil
	})

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "删除失败: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "已删除"})
}

// RetryBatchTaskItem 重试单个失败子项
// POST /api/admin/batch-tasks/:id/items/:item_id/retry
func RetryBatchTaskItem(c *gin.Context) {
	taskID := c.Param("id")
	itemID := c.Param("item_id")

	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	// 查询批任务
	var task db.BatchTask
	if err := db.DB.Where("id = ? AND creator_id = ?", taskID, creatorID).First(&task).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "批任务不存在"})
		return
	}

	// 查询子项
	var item db.BatchTaskItem
	if err := db.DB.Where("id = ? AND batch_task_id = ?", itemID, task.ID).First(&item).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "子项不存在"})
		return
	}

	// 只有失败的子项可以重试
	if item.Status != db.BatchTaskItemStatusFailed {
		c.JSON(http.StatusBadRequest, gin.H{"error": "只有失败的子项可以重试"})
		return
	}

	// 重置子项状态为 pending
	item.Status = db.BatchTaskItemStatusPending
	item.ErrorMessage = ""
	if err := db.DB.Save(&item).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新子项状态失败"})
		return
	}

	// 更新批任务的失败计数
	task.FailedCount--
	if task.FailedCount < 0 {
		task.FailedCount = 0
	}

	// 如果批任务已完成或失败，需要重新入队执行
	needRequeue := task.Status == db.BatchTaskStatusCompleted || task.Status == db.BatchTaskStatusFailed
	if needRequeue {
		task.Status = db.BatchTaskStatusPending
		task.ErrorMessage = ""
	}

	if err := db.DB.Save(&task).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新批任务状态失败"})
		return
	}

	// 重新入队
	if needRequeue {
		ctx := context.Background()
		if err := db.RDB.RPush(ctx, "task:queue:batch", task.ID).Err(); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "重新入队失败"})
			return
		}
	}

	c.JSON(http.StatusOK, batchTaskItemToResponse(&item))
}

// SkipBatchTaskItem 跳过失败子项
// POST /api/admin/batch-tasks/:id/items/:item_id/skip
func SkipBatchTaskItem(c *gin.Context) {
	taskID := c.Param("id")
	itemID := c.Param("item_id")

	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	// 查询批任务
	var task db.BatchTask
	if err := db.DB.Where("id = ? AND creator_id = ?", taskID, creatorID).First(&task).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "批任务不存在"})
		return
	}

	// 查询子项
	var item db.BatchTaskItem
	if err := db.DB.Where("id = ? AND batch_task_id = ?", itemID, task.ID).First(&item).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "子项不存在"})
		return
	}

	// 只有失败的子项可以跳过
	if item.Status != db.BatchTaskItemStatusFailed {
		c.JSON(http.StatusBadRequest, gin.H{"error": "只有失败的子项可以跳过"})
		return
	}

	// 更新子项状态为 skipped（保留错误信息）
	item.Status = db.BatchTaskItemStatusSkipped
	if err := db.DB.Save(&item).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新子项状态失败"})
		return
	}

	// 更新批任务的失败计数
	task.FailedCount--
	if task.FailedCount < 0 {
		task.FailedCount = 0
	}

	// 检查是否所有子项都已处理完成（completed 或 skipped）
	var pendingOrRunningCount int64
	db.DB.Model(&db.BatchTaskItem{}).
		Where("batch_task_id = ? AND status IN ?", task.ID, []string{db.BatchTaskItemStatusPending, db.BatchTaskItemStatusRunning, db.BatchTaskItemStatusFailed}).
		Count(&pendingOrRunningCount)

	// 如果没有待处理的子项了，更新批任务状态为已完成
	if pendingOrRunningCount == 0 && task.Status == db.BatchTaskStatusFailed {
		task.Status = db.BatchTaskStatusCompleted
		task.ErrorMessage = ""
	}

	if err := db.DB.Save(&task).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新批任务状态失败"})
		return
	}

	c.JSON(http.StatusOK, batchTaskItemToResponse(&item))
}
