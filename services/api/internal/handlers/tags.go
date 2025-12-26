package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/db"
)

// ListTags 获取标签列表
func ListTags(c *gin.Context) {
	category := c.Query("category")
	
	var tags []db.Tag
	query := db.DB.Model(&db.Tag{})
	
	if category != "" {
		query = query.Where("category = ?", category)
	}
	
	if err := query.Order("name ASC").Find(&tags).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询标签失败"})
		return
	}
	
	c.JSON(http.StatusOK, gin.H{
		"tags": tags,
	})
}

// CreateTag 创建标签
func CreateTag(c *gin.Context) {
	var req struct {
		Name     string `json:"name" binding:"required"`
		Category string `json:"category" binding:"required"`
	}
	
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}
	
	tag := db.Tag{
		Name:     req.Name,
		Category: req.Category,
	}
	
	if err := db.DB.Create(&tag).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建标签失败"})
		return
	}
	
	c.JSON(http.StatusCreated, tag)
}

// UpdateTag 更新标签
func UpdateTag(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	
	var req struct {
		Name     string `json:"name"`
		Category string `json:"category"`
	}
	
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}
	
	var tag db.Tag
	if err := db.DB.First(&tag, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "标签不存在"})
		return
	}
	
	updates := make(map[string]interface{})
	if req.Name != "" {
		updates["name"] = req.Name
	}
	if req.Category != "" {
		updates["category"] = req.Category
	}
	
	if err := db.DB.Model(&tag).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新标签失败"})
		return
	}
	
	c.JSON(http.StatusOK, tag)
}

// DeleteTag 删除标签
func DeleteTag(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	
	if err := db.DB.Delete(&db.Tag{}, id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "删除标签失败"})
		return
	}
	
	c.JSON(http.StatusOK, gin.H{"message": "删除成功"})
}

