package handlers

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/services"
)

// IStatsService 统计服务接口
type IStatsService interface {
	GetUserStats(ctx context.Context, userID uint) (*services.UserStats, error)
}

// IUserProfileRepository 用户档案仓库接口
type IUserProfileRepository interface {
	FindByID(ctx context.Context, userID uint) (*db.CUser, error)
}

// ProfileHandler 用户档案 Handler
type ProfileHandler struct {
	statsSvc IStatsService
	userRepo IUserProfileRepository
}

// NewProfileHandler 创建 ProfileHandler 实例
func NewProfileHandler(statsSvc IStatsService, userRepo IUserProfileRepository) *ProfileHandler {
	return &ProfileHandler{
		statsSvc: statsSvc,
		userRepo: userRepo,
	}
}

// ProfileWithStatsResponse 带统计数据的用户档案响应
type ProfileWithStatsResponse struct {
	ID        uint   `json:"id"`
	OpenID    string `json:"open_id,omitempty"`
	Platform  string `json:"platform"`
	Nickname  string `json:"nickname"`
	AvatarURL string `json:"avatar_url,omitempty"`
	Phone     string `json:"phone,omitempty"`
	Stats     *Stats `json:"stats"`
}

// Stats 用户统计数据
type Stats struct {
	FavoritesCount int64 `json:"favorites_count"`
	ReadingCount   int64 `json:"reading_count"`
	CompletedCount int64 `json:"completed_count"`
	TotalDuration  int64 `json:"total_duration"`
	FeedbackCount  int64 `json:"feedback_count"`
}

// GetProfile 获取用户档案（带统计数据）
func (h *ProfileHandler) GetProfile(c *gin.Context) {
	ctx := c.Request.Context()

	// 获取用户 ID
	userIDVal, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录"})
		return
	}

	userID := uint(userIDVal.(float64))

	// 获取用户信息
	user, err := h.userRepo.FindByID(ctx, userID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "用户不存在"})
		return
	}

	// 获取用户统计数据
	stats, err := h.statsSvc.GetUserStats(ctx, userID)
	if err != nil {
		// 统计获取失败时，仍返回用户信息，但 stats 为空
		c.JSON(http.StatusOK, ProfileWithStatsResponse{
			ID:        user.ID,
			OpenID:    user.OpenID,
			Platform:  user.Platform,
			Nickname:  user.Nickname,
			AvatarURL: user.AvatarURL,
			Phone:     user.Phone,
			Stats:     nil,
		})
		return
	}

	// 构建响应
	response := ProfileWithStatsResponse{
		ID:        user.ID,
		OpenID:    user.OpenID,
		Platform:  user.Platform,
		Nickname:  user.Nickname,
		AvatarURL: user.AvatarURL,
		Phone:     user.Phone,
		Stats: &Stats{
			FavoritesCount: stats.FavoriteCount,
			ReadingCount:   stats.ReadCount,
			CompletedCount: stats.CompletedCount,
			TotalDuration:  stats.TotalDuration,
			FeedbackCount:  stats.FeedbackCount,
		},
	}

	c.JSON(http.StatusOK, response)
}
