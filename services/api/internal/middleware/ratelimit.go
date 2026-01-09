package middleware

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// IRateLimiterStore 限流存储接口
type IRateLimiterStore interface {
	Incr(ctx context.Context, key string) (int64, error)
	Expire(ctx context.Context, key string, duration time.Duration) error
	TTL(ctx context.Context, key string) (time.Duration, error)
}

// RateLimitConfig 限流配置
type RateLimitConfig struct {
	MaxRequests int           // 窗口内最大请求数
	Window      time.Duration // 时间窗口
	KeyPrefix   string        // 缓存 Key 前缀
}

// RateLimiter 限流器
type RateLimiter struct {
	store  IRateLimiterStore
	config RateLimitConfig
}

// NewRateLimiter 创建限流器实例
func NewRateLimiter(store IRateLimiterStore, config RateLimitConfig) *RateLimiter {
	return &RateLimiter{
		store:  store,
		config: config,
	}
}

// LimitByIP 按 IP 限流中间件
func (r *RateLimiter) LimitByIP() gin.HandlerFunc {
	return func(c *gin.Context) {
		ip := getClientIP(c)
		key := fmt.Sprintf("%s:%s", r.config.KeyPrefix, ip)

		allowed, retryAfter := r.checkLimit(c.Request.Context(), key)
		if !allowed {
			c.Header("Retry-After", strconv.Itoa(int(retryAfter.Seconds())))
			c.JSON(http.StatusTooManyRequests, gin.H{
				"error":       "请求过于频繁，请稍后再试",
				"retry_after": int(retryAfter.Seconds()),
			})
			c.Abort()
			return
		}

		c.Next()
	}
}

// LimitByUser 按用户限流中间件
// 如果用户未登录，退化为 IP 限流
func (r *RateLimiter) LimitByUser() gin.HandlerFunc {
	return func(c *gin.Context) {
		var key string
		userID, exists := c.Get("user_id")
		if exists {
			uid := uint(userID.(float64))
			key = fmt.Sprintf("%s:%d", r.config.KeyPrefix, uid)
		} else {
			// 未登录用户使用 IP 限流
			ip := getClientIP(c)
			key = fmt.Sprintf("%s:ip:%s", r.config.KeyPrefix, ip)
		}

		allowed, retryAfter := r.checkLimit(c.Request.Context(), key)
		if !allowed {
			c.Header("Retry-After", strconv.Itoa(int(retryAfter.Seconds())))
			c.JSON(http.StatusTooManyRequests, gin.H{
				"error":       "请求过于频繁，请稍后再试",
				"retry_after": int(retryAfter.Seconds()),
			})
			c.Abort()
			return
		}

		c.Next()
	}
}

// checkLimit 检查限流
// 返回是否允许请求，以及重试等待时间
func (r *RateLimiter) checkLimit(ctx context.Context, key string) (bool, time.Duration) {
	count, err := r.store.Incr(ctx, key)
	if err != nil {
		// 存储错误时允许请求通过（降级处理）
		return true, 0
	}

	// 第一次请求，设置过期时间
	if count == 1 {
		_ = r.store.Expire(ctx, key, r.config.Window)
	}

	// 检查是否超过限制
	if count > int64(r.config.MaxRequests) {
		ttl, err := r.store.TTL(ctx, key)
		if err != nil {
			ttl = r.config.Window
		}
		return false, ttl
	}

	return true, 0
}

// getClientIP 获取客户端真实 IP
func getClientIP(c *gin.Context) string {
	// 优先从 X-Forwarded-For 获取
	xff := c.GetHeader("X-Forwarded-For")
	if xff != "" {
		// 取第一个 IP（可能有多个代理）
		ips := strings.Split(xff, ",")
		return strings.TrimSpace(ips[0])
	}

	// 其次从 X-Real-IP 获取
	xri := c.GetHeader("X-Real-IP")
	if xri != "" {
		return xri
	}

	// 最后使用 RemoteAddr
	ip := c.ClientIP()
	// 移除端口号
	if colonIdx := strings.LastIndex(ip, ":"); colonIdx != -1 {
		ip = ip[:colonIdx]
	}
	return ip
}
