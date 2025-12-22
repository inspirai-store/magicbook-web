package handlers

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
)

// HealthCheck 健康检查
func HealthCheck(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"status":    "ok",
		"timestamp": time.Now().Unix(),
		"service":   "magic-book-api",
	})
}

// ListBooks 获取书籍列表
func ListBooks(c *gin.Context) {
	var books []db.Book
	if err := db.DB.Order("created_at DESC").Find(&books).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}
	c.JSON(http.StatusOK, books)
}

// CreateBook 创建书籍
func CreateBook(c *gin.Context) {
	var book db.Book
	if err := c.ShouldBindJSON(&book); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// 从 JWT 获取创建者 ID（管理员）
	if userID, exists := c.Get("user_id"); exists {
		book.CreatorID = uint(userID.(float64))
	}

	// 创建书籍记录
	if err := db.DB.Create(&book).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建失败"})
		return
	}

	// 如果有临时 content_key,重命名为正式路径
	if book.ContentKey != "" && objectStore != nil {
		ctx := context.Background()
		
		// 检查是否是临时路径 (books/temp-xxx/content.json)
		newContentKey := fmt.Sprintf("books/%d/content.json", book.ID)
		
		// 尝试复制对象到新位置（MinIO 支持 CopyObject）
		store, ok := objectStore.(interface {
			CopyObject(ctx context.Context, bucket, srcKey, dstKey string) error
		})
		
		if ok {
			cfg, _ := config.Load()
			if err := store.CopyObject(ctx, cfg.MinIOBucket, book.ContentKey, newContentKey); err == nil {
				// 复制成功，删除临时对象
				if delStore, ok := objectStore.(interface {
					RemoveObject(ctx context.Context, bucket, key string) error
				}); ok {
					_ = delStore.RemoveObject(ctx, cfg.MinIOBucket, book.ContentKey)
				}
				
				// 更新数据库中的 content_key
				book.ContentKey = newContentKey
				db.DB.Model(&book).Update("content_key", newContentKey)
			}
		}
	}

	c.JSON(http.StatusCreated, book)
}

// GetBook 获取单个书籍
func GetBook(c *gin.Context) {
	id := c.Param("id")
	var book db.Book
	if err := db.DB.First(&book, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "书籍不存在"})
		return
	}
	c.JSON(http.StatusOK, book)
}

// UpdateBook 更新书籍
func UpdateBook(c *gin.Context) {
	id := c.Param("id")
	var book db.Book
	if err := db.DB.First(&book, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "书籍不存在"})
		return
	}

	if err := c.ShouldBindJSON(&book); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := db.DB.Save(&book).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新失败"})
		return
	}

	c.JSON(http.StatusOK, book)
}

// DeleteBook 删除书籍（软删除）
func DeleteBook(c *gin.Context) {
	id := c.Param("id")
	if err := db.DB.Delete(&db.Book{}, id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "删除失败"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "删除成功"})
}

// UploadBookContentRequest 上传绘本内容请求
type UploadBookContentRequest struct {
	Pages []map[string]interface{} `json:"pages" binding:"required"`
}

// UploadBookContentResponse 上传绘本内容响应
type UploadBookContentResponse struct {
	ContentKey string `json:"content_key"`
}

// UploadBookContent 上传绘本完整内容到对象存储
func UploadBookContent(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req UploadBookContentRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
			return
		}

		if len(req.Pages) == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "pages 不能为空"})
			return
		}

		// 检查对象存储是否初始化
		if objectStore == nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储未初始化"})
			return
		}

		// 生成临时存储路径（使用 UUID 避免冲突）
		tempID := uuid.New().String()
		contentKey := fmt.Sprintf("books/temp-%s/content.json", tempID)

		// 序列化 pages 为 JSON
		pagesJSON, err := json.Marshal(req.Pages)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "序列化内容失败"})
			return
		}

		// 上传到 MinIO
		ctx := context.Background()
		store, ok := objectStore.(interface {
			PutObject(ctx context.Context, bucket, objectKey string, data []byte, contentType string) error
		})
		
		if !ok {
			// 降级处理：使用预签名 URL（如果直接上传不支持）
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储不支持直接上传"})
			return
		}

		// 直接上传 JSON 数据
		if err := store.PutObject(ctx, cfg.MinIOBucket, contentKey, pagesJSON, "application/json"); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "上传内容失败: " + err.Error()})
			return
		}

		c.JSON(http.StatusOK, UploadBookContentResponse{
			ContentKey: contentKey,
		})
	}
}

// GetBookContent 获取绘本完整内容（从对象存储读取）
func GetBookContent(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		bookID := c.Param("id")

		// 查询书籍记录
		var book db.Book
		if err := db.DB.First(&book, bookID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "书籍不存在"})
			return
		}

		// 检查是否有 content_key
		if book.ContentKey == "" {
			c.JSON(http.StatusOK, gin.H{"pages": []interface{}{}})
			return
		}

		// 检查对象存储是否初始化
		if objectStore == nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储未初始化"})
			return
		}

		// 从 MinIO 读取内容
		ctx := c.Request.Context()
		store, ok := objectStore.(interface {
			GetObject(ctx context.Context, bucket, objectKey string) ([]byte, error)
		})

		if !ok {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储不支持读取"})
			return
		}

		data, err := store.GetObject(ctx, cfg.MinIOBucket, book.ContentKey)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "读取内容失败: " + err.Error()})
			return
		}

		// 解析 JSON 并返回
		var pages []map[string]interface{}
		if err := json.Unmarshal(data, &pages); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "解析内容失败"})
			return
		}

		c.JSON(http.StatusOK, gin.H{"pages": pages})
	}
}

