// Package interfaces 定义服务接口，用于依赖注入和测试
package interfaces

import (
	"context"
	"time"
)

// ICacheService 定义缓存服务接口
type ICacheService interface {
	// Get 获取缓存值
	Get(ctx context.Context, key string) (string, error)

	// Set 设置缓存值
	Set(ctx context.Context, key string, value interface{}, expiration time.Duration) error

	// Delete 删除缓存
	Delete(ctx context.Context, key string) error

	// Exists 检查 key 是否存在
	Exists(ctx context.Context, key string) (bool, error)

	// SetNX 仅当 key 不存在时设置（用于分布式锁）
	SetNX(ctx context.Context, key string, value interface{}, expiration time.Duration) (bool, error)

	// Incr 自增计数器
	Incr(ctx context.Context, key string) (int64, error)

	// Expire 设置 key 的过期时间
	Expire(ctx context.Context, key string, expiration time.Duration) error

	// TTL 获取 key 的剩余过期时间
	TTL(ctx context.Context, key string) (time.Duration, error)
}
