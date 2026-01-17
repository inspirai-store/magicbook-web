package handlers

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/interfaces"
	"github.com/yuni-ai/magic-book/internal/services"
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

// IWechatService 微信服务接口
type IWechatService interface {
	Code2Session(code string) (*services.Code2SessionResult, error)
}

// IUserRepository 用户仓库接口
type IUserRepository interface {
	FindByOpenID(openID string) (*db.CUser, error)
	Create(user *db.CUser) error
	Update(user *db.CUser) error
}

// ICacheService 缓存服务接口（用于存储 session_key）
type ICacheService interface {
	Get(ctx context.Context, key string, dest interface{}) error
	Set(ctx context.Context, key string, value interface{}, ttl time.Duration) error
	Delete(ctx context.Context, keys ...string) error
}

// CAuthHandler C 端用户认证 Handler
type CAuthHandler struct {
	wechatSvc  IWechatService
	userRepo   IUserRepository
	cacheSvc   ICacheService
	jwtSecret  string
}

// NewCAuthHandler 创建 CAuthHandler 实例
func NewCAuthHandler(
	wechatSvc IWechatService,
	userRepo IUserRepository,
	cacheSvc ICacheService,
	jwtSecret string,
) *CAuthHandler {
	return &CAuthHandler{
		wechatSvc:  wechatSvc,
		userRepo:   userRepo,
		cacheSvc:   cacheSvc,
		jwtSecret:  jwtSecret,
	}
}

// WechatLoginRequest 微信登录请求
type WechatLoginRequest struct {
	Code      string `json:"code" binding:"required"`
	Nickname  string `json:"nickname"`   // 可选：用户昵称（从前端授权获取）
	AvatarURL string `json:"avatar_url"` // 可选：头像 URL（从前端授权获取）
}

// WechatLogin 微信小程序登录
func (h *CAuthHandler) WechatLogin(c *gin.Context) {
	var req WechatLoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "code is required"})
		return
	}

	if req.Code == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "code is required"})
		return
	}

	// 调用微信 API 获取 openid
	result, err := h.wechatSvc.Code2Session(req.Code)
	if err != nil {
		var wechatErr *services.WechatError
		if errors.As(err, &wechatErr) {
			// 根据微信错误码返回不同的 HTTP 状态码
			switch wechatErr.ErrCode {
			case services.WechatErrCodeInvalidCode, services.WechatErrCodeCodeUsed:
				c.JSON(http.StatusBadRequest, gin.H{"error": wechatErr.ErrMsg})
			case services.WechatErrCodeSystemError, services.WechatErrCodeFrequencyLimit:
				c.JSON(http.StatusServiceUnavailable, gin.H{"error": "微信服务暂时不可用"})
			default:
				c.JSON(http.StatusBadRequest, gin.H{"error": wechatErr.ErrMsg})
			}
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "微信登录失败"})
		return
	}

	// 查找或创建用户
	user, err := h.userRepo.FindByOpenID(result.OpenID)
	if err != nil {
		if errors.Is(err, interfaces.ErrUserNotFound) {
			// 创建新用户
			nickname := req.Nickname
			if nickname == "" {
				nickname = "微信用户"
			}
			user = &db.CUser{
				OpenID:    result.OpenID,
				UnionID:   result.UnionID,
				Platform:  "wechat_mini",
				Nickname:  nickname,
				AvatarURL: req.AvatarURL,
			}
			if err := h.userRepo.Create(user); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "创建用户失败"})
				return
			}
		} else {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "查询用户失败"})
			return
		}
	} else {
		// 用户已存在，更新昵称和头像（如果前端有传）
		needUpdate := false
		if req.Nickname != "" && req.Nickname != user.Nickname {
			user.Nickname = req.Nickname
			needUpdate = true
		}
		if req.AvatarURL != "" && req.AvatarURL != user.AvatarURL {
			user.AvatarURL = req.AvatarURL
			needUpdate = true
		}
		if needUpdate {
			_ = h.userRepo.Update(user)
		}
	}

	// 缓存 session_key（用于后续解密手机号等操作）
	sessionKeyKey := services.SessionKey(result.OpenID)
	_ = h.cacheSvc.Set(c.Request.Context(), sessionKeyKey, result.SessionKey, 7*24*time.Hour)

	// 生成 JWT Token
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"user_id":  user.ID,
		"open_id":  user.OpenID,
		"platform": user.Platform,
		"type":     "c_user",
		"exp":      time.Now().Add(7 * 24 * time.Hour).Unix(),
	})

	tokenString, err := token.SignedString([]byte(h.jwtSecret))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "生成 token 失败"})
		return
	}

	c.JSON(http.StatusOK, CAuthResponse{
		Token: tokenString,
		User:  user,
	})
}

// RefreshToken Token 刷新常量
const (
	// TokenRefreshWindow Token 刷新窗口（剩余有效期小于此值时可刷新）
	TokenRefreshWindow = 2 * 24 * time.Hour // 2 天
	// TokenValidity Token 有效期
	TokenValidity = 7 * 24 * time.Hour // 7 天
)

// RefreshToken 刷新 JWT Token
func (h *CAuthHandler) RefreshToken(c *gin.Context) {
	// 从 Header 获取 Token
	authHeader := c.GetHeader("Authorization")
	if authHeader == "" || len(authHeader) < 8 || authHeader[:7] != "Bearer " {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "missing or invalid authorization header"})
		return
	}
	tokenString := authHeader[7:]

	// 解析 Token（不验证过期，因为我们要允许刚过期的 token 刷新）
	token, err := jwt.Parse(tokenString, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, errors.New("invalid signing method")
		}
		return []byte(h.jwtSecret), nil
	})

	if err != nil {
		// 检查是否只是过期错误
		if !errors.Is(err, jwt.ErrTokenExpired) {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token"})
			return
		}
		// Token 已过期
		c.JSON(http.StatusUnauthorized, gin.H{"error": "token expired"})
		return
	}

	// 获取 claims
	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok || !token.Valid {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token claims"})
		return
	}

	// 检查 Token 类型
	if claims["type"] != "c_user" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token type"})
		return
	}

	// 获取过期时间
	exp, ok := claims["exp"].(float64)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token expiration"})
		return
	}

	expTime := time.Unix(int64(exp), 0)
	remainingTime := time.Until(expTime)

	// 检查是否在刷新窗口内（剩余有效期 <= 2 天）
	if remainingTime > TokenRefreshWindow {
		c.JSON(http.StatusBadRequest, gin.H{"error": "too early to refresh token"})
		return
	}

	// 生成新 Token
	userID := claims["user_id"]
	openID := claims["open_id"]
	platform := claims["platform"]

	newToken := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"user_id":  userID,
		"open_id":  openID,
		"platform": platform,
		"type":     "c_user",
		"exp":      time.Now().Add(TokenValidity).Unix(),
		"iat":      time.Now().Unix(),
	})

	newTokenString, err := newToken.SignedString([]byte(h.jwtSecret))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to generate new token"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"token": newTokenString,
	})
}

