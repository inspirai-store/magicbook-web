// Package interfaces 定义服务接口，用于依赖注入和测试
package interfaces

import (
	"context"
)

// TokenPair 令牌对
type TokenPair struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	ExpiresIn    int64  `json:"expires_in"` // 秒
}

// TokenClaims Token 声明
type TokenClaims struct {
	UserID   uint   `json:"user_id"`
	OpenID   string `json:"open_id,omitempty"`
	Platform string `json:"platform,omitempty"`
	Role     string `json:"role,omitempty"`
}

// IAuthService 定义认证服务接口
type IAuthService interface {
	// GenerateTokenPair 生成令牌对（access_token + refresh_token）
	GenerateTokenPair(ctx context.Context, claims *TokenClaims) (*TokenPair, error)

	// ValidateAccessToken 验证 access_token
	ValidateAccessToken(ctx context.Context, token string) (*TokenClaims, error)

	// RefreshTokens 使用 refresh_token 刷新令牌
	RefreshTokens(ctx context.Context, refreshToken string) (*TokenPair, error)

	// RevokeToken 撤销令牌
	RevokeToken(ctx context.Context, token string) error

	// RevokeAllTokens 撤销用户所有令牌
	RevokeAllTokens(ctx context.Context, userID uint) error
}
