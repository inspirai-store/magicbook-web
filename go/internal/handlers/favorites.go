package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/db"
)

// AddFavoriteRequest 添加收藏请求
type AddFavoriteRequest struct {
	BookID uint `json:"book_id" binding:"required"`
}

// SyncFavoritesRequest 同步收藏请求
type SyncFavoritesRequest struct {
	BookIDs []uint `json:"book_ids" binding:"required"`
}

// ListFavorites 获取用户收藏列表
func ListFavorites(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录"})
		return
	}

	var favorites []db.Favorite
	if err := db.DB.Where("user_id = ?", uint(userID.(float64))).Order("created_at DESC").Find(&favorites).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	// 获取收藏的绘本详情
	bookIDs := make([]uint, len(favorites))
	for i, f := range favorites {
		bookIDs[i] = f.BookID
	}

	var books []db.Book
	if len(bookIDs) > 0 {
		db.DB.Where("id IN ? AND status = ?", bookIDs, "published").Find(&books)
	}

	c.JSON(http.StatusOK, gin.H{
		"favorites": favorites,
		"books":     books,
	})
}

// AddFavorite 添加收藏
func AddFavorite(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录"})
		return
	}

	var req AddFavoriteRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// 检查绘本是否存在且已发布
	var book db.Book
	if err := db.DB.Where("id = ? AND status = ?", req.BookID, "published").First(&book).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "绘本不存在或未发布"})
		return
	}

	// 检查是否已收藏
	var existingFavorite db.Favorite
	if err := db.DB.Where("user_id = ? AND book_id = ?", uint(userID.(float64)), req.BookID).First(&existingFavorite).Error; err == nil {
		c.JSON(http.StatusConflict, gin.H{"error": "已收藏该绘本"})
		return
	}

	// 创建收藏
	favorite := db.Favorite{
		UserID: uint(userID.(float64)),
		BookID: req.BookID,
	}

	if err := db.DB.Create(&favorite).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "收藏失败"})
		return
	}

	c.JSON(http.StatusCreated, favorite)
}

// RemoveFavorite 取消收藏
func RemoveFavorite(c *gin.Context) {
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

	result := db.DB.Where("user_id = ? AND book_id = ?", uint(userID.(float64)), uint(bookID)).Delete(&db.Favorite{})
	if result.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "未收藏该绘本"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "取消收藏成功"})
}

// SyncFavorites 同步本地收藏到服务器（合并策略：取并集）
func SyncFavorites(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录"})
		return
	}

	var req SyncFavoritesRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	uid := uint(userID.(float64))

	// 获取服务器端现有收藏
	var existingFavorites []db.Favorite
	db.DB.Where("user_id = ?", uid).Find(&existingFavorites)

	existingBookIDs := make(map[uint]bool)
	for _, f := range existingFavorites {
		existingBookIDs[f.BookID] = true
	}

	// 合并本地收藏（只添加服务器不存在的）
	var newFavorites []db.Favorite
	for _, bookID := range req.BookIDs {
		if !existingBookIDs[bookID] {
			// 检查绘本是否存在且已发布
			var book db.Book
			if err := db.DB.Where("id = ? AND status = ?", bookID, "published").First(&book).Error; err == nil {
				newFavorites = append(newFavorites, db.Favorite{
					UserID: uid,
					BookID: bookID,
				})
			}
		}
	}

	// 批量创建新收藏
	if len(newFavorites) > 0 {
		db.DB.Create(&newFavorites)
	}

	// 返回合并后的完整收藏列表
	var allFavorites []db.Favorite
	db.DB.Where("user_id = ?", uid).Order("created_at DESC").Find(&allFavorites)

	// 获取收藏的绘本详情
	bookIDs := make([]uint, len(allFavorites))
	for i, f := range allFavorites {
		bookIDs[i] = f.BookID
	}

	var books []db.Book
	if len(bookIDs) > 0 {
		db.DB.Where("id IN ? AND status = ?", bookIDs, "published").Find(&books)
	}

	c.JSON(http.StatusOK, gin.H{
		"favorites":  allFavorites,
		"books":      books,
		"new_count":  len(newFavorites),
		"total_count": len(allFavorites),
	})
}

