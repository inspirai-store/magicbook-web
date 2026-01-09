// Package interfaces 定义服务接口，用于依赖注入和测试
package interfaces

import (
	"context"

	"github.com/yuni-ai/magic-book/internal/db"
)

// FavoriteStatus 收藏状态
type FavoriteStatus struct {
	BookID      uint `json:"book_id"`
	IsFavorited bool `json:"is_favorited"`
}

// IFavoriteService 定义收藏服务接口
type IFavoriteService interface {
	// GetByUserID 获取用户的收藏列表
	GetByUserID(ctx context.Context, userID uint, page, pageSize int) ([]db.Favorite, int64, error)

	// Add 添加收藏
	Add(ctx context.Context, userID, bookID uint) error

	// Remove 取消收藏
	Remove(ctx context.Context, userID, bookID uint) error

	// IsFavorited 检查是否已收藏
	IsFavorited(ctx context.Context, userID, bookID uint) (bool, error)

	// BatchCheck 批量检查收藏状态
	BatchCheck(ctx context.Context, userID uint, bookIDs []uint) ([]FavoriteStatus, error)

	// Sync 同步本地收藏到服务器
	Sync(ctx context.Context, userID uint, localFavorites []uint) error

	// Count 统计用户收藏数
	Count(ctx context.Context, userID uint) (int64, error)
}
