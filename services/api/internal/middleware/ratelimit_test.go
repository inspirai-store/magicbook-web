package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
)

// MockRateLimiterStore Mock 限流存储
type MockRateLimiterStore struct {
	mock.Mock
}

func (m *MockRateLimiterStore) Incr(ctx context.Context, key string) (int64, error) {
	args := m.Called(ctx, key)
	return args.Get(0).(int64), args.Error(1)
}

func (m *MockRateLimiterStore) Expire(ctx context.Context, key string, duration time.Duration) error {
	args := m.Called(ctx, key, duration)
	return args.Error(0)
}

func (m *MockRateLimiterStore) TTL(ctx context.Context, key string) (time.Duration, error) {
	args := m.Called(ctx, key)
	return args.Get(0).(time.Duration), args.Error(1)
}

func setupRateLimitTestRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	return gin.New()
}

func TestRateLimit_Normal_Passes(t *testing.T) {
	mockStore := new(MockRateLimiterStore)

	// 模拟第一次请求，计数为 1
	mockStore.On("Incr", mock.Anything, mock.AnythingOfType("string")).Return(int64(1), nil)
	mockStore.On("Expire", mock.Anything, mock.AnythingOfType("string"), time.Minute).Return(nil)

	limiter := NewRateLimiter(mockStore, RateLimitConfig{
		MaxRequests: 10,
		Window:      time.Minute,
		KeyPrefix:   "test:ip",
	})

	router := setupRateLimitTestRouter()
	router.Use(limiter.LimitByIP())
	router.GET("/test", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"message": "ok"})
	})

	req, _ := http.NewRequest("GET", "/test", nil)
	req.RemoteAddr = "192.168.1.1:12345"
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)
	mockStore.AssertExpectations(t)
}

func TestRateLimit_IPLimit_Exceeded_Returns429(t *testing.T) {
	mockStore := new(MockRateLimiterStore)

	// 模拟已超过限制
	mockStore.On("Incr", mock.Anything, mock.AnythingOfType("string")).Return(int64(11), nil)
	mockStore.On("TTL", mock.Anything, mock.AnythingOfType("string")).Return(30*time.Second, nil)

	limiter := NewRateLimiter(mockStore, RateLimitConfig{
		MaxRequests: 10,
		Window:      time.Minute,
		KeyPrefix:   "test:ip",
	})

	router := setupRateLimitTestRouter()
	router.Use(limiter.LimitByIP())
	router.GET("/test", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"message": "ok"})
	})

	req, _ := http.NewRequest("GET", "/test", nil)
	req.RemoteAddr = "192.168.1.1:12345"
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusTooManyRequests, w.Code)
	// 检查 Retry-After 头
	assert.NotEmpty(t, w.Header().Get("Retry-After"))
	mockStore.AssertExpectations(t)
}

func TestRateLimit_UserLimit_Exceeded_Returns429(t *testing.T) {
	mockStore := new(MockRateLimiterStore)

	// 模拟已超过限制
	mockStore.On("Incr", mock.Anything, mock.AnythingOfType("string")).Return(int64(31), nil)
	mockStore.On("TTL", mock.Anything, mock.AnythingOfType("string")).Return(45*time.Second, nil)

	limiter := NewRateLimiter(mockStore, RateLimitConfig{
		MaxRequests: 30,
		Window:      time.Minute,
		KeyPrefix:   "test:user",
	})

	router := setupRateLimitTestRouter()
	router.Use(limiter.LimitByUser())
	router.GET("/test", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"message": "ok"})
	})

	req, _ := http.NewRequest("GET", "/test", nil)
	w := httptest.NewRecorder()

	// 设置用户 ID 上下文
	router.ServeHTTP(w, req)

	// 由于没有用户 ID，会退化到 IP 限流
	assert.Equal(t, http.StatusTooManyRequests, w.Code)
	mockStore.AssertExpectations(t)
}

func TestRateLimit_UserLimit_WithUserID(t *testing.T) {
	mockStore := new(MockRateLimiterStore)

	// 模拟正常请求（非第一次，计数为 5，不会调用 Expire）
	mockStore.On("Incr", mock.Anything, "test:user:1").Return(int64(5), nil)

	limiter := NewRateLimiter(mockStore, RateLimitConfig{
		MaxRequests: 30,
		Window:      time.Minute,
		KeyPrefix:   "test:user",
	})

	router := setupRateLimitTestRouter()
	router.Use(func(c *gin.Context) {
		c.Set("user_id", float64(1)) // 模拟已登录用户
		c.Next()
	})
	router.Use(limiter.LimitByUser())
	router.GET("/test", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"message": "ok"})
	})

	req, _ := http.NewRequest("GET", "/test", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)
	mockStore.AssertExpectations(t)
}

func TestRateLimit_StoreError_Passes(t *testing.T) {
	mockStore := new(MockRateLimiterStore)

	// 模拟存储错误
	mockStore.On("Incr", mock.Anything, mock.AnythingOfType("string")).Return(int64(0), assert.AnError)

	limiter := NewRateLimiter(mockStore, RateLimitConfig{
		MaxRequests: 10,
		Window:      time.Minute,
		KeyPrefix:   "test:ip",
	})

	router := setupRateLimitTestRouter()
	router.Use(limiter.LimitByIP())
	router.GET("/test", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"message": "ok"})
	})

	req, _ := http.NewRequest("GET", "/test", nil)
	req.RemoteAddr = "192.168.1.1:12345"
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	// 存储错误时应该允许请求通过（降级处理）
	assert.Equal(t, http.StatusOK, w.Code)
	mockStore.AssertExpectations(t)
}

func TestRateLimit_MultipleRequests(t *testing.T) {
	mockStore := new(MockRateLimiterStore)

	// 模拟连续请求
	mockStore.On("Incr", mock.Anything, mock.AnythingOfType("string")).Return(int64(1), nil).Once()
	mockStore.On("Expire", mock.Anything, mock.AnythingOfType("string"), time.Minute).Return(nil).Once()
	mockStore.On("Incr", mock.Anything, mock.AnythingOfType("string")).Return(int64(2), nil).Once()
	mockStore.On("Incr", mock.Anything, mock.AnythingOfType("string")).Return(int64(3), nil).Once()

	limiter := NewRateLimiter(mockStore, RateLimitConfig{
		MaxRequests: 10,
		Window:      time.Minute,
		KeyPrefix:   "test:ip",
	})

	router := setupRateLimitTestRouter()
	router.Use(limiter.LimitByIP())
	router.GET("/test", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"message": "ok"})
	})

	// 发送 3 个请求
	for i := 0; i < 3; i++ {
		req, _ := http.NewRequest("GET", "/test", nil)
		req.RemoteAddr = "192.168.1.1:12345"
		w := httptest.NewRecorder()

		router.ServeHTTP(w, req)

		assert.Equal(t, http.StatusOK, w.Code)
	}

	mockStore.AssertExpectations(t)
}
