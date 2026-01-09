// Package interfaces 定义服务接口，用于依赖注入和测试
package interfaces

import (
	"context"
	"errors"

	"github.com/yuni-ai/magic-book/internal/db"
)

// 用户服务错误
var (
	ErrUserNotFound = errors.New("user not found")
)

// IUserService 定义用户服务接口
type IUserService interface {
	// GetByID 根据 ID 获取用户
	GetByID(ctx context.Context, id uint) (*db.CUser, error)

	// GetByOpenID 根据 OpenID 获取用户
	GetByOpenID(ctx context.Context, openID string) (*db.CUser, error)

	// Create 创建用户
	Create(ctx context.Context, user *db.CUser) error

	// Update 更新用户信息
	Update(ctx context.Context, user *db.CUser) error

	// UpdateProfile 更新用户个人信息
	UpdateProfile(ctx context.Context, id uint, nickname, avatarURL string) error

	// BindPhone 绑定手机号
	BindPhone(ctx context.Context, id uint, phone string) error

	// GetUserStats 获取用户统计信息
	GetUserStats(ctx context.Context, id uint) (*UserStats, error)
}

// UserStats 用户统计信息
type UserStats struct {
	TotalFavorites int64 `json:"total_favorites"`
	TotalReadings  int64 `json:"total_readings"`
	TotalReadTime  int64 `json:"total_read_time"` // 秒
}
