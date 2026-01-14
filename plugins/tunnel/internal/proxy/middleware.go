package proxy

import (
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/yuni-ai/tunnel/internal/config"
	"github.com/yuni-ai/tunnel/internal/crypto"
)

// RateLimiter 简单的令牌桶限流器
type RateLimiter struct {
	mu       sync.Mutex
	tokens   map[string]int       // apiKey -> 剩余令牌
	limits   map[string]int       // apiKey -> 每分钟限制
	lastReset time.Time
}

// NewRateLimiter 创建限流器
func NewRateLimiter(cfg *config.Config) *RateLimiter {
	rl := &RateLimiter{
		tokens:   make(map[string]int),
		limits:   make(map[string]int),
		lastReset: time.Now(),
	}

	for _, key := range cfg.Auth.APIKeys {
		rl.tokens[key.Key] = key.RateLimit
		rl.limits[key.Key] = key.RateLimit
	}

	return rl
}

// Allow 检查是否允许请求
func (rl *RateLimiter) Allow(apiKey string) bool {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	// 每分钟重置令牌
	if time.Since(rl.lastReset) >= time.Minute {
		for key := range rl.tokens {
			rl.tokens[key] = rl.limits[key]
		}
		rl.lastReset = time.Now()
	}

	if tokens, ok := rl.tokens[apiKey]; ok && tokens > 0 {
		rl.tokens[apiKey]--
		return true
	}
	return false
}

// AuthMiddleware 认证中间件
type AuthMiddleware struct {
	cfg         *config.Config
	signer      *crypto.Signer
	rateLimiter *RateLimiter
}

// NewAuthMiddleware 创建认证中间件
func NewAuthMiddleware(cfg *config.Config) *AuthMiddleware {
	return &AuthMiddleware{
		cfg:         cfg,
		signer:      crypto.NewSigner(cfg.Auth.HMACSecret),
		rateLimiter: NewRateLimiter(cfg),
	}
}

// Wrap 包装处理器
func (m *AuthMiddleware) Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// 跳过健康检查
		if r.URL.Path == "/health" {
			next.ServeHTTP(w, r)
			return
		}

		// 获取 API Key
		apiKey := r.Header.Get("X-Tunnel-API-Key")
		if apiKey == "" {
			http.Error(w, "缺少 API Key", http.StatusUnauthorized)
			return
		}

		// 验证 API Key
		keyConfig := m.cfg.GetAPIKey(apiKey)
		if keyConfig == nil {
			http.Error(w, "无效的 API Key", http.StatusUnauthorized)
			return
		}

		// 限流检查
		if !m.rateLimiter.Allow(apiKey) {
			http.Error(w, "请求过于频繁", http.StatusTooManyRequests)
			return
		}

		next.ServeHTTP(w, r)
	})
}

// LoggingMiddleware 日志中间件
type LoggingMiddleware struct {
	level string
}

// NewLoggingMiddleware 创建日志中间件
func NewLoggingMiddleware(level string) *LoggingMiddleware {
	return &LoggingMiddleware{level: level}
}

// Wrap 包装处理器
func (m *LoggingMiddleware) Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()

		// 包装 ResponseWriter 以捕获状态码
		wrapped := &responseWriter{ResponseWriter: w, statusCode: http.StatusOK}

		next.ServeHTTP(wrapped, r)

		duration := time.Since(start)

		// 跳过健康检查的日志（除非是 debug 级别）
		if r.URL.Path == "/health" && m.level != "debug" {
			return
		}

		log.Printf("[%s] %s %s - %d - %v",
			r.Method,
			r.URL.Path,
			r.Header.Get("X-Tunnel-API-Key"),
			wrapped.statusCode,
			duration,
		)
	})
}

// responseWriter 包装 http.ResponseWriter 以捕获状态码
type responseWriter struct {
	http.ResponseWriter
	statusCode int
}

func (rw *responseWriter) WriteHeader(code int) {
	rw.statusCode = code
	rw.ResponseWriter.WriteHeader(code)
}

// RecoveryMiddleware 恢复中间件（防止 panic）
type RecoveryMiddleware struct{}

// NewRecoveryMiddleware 创建恢复中间件
func NewRecoveryMiddleware() *RecoveryMiddleware {
	return &RecoveryMiddleware{}
}

// Wrap 包装处理器
func (m *RecoveryMiddleware) Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if err := recover(); err != nil {
				log.Printf("[PANIC] %v", err)
				http.Error(w, "内部服务器错误", http.StatusInternalServerError)
			}
		}()

		next.ServeHTTP(w, r)
	})
}

// CORSMiddleware CORS 中间件
type CORSMiddleware struct{}

// NewCORSMiddleware 创建 CORS 中间件
func NewCORSMiddleware() *CORSMiddleware {
	return &CORSMiddleware{}
}

// Wrap 包装处理器
func (m *CORSMiddleware) Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-Tunnel-API-Key, X-Tunnel-Signature, X-Tunnel-Timestamp, X-Tunnel-Request-ID")

		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}

		next.ServeHTTP(w, r)
	})
}
