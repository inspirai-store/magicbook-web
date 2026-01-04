package handlers

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/storage"
)

// PresignRequest 预签名请求
type PresignRequest struct {
	ObjectKey string `json:"object_key" binding:"required"` // 对象键（如 books/123/content.json）
	Action    string `json:"action" binding:"required"`     // put 或 get
}

// PresignResponse 预签名响应
type PresignResponse struct {
	URL       string `json:"url"`
	ExpiresIn int    `json:"expires_in"` // 秒数
}

var objectStore storage.ObjectStore

// GetObjectStore 获取对象存储实例（供 worker 使用）
func GetObjectStore() storage.ObjectStore {
	return objectStore
}

// InitObjectStore 初始化对象存储（在 main.go 中调用）
func InitObjectStore(cfg *config.Config) error {
	store, err := storage.NewMinIOStore(
		cfg.MinIOEndpoint,
		cfg.MinIOPublicEndpoint,
		cfg.MinIOAccessKey,
		cfg.MinIOSecretKey,
		cfg.MinIOUseSSL,
	)
	if err != nil {
		return err
	}
	objectStore = store
	
	// 确保 bucket 存在并设置公开读策略
	ctx := context.Background()
	if err := store.EnsureBucket(ctx, cfg.MinIOBucket); err != nil {
		return fmt.Errorf("初始化 bucket 失败: %w", err)
	}
	
	return nil
}

// ObjectPresign 对象存储预签名（需要 JWT 鉴权）
func ObjectPresign(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		bookID := c.Param("id")

		// 验证书籍是否存在
		var book db.Book
		if err := db.DB.First(&book, bookID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "书籍不存在"})
			return
		}

		var req PresignRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		if objectStore == nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储未初始化"})
			return
		}

		ctx := c.Request.Context()
		expiry := 15 * time.Minute
		var url string
		var err error

		switch req.Action {
		case "put":
			url, err = objectStore.GetPresignedPutURL(ctx, cfg.MinIOBucket, req.ObjectKey, expiry)
		case "get":
			url, err = objectStore.GetPresignedGetURL(ctx, cfg.MinIOBucket, req.ObjectKey, expiry)
		default:
			c.JSON(http.StatusBadRequest, gin.H{"error": "action 必须是 put 或 get"})
			return
		}

		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "生成预签名 URL 失败"})
			return
		}

		c.JSON(http.StatusOK, PresignResponse{
			URL:       url,
			ExpiresIn: int(expiry.Seconds()),
		})
	}
}

