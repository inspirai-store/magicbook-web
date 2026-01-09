package handlers

import (
	"context"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
)

// IBookSearchLogRepository 搜索日志仓库接口（用于 BookListHandler）
type IBookSearchLogRepository interface {
	Create(ctx context.Context, userID *uint, keyword string, resultCount int, platform string) error
}

// BookListHandler 绘本列表 Handler
type BookListHandler struct {
	searchLogRepo IBookSearchLogRepository
	cfg           *config.Config
}

// NewBookListHandler 创建 BookListHandler 实例
func NewBookListHandler(searchLogRepo IBookSearchLogRepository, cfg *config.Config) *BookListHandler {
	return &BookListHandler{
		searchLogRepo: searchLogRepo,
		cfg:           cfg,
	}
}

// ListPublishedBooks 获取已发布绘本列表（支持搜索日志记录）
// 当请求包含 keyword 参数时，记录搜索日志
func (h *BookListHandler) ListPublishedBooks(c *gin.Context) {
	ctx := c.Request.Context()

	// 解析分页参数
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "12"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 12
	}
	offset := (page - 1) * pageSize

	// 解析筛选参数
	ageRange := c.Query("age_range")
	theme := c.Query("theme")
	tag := c.Query("tag")
	keyword := c.Query("keyword")
	platform := c.DefaultQuery("platform", "h5") // 默认平台

	// 构建查询
	query := db.DB.Model(&db.Book{}).Where("status = ?", "published")

	// 年龄段筛选
	if ageRange != "" {
		query = query.Where("age_range = ?", ageRange)
	}

	// 主题筛选
	if theme != "" {
		query = query.Where("theme = ?", theme)
	}

	// 标签筛选（通过关联查询）
	if tag != "" {
		query = query.Joins("JOIN book_tags ON book_tags.book_id = books.id").
			Joins("JOIN tags ON tags.id = book_tags.tag_id").
			Where("tags.name = ?", tag)
	}

	// 关键词搜索（标题或简介）
	if keyword != "" {
		searchTerm := "%" + strings.TrimSpace(keyword) + "%"
		query = query.Where("title LIKE ? OR description LIKE ?", searchTerm, searchTerm)
	}

	// 获取总数
	var total int64
	if err := query.Count(&total).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	// 预加载标签关联
	books := []db.Book{}
	if err := query.Preload("Tags").
		Order("published_at DESC").
		Limit(pageSize).
		Offset(offset).
		Find(&books).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	// 转换为响应格式
	responses := make([]BookResponse, len(books))
	for i, book := range books {
		responses[i] = bookToResponse(&book, h.cfg)
	}

	// 记录搜索日志（仅当有关键词时）
	if keyword != "" && h.searchLogRepo != nil {
		// 获取用户 ID（可选，未登录时为 nil）
		var userID *uint
		if uid, exists := c.Get("user_id"); exists {
			if id, ok := uid.(float64); ok {
				uidVal := uint(id)
				userID = &uidVal
			}
		}

		// 异步记录搜索日志（不阻塞响应）
		go func() {
			_ = h.searchLogRepo.Create(ctx, userID, strings.TrimSpace(keyword), int(total), platform)
		}()
	}

	c.JSON(http.StatusOK, PublishedBookListResponse{
		Books:    responses,
		Total:    total,
		Page:     page,
		PageSize: pageSize,
	})
}
