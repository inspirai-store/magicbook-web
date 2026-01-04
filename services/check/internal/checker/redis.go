package checker

import (
	"context"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
)

// RedisChecker Redis 检查器
type RedisChecker struct {
	addr     string
	password string
	db       int
}

// NewRedisChecker 创建 Redis 检查器
func NewRedisChecker(addr, password string, db int) *RedisChecker {
	return &RedisChecker{
		addr:     addr,
		password: password,
		db:       db,
	}
}

// Name 返回检查器名称
func (c *RedisChecker) Name() string {
	return "Redis"
}

// Check 执行检查
func (c *RedisChecker) Check(ctx context.Context) error {
	// 创建 Redis 客户端
	client := redis.NewClient(&redis.Options{
		Addr:     c.addr,
		Password: c.password,
		DB:       c.db,
	})

	// 设置超时
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	defer client.Close()

	// 执行 PING 命令
	pong, err := client.Ping(ctx).Result()
	if err != nil {
		return fmt.Errorf("failed to ping Redis: %w", err)
	}

	// 验证响应
	if pong != "PONG" {
		return fmt.Errorf("unexpected PING response: %s", pong)
	}

	return nil
}
