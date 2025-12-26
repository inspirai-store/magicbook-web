package handlers

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
)

// MockWechatRequest Mock 微信授权请求
type MockWechatRequest struct {
	Nickname  string `json:"nickname"`   // 可选：用户昵称
	AvatarURL string `json:"avatar_url"` // 可选：头像 URL
}

// CAuthResponse C 端用户认证响应
type CAuthResponse struct {
	Token    string   `json:"token"`
	User     *db.CUser `json:"user"`
}

// MockWechatAuth Mock 微信授权（开发阶段使用）
func MockWechatAuth(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req MockWechatRequest
		// 允许空 body，自动生成 mock 用户
		_ = c.ShouldBindJSON(&req)

		// 生成 mock openid
		mockOpenID := "mock_wx_" + uuid.New().String()[:8]

		// 创建或更新用户
		user := db.CUser{
			OpenID:    mockOpenID,
			Platform:  "mock",
			Nickname:  req.Nickname,
			AvatarURL: req.AvatarURL,
		}

		// 如果没有提供昵称，生成默认昵称
		if user.Nickname == "" {
			user.Nickname = "游客" + mockOpenID[8:12]
		}

		// 创建用户（Mock 模式每次都创建新用户，便于测试）
		if err := db.DB.Create(&user).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "创建用户失败"})
			return
		}

		// 生成 JWT
		token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
			"user_id":  user.ID,
			"open_id":  user.OpenID,
			"platform": user.Platform,
			"type":     "c_user", // 区分 C 端用户和管理员
			"exp":      time.Now().Add(7 * 24 * time.Hour).Unix(), // 7 天有效期
		})

		tokenString, err := token.SignedString([]byte(cfg.JWTSecret))
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "生成 token 失败"})
			return
		}

		c.JSON(http.StatusOK, CAuthResponse{
			Token: tokenString,
			User:  &user,
		})
	}
}

// GetCUserProfile 获取 C 端用户信息
func GetCUserProfile(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录"})
		return
	}

	var user db.CUser
	if err := db.DB.First(&user, uint(userID.(float64))).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "用户不存在"})
		return
	}

	c.JSON(http.StatusOK, user)
}

// UpdateCUserProfile 更新 C 端用户信息
func UpdateCUserProfile(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录"})
		return
	}

	var user db.CUser
	if err := db.DB.First(&user, uint(userID.(float64))).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "用户不存在"})
		return
	}

	// 只允许更新昵称和头像
	var updateReq struct {
		Nickname  string `json:"nickname"`
		AvatarURL string `json:"avatar_url"`
	}
	if err := c.ShouldBindJSON(&updateReq); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if updateReq.Nickname != "" {
		user.Nickname = updateReq.Nickname
	}
	if updateReq.AvatarURL != "" {
		user.AvatarURL = updateReq.AvatarURL
	}

	if err := db.DB.Save(&user).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新失败"})
		return
	}

	c.JSON(http.StatusOK, user)
}

