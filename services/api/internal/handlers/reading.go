package handlers

import (
	"context"
	"errors"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/services"
)

// IReadingService 阅读服务接口
type IReadingService interface {
	SaveProgress(ctx context.Context, userID, bookID uint, lastPage, totalPages int, duration int64) (*db.ReadingRecord, error)
	GetProgress(ctx context.Context, userID, bookID uint) (*db.ReadingRecord, error)
	GetHistory(ctx context.Context, userID uint, limit, offset int) ([]db.ReadingRecord, int64, error)
}

// ReadingHandler 阅读 Handler
type ReadingHandler struct {
	svc IReadingService
}

// NewReadingHandler 创建 ReadingHandler 实例
func NewReadingHandler(svc IReadingService) *ReadingHandler {
	return &ReadingHandler{svc: svc}
}

// UpdateProgressRequest 更新阅读进度请求
type UpdateProgressRequest struct {
	BookID     uint  `json:"book_id" binding:"required"`
	LastPage   int   `json:"last_page"`
	TotalPages int   `json:"total_pages"`
	Duration   int64 `json:"duration"` // 本次阅读时长（秒）
}

// UpdateProgress 更新阅读进度
func (h *ReadingHandler) UpdateProgress(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录"})
		return
	}

	var req UpdateProgressRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	uid := uint(userID.(float64))
	ctx := c.Request.Context()

	record, err := h.svc.SaveProgress(ctx, uid, req.BookID, req.LastPage, req.TotalPages, req.Duration)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "保存进度失败"})
		return
	}

	c.JSON(http.StatusOK, record)
}

// GetProgress 获取某绘本的阅读进度
func (h *ReadingHandler) GetProgress(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录"})
		return
	}

	bookIDStr := c.Param("book_id")
	bookID, err := strconv.ParseUint(bookIDStr, 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的绘本 ID"})
		return
	}

	uid := uint(userID.(float64))
	ctx := c.Request.Context()

	record, err := h.svc.GetProgress(ctx, uid, uint(bookID))
	if err != nil {
		if errors.Is(err, services.ErrReadingRecordNotFound) {
			c.JSON(http.StatusOK, gin.H{"progress": nil})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询进度失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"progress": record})
}

// GetHistory 获取阅读历史
func (h *ReadingHandler) GetHistory(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录"})
		return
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

	offset := (page - 1) * pageSize

	uid := uint(userID.(float64))
	ctx := c.Request.Context()

	records, total, err := h.svc.GetHistory(ctx, uid, pageSize, offset)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询历史失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"history": records,
		"total":   total,
		"page":    page,
		"size":    pageSize,
	})
}
