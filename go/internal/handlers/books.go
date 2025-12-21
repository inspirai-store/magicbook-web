package handlers

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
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

	if err := db.DB.Create(&book).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建失败"})
		return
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

