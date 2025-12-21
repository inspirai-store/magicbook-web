package handlers

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/db"
)

// ListPublishedBooks 获取已发布绘本列表（C 端用户，无需登录）
func ListPublishedBooks(c *gin.Context) {
	var books []db.Book
	// 只返回已发布的绘本
	if err := db.DB.Where("status = ?", "published").Order("published_at DESC").Find(&books).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}
	c.JSON(http.StatusOK, books)
}

// GetPublishedBook 获取单个已发布绘本详情（C 端用户，无需登录）
func GetPublishedBook(c *gin.Context) {
	id := c.Param("id")
	var book db.Book
	if err := db.DB.Where("status = ?", "published").First(&book, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "绘本不存在或未发布"})
		return
	}
	c.JSON(http.StatusOK, book)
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

