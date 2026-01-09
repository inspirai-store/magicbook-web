package handlers

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/db"
)

// 音频接口错误
var (
	ErrPageNotFound = errors.New("page not found")
)

// IBookAudioService 绘本音频服务接口
type IBookAudioService interface {
	GetBookByID(ctx context.Context, bookID uint) (*db.Book, error)
	GetPageAudioURL(ctx context.Context, bookID uint, page int) (string, error)
	GenerateSignedURL(ctx context.Context, objectKey string, expiry time.Duration) (string, error)
}

// BookAudioHandler 绘本音频 Handler
type BookAudioHandler struct {
	svc IBookAudioService
}

// NewBookAudioHandler 创建 BookAudioHandler 实例
func NewBookAudioHandler(svc IBookAudioService) *BookAudioHandler {
	return &BookAudioHandler{svc: svc}
}

// GetPageAudio 获取页面音频
func (h *BookAudioHandler) GetPageAudio(c *gin.Context) {
	// 解析绘本 ID
	bookIDStr := c.Param("id")
	bookID, err := strconv.ParseUint(bookIDStr, 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的绘本 ID"})
		return
	}

	// 解析页码
	pageStr := c.Param("page")
	page, err := strconv.Atoi(pageStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的页码"})
		return
	}

	ctx := c.Request.Context()

	// 获取绘本信息
	book, err := h.svc.GetBookByID(ctx, uint(bookID))
	if err != nil {
		if errors.Is(err, ErrBookNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "绘本不存在"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询绘本失败"})
		return
	}

	// 检查绘本是否已发布
	if book.Status != "published" {
		c.JSON(http.StatusNotFound, gin.H{"error": "绘本不存在"})
		return
	}

	// 获取页面音频 URL
	audioKey, err := h.svc.GetPageAudioURL(ctx, uint(bookID), page)
	if err != nil {
		if errors.Is(err, ErrPageNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "页码不存在"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "获取音频失败"})
		return
	}

	// 如果页面没有音频
	if audioKey == "" {
		c.JSON(http.StatusOK, gin.H{
			"page":      page,
			"audio_url": nil,
		})
		return
	}

	// 生成带签名的 URL（有效期 1 小时）
	signedURL, err := h.svc.GenerateSignedURL(ctx, audioKey, time.Hour)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "生成音频 URL 失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"page":      page,
		"audio_url": signedURL,
	})
}
