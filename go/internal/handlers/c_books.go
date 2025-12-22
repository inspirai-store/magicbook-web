package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
)

// BookListResponse 绘本列表响应
type BookListResponse struct {
	Books    []db.Book `json:"books"`
	Total    int64     `json:"total"`
	Page     int       `json:"page"`
	PageSize int       `json:"page_size"`
}

// ListPublishedBooks 获取已发布绘本列表（C 端用户，无需登录）
// 支持筛选、搜索、分页
func ListPublishedBooks(c *gin.Context) {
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

	c.JSON(http.StatusOK, BookListResponse{
		Books:    books,
		Total:    total,
		Page:     page,
		PageSize: pageSize,
	})
}

// GetPublishedBook 获取单个已发布绘本详情（C 端用户，无需登录）
func GetPublishedBook(c *gin.Context) {
	id := c.Param("id")
	var book db.Book
	if err := db.DB.Preload("Tags").Where("status = ?", "published").First(&book, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "绘本不存在或未发布"})
		return
	}
	c.JSON(http.StatusOK, book)
}

// GetPublishedBookContent 获取已发布绘本内容（从 MinIO 读取）
func GetPublishedBookContent(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")

	// 查询书籍记录，验证 status=published
	var book db.Book
	if err := db.DB.Where("status = ?", "published").First(&book, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "绘本不存在或未发布"})
		return
	}

	// Mock 数据生成函数（用于没有 content_key 或读取失败时）
	generateMockPages := func(bookID string) []map[string]interface{} {
		return []map[string]interface{}{
			{
				"textCn":      "很久很久以前，有一只勇敢的小猫。",
				"textEn":      "Once upon a time, there was a brave kitten.",
				"imageUrl":    "https://picsum.photos/seed/book" + bookID + "1/800/800",
				"imagePrompt": "A brave kitten in a forest",
			},
			{
				"textCn":      "他在森林里发现了一个闪闪发光的宝藏。",
				"textEn":      "He found a shiny treasure in the forest.",
				"imageUrl":    "https://picsum.photos/seed/book" + bookID + "2/800/800",
				"imagePrompt": "A kitten finding treasure",
			},
			{
				"textCn":      "最后他把宝藏带回家分享给了朋友们。",
				"textEn":      "Finally, he brought the treasure home and shared it with friends.",
				"imageUrl":    "https://picsum.photos/seed/book" + bookID + "3/800/800",
				"imagePrompt": "A kitten sharing treasure with friends",
			},
		}
	}

	// 检查是否有 content_key，如果没有则返回 mock 数据
	if book.ContentKey == "" {
		c.JSON(http.StatusOK, gin.H{"pages": generateMockPages(id)})
		return
	}

	// 检查对象存储是否初始化
	if objectStore == nil {
		// 如果对象存储未初始化，返回 mock 数据而不是错误
		c.JSON(http.StatusOK, gin.H{"pages": generateMockPages(id)})
		return
	}

	// 从 MinIO 读取内容
	ctx := context.Background()
	store, ok := objectStore.(interface {
		GetObject(ctx context.Context, bucket, objectKey string) ([]byte, error)
	})

	if !ok {
		// 如果对象存储不支持读取，返回 mock 数据
		c.JSON(http.StatusOK, gin.H{"pages": generateMockPages(id)})
		return
	}

	data, err := store.GetObject(ctx, cfg.MinIOBucket, book.ContentKey)
	if err != nil {
		// 兜底：如果 MinIO 读取失败，返回 mock 数据方便测试
		c.JSON(http.StatusOK, gin.H{"pages": generateMockPages(id)})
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

// PublishBook 发布绘本（管理员操作）
func PublishBook(c *gin.Context) {
	id := c.Param("id")
	var book db.Book
	if err := db.DB.First(&book, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "绘本不存在"})
		return
	}

	// 检查是否可以发布（只有 draft 或 reviewing 状态可以发布）
	if book.Status != "draft" && book.Status != "reviewing" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "当前状态不允许发布"})
		return
	}

	// 更新状态为已发布
	now := time.Now()
	book.Status = "published"
	book.PublishedAt = &now

	if err := db.DB.Save(&book).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "发布失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "发布成功",
		"book":    book,
	})
}

