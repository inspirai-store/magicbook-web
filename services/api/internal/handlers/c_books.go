package handlers

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
)

// PublishedBookListResponse 绘本列表响应（使用 BookResponse 处理 URL）
type PublishedBookListResponse struct {
	Books    []BookResponse `json:"books"`
	Total    int64          `json:"total"`
	Page     int            `json:"page"`
	PageSize int            `json:"page_size"`
}

// ListPublishedBooks 获取已发布绘本列表（C 端用户，无需登录）
// 支持筛选、搜索、分页
func ListPublishedBooks(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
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

		// 转换为响应格式
		responses := make([]BookResponse, len(books))
		for i, book := range books {
			responses[i] = bookToResponse(&book, cfg)
		}

		c.JSON(http.StatusOK, PublishedBookListResponse{
			Books:    responses,
			Total:    total,
			Page:     page,
			PageSize: pageSize,
		})
	}
}

// GetPublishedBook 获取单个已发布绘本详情（C 端用户，无需登录）
func GetPublishedBook(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		var book db.Book
		if err := db.DB.Preload("Tags").Where("status = ?", "published").First(&book, id).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "绘本不存在或未发布"})
			return
		}
		c.JSON(http.StatusOK, bookToResponse(&book, cfg))
	}
}

// GetPublishedBookContent 获取已发布绘本内容（返回插槽 URL 列表）
func GetPublishedBookContent(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")

	// 查询书籍记录，验证 status=published
	var book db.Book
	if err := db.DB.Where("status = ?", "published").First(&book, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "绘本不存在或未发布"})
		return
	}

		// 检查是否有 content_key
	if book.ContentKey == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "绘本内容缺失"})
		return
	}

	// 检查对象存储是否初始化
	if objectStore == nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储未初始化"})
			return
		}

		// 检查是否有 page_count
		if book.PageCount <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "绘本页数信息缺失"})
		return
	}

		// 获取公开 URL 生成器和对象存在检查器
		store, ok := objectStore.(interface {
			GetPublicURL(bucket, objectKey string) string
			ObjectExists(ctx context.Context, bucket, objectKey string) (bool, error)
		})

		if !ok {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储不支持公开 URL"})
			return
		}

		// 支持的音频扩展名列表（按优先级排序）
		audioExtensions := []string{"mp3", "pcm", "wav", "bin"}

		// 查找实际存在的音频文件
		findAudioURL := func(prefix string, pageNum int, audioType string) string {
			for _, ext := range audioExtensions {
				key := fmt.Sprintf("%spage-%d-audio-%s.%s", prefix, pageNum, audioType, ext)
				exists, err := store.ObjectExists(c.Request.Context(), cfg.MinIOBucket, key)
				if err == nil && exists {
					return store.GetPublicURL(cfg.MinIOBucket, key)
				}
			}
			return "" // 没有找到音频文件
		}

		// 支持的图片扩展名列表
		imageExtensions := []string{"png", "jpg", "jpeg", "webp"}

		// 查找实际存在的图片文件
		findImageURL := func(prefix string, pageNum int) string {
			for _, ext := range imageExtensions {
				key := fmt.Sprintf("%spage-%d-image.%s", prefix, pageNum, ext)
				exists, err := store.ObjectExists(c.Request.Context(), cfg.MinIOBucket, key)
				if err == nil && exists {
					return store.GetPublicURL(cfg.MinIOBucket, key)
				}
			}
			return "" // 没有找到图片文件
		}

		// 生成插槽 URL 列表
		type PageSlot struct {
			TextURL    string `json:"text_url"`
			ImageURL   string `json:"image_url,omitempty"`
			AudioCnURL string `json:"audio_cn_url,omitempty"`
			AudioEnURL string `json:"audio_en_url,omitempty"`
		}

		var pageSlots []PageSlot
		contentPrefix := book.ContentKey // 如 books/7/

		for i := 1; i <= book.PageCount; i++ {
			slot := PageSlot{
				TextURL:    store.GetPublicURL(cfg.MinIOBucket, fmt.Sprintf("%spage-%d.json", contentPrefix, i)),
				ImageURL:   findImageURL(contentPrefix, i),
				AudioCnURL: findAudioURL(contentPrefix, i, "cn"),
				AudioEnURL: findAudioURL(contentPrefix, i, "en"),
			}
			pageSlots = append(pageSlots, slot)
		}

		c.JSON(http.StatusOK, gin.H{
			"page_count": book.PageCount,
			"pages":      pageSlots,
		})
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

