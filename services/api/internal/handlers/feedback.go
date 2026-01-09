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

// IFeedbackService 反馈服务接口
type IFeedbackService interface {
	Create(ctx context.Context, userID, bookID uint, isLiked bool, tags, comment string) (*db.Feedback, error)
	FindByUserAndBook(ctx context.Context, userID, bookID uint) (*db.Feedback, error)
	HasFeedback(ctx context.Context, userID, bookID uint) (bool, error)
	Update(ctx context.Context, userID, bookID uint, isLiked bool, tags, comment string) (*db.Feedback, error)
	Delete(ctx context.Context, id uint) error
	GetBookStats(ctx context.Context, bookID uint) (*services.FeedbackStats, error)
}

// FeedbackHandler 反馈 Handler
type FeedbackHandler struct {
	svc IFeedbackService
}

// NewFeedbackHandler 创建 FeedbackHandler 实例
func NewFeedbackHandler(svc IFeedbackService) *FeedbackHandler {
	return &FeedbackHandler{svc: svc}
}

// CreateFeedbackRequest 创建反馈请求
type CreateFeedbackRequest struct {
	BookID  uint   `json:"book_id" binding:"required"`
	IsLiked bool   `json:"is_liked"`
	Tags    string `json:"tags"`
	Comment string `json:"comment"`
}

// Create 创建反馈
func (h *FeedbackHandler) Create(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录"})
		return
	}

	var req CreateFeedbackRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	uid := uint(userID.(float64))
	ctx := c.Request.Context()

	feedback, err := h.svc.Create(ctx, uid, req.BookID, req.IsLiked, req.Tags, req.Comment)
	if err != nil {
		if errors.Is(err, services.ErrFeedbackExists) {
			c.JSON(http.StatusConflict, gin.H{"error": "已提交过反馈"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建反馈失败"})
		return
	}

	c.JSON(http.StatusCreated, feedback)
}

// GetBookFeedback 获取用户对某绘本的反馈
func (h *FeedbackHandler) GetBookFeedback(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录"})
		return
	}

	bookIDStr := c.Param("id")
	bookID, err := strconv.ParseUint(bookIDStr, 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的绘本 ID"})
		return
	}

	uid := uint(userID.(float64))
	ctx := c.Request.Context()

	feedback, err := h.svc.FindByUserAndBook(ctx, uid, uint(bookID))
	if err != nil {
		if errors.Is(err, services.ErrFeedbackNotFound) {
			c.JSON(http.StatusOK, gin.H{"feedback": nil})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询反馈失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"feedback": feedback})
}

// GetBookStats 获取绘本反馈统计（公开接口，无需登录）
func (h *FeedbackHandler) GetBookStats(c *gin.Context) {
	bookIDStr := c.Param("id")
	bookID, err := strconv.ParseUint(bookIDStr, 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的绘本 ID"})
		return
	}

	ctx := c.Request.Context()
	stats, err := h.svc.GetBookStats(ctx, uint(bookID))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询统计失败"})
		return
	}

	c.JSON(http.StatusOK, stats)
}
