package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
	"github.com/yuni-ai/magic-book/internal/services"
)

// MockConfigCacheService Mock 配置缓存服务
type MockConfigCacheService struct {
	mock.Mock
}

func (m *MockConfigCacheService) Get(ctx context.Context, key string, dest interface{}) error {
	args := m.Called(ctx, key, dest)
	return args.Error(0)
}

func (m *MockConfigCacheService) Set(ctx context.Context, key string, value interface{}, ttl time.Duration) error {
	args := m.Called(ctx, key, value, ttl)
	return args.Error(0)
}

func (m *MockConfigCacheService) Delete(ctx context.Context, keys ...string) error {
	args := m.Called(ctx, keys)
	return args.Error(0)
}

func setupConfigTestRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	return gin.New()
}

func TestConfigHandler_GetConfig_FromCache(t *testing.T) {
	mockCache := new(MockConfigCacheService)

	// 模拟缓存命中
	mockCache.On("Get", mock.Anything, services.CacheKeyClientConfig, mock.AnythingOfType("*handlers.ClientConfig")).
		Run(func(args mock.Arguments) {
			dest := args.Get(2).(*ClientConfig)
			*dest = ClientConfig{
				AppVersion:    "1.0.0",
				MinVersion:    "0.9.0",
				ForceUpdate:   false,
				UpdateURL:     "https://example.com/update",
				Announcement:  "欢迎使用！",
				EnableComment: true,
				EnableShare:   true,
				FeedbackTags:  []string{"有趣", "推荐", "教育性强"},
			}
		}).
		Return(nil)

	handler := NewConfigHandler(mockCache, getDefaultConfig())

	router := setupConfigTestRouter()
	router.GET("/api/c/config", handler.GetConfig)

	req, _ := http.NewRequest("GET", "/api/c/config", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp ClientConfig
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.Equal(t, "1.0.0", resp.AppVersion)
	assert.Equal(t, "0.9.0", resp.MinVersion)
	assert.False(t, resp.ForceUpdate)
	assert.True(t, resp.EnableComment)
	assert.Len(t, resp.FeedbackTags, 3)

	mockCache.AssertExpectations(t)
}

func TestConfigHandler_GetConfig_FromDefault(t *testing.T) {
	mockCache := new(MockConfigCacheService)

	// 模拟缓存未命中
	mockCache.On("Get", mock.Anything, services.CacheKeyClientConfig, mock.AnythingOfType("*handlers.ClientConfig")).
		Return(services.ErrCacheMiss)

	// 模拟设置缓存
	mockCache.On("Set", mock.Anything, services.CacheKeyClientConfig, mock.AnythingOfType("ClientConfig"), mock.AnythingOfType("time.Duration")).
		Return(nil)

	defaultConfig := ClientConfig{
		AppVersion:    "2.0.0",
		MinVersion:    "1.0.0",
		ForceUpdate:   true,
		UpdateURL:     "https://example.com/v2",
		Announcement:  "新版本发布！",
		EnableComment: false,
		EnableShare:   true,
		FeedbackTags:  []string{"好看", "不好看"},
	}

	handler := NewConfigHandler(mockCache, defaultConfig)

	router := setupConfigTestRouter()
	router.GET("/api/c/config", handler.GetConfig)

	req, _ := http.NewRequest("GET", "/api/c/config", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp ClientConfig
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.Equal(t, "2.0.0", resp.AppVersion)
	assert.True(t, resp.ForceUpdate)
	assert.False(t, resp.EnableComment)

	mockCache.AssertExpectations(t)
}

func TestConfigHandler_GetConfig_CacheSetFails_StillReturnsConfig(t *testing.T) {
	mockCache := new(MockConfigCacheService)

	// 模拟缓存未命中
	mockCache.On("Get", mock.Anything, services.CacheKeyClientConfig, mock.AnythingOfType("*handlers.ClientConfig")).
		Return(services.ErrCacheMiss)

	// 模拟设置缓存失败
	mockCache.On("Set", mock.Anything, services.CacheKeyClientConfig, mock.AnythingOfType("ClientConfig"), mock.AnythingOfType("time.Duration")).
		Return(assert.AnError)

	handler := NewConfigHandler(mockCache, getDefaultConfig())

	router := setupConfigTestRouter()
	router.GET("/api/c/config", handler.GetConfig)

	req, _ := http.NewRequest("GET", "/api/c/config", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	// 即使缓存设置失败，仍然返回配置
	assert.Equal(t, http.StatusOK, w.Code)

	var resp ClientConfig
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.NotEmpty(t, resp.AppVersion)

	mockCache.AssertExpectations(t)
}

// getDefaultConfig 获取默认配置（用于测试）
func getDefaultConfig() ClientConfig {
	return ClientConfig{
		AppVersion:    "1.0.0",
		MinVersion:    "0.9.0",
		ForceUpdate:   false,
		UpdateURL:     "https://example.com/update",
		Announcement:  "",
		EnableComment: true,
		EnableShare:   true,
		FeedbackTags:  []string{"有趣", "推荐", "教育性强", "画面精美", "故事有趣"},
	}
}
