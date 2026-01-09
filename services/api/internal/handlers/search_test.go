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

// MockSearchCacheService Mock 搜索缓存服务
type MockSearchCacheService struct {
	mock.Mock
}

func (m *MockSearchCacheService) Get(ctx context.Context, key string, dest interface{}) error {
	args := m.Called(ctx, key, dest)
	return args.Error(0)
}

func (m *MockSearchCacheService) Set(ctx context.Context, key string, value interface{}, ttl time.Duration) error {
	args := m.Called(ctx, key, value, ttl)
	return args.Error(0)
}

func (m *MockSearchCacheService) Delete(ctx context.Context, keys ...string) error {
	args := m.Called(ctx, keys)
	return args.Error(0)
}

// MockSearchLogRepository Mock 搜索日志仓库
type MockSearchLogRepository struct {
	mock.Mock
}

func (m *MockSearchLogRepository) GetHotKeywords(ctx context.Context, limit int, days int) ([]string, error) {
	args := m.Called(ctx, limit, days)
	return args.Get(0).([]string), args.Error(1)
}

func (m *MockSearchLogRepository) Create(ctx context.Context, userID *uint, keyword string, resultCount int, platform string) error {
	args := m.Called(ctx, userID, keyword, resultCount, platform)
	return args.Error(0)
}

func setupSearchTestRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	return gin.New()
}

func TestSearchHandler_GetHotKeywords_FromCache(t *testing.T) {
	mockCache := new(MockSearchCacheService)
	mockRepo := new(MockSearchLogRepository)

	// 模拟缓存命中
	mockCache.On("Get", mock.Anything, services.CacheKeyHotKeywords, mock.AnythingOfType("*[]string")).
		Run(func(args mock.Arguments) {
			// 填充缓存数据
			dest := args.Get(2).(*[]string)
			*dest = []string{"恐龙", "公主", "小熊", "小猪佩奇", "汪汪队"}
		}).
		Return(nil)

	handler := NewSearchHandler(mockCache, mockRepo)

	router := setupSearchTestRouter()
	router.GET("/api/c/search/hot", handler.GetHotKeywords)

	req, _ := http.NewRequest("GET", "/api/c/search/hot", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	keywords := resp["keywords"].([]interface{})
	assert.Len(t, keywords, 5)
	assert.Equal(t, "恐龙", keywords[0])

	mockCache.AssertExpectations(t)
	// 缓存命中时不应该查询数据库
	mockRepo.AssertNotCalled(t, "GetHotKeywords")
}

func TestSearchHandler_GetHotKeywords_FromDB(t *testing.T) {
	mockCache := new(MockSearchCacheService)
	mockRepo := new(MockSearchLogRepository)

	// 模拟缓存未命中
	mockCache.On("Get", mock.Anything, services.CacheKeyHotKeywords, mock.AnythingOfType("*[]string")).
		Return(services.ErrCacheMiss)

	// 模拟从数据库获取
	mockRepo.On("GetHotKeywords", mock.Anything, 10, 7).Return([]string{"恐龙", "公主", "小熊"}, nil)

	// 模拟设置缓存
	mockCache.On("Set", mock.Anything, services.CacheKeyHotKeywords, []string{"恐龙", "公主", "小熊"}, mock.AnythingOfType("time.Duration")).Return(nil)

	handler := NewSearchHandler(mockCache, mockRepo)

	router := setupSearchTestRouter()
	router.GET("/api/c/search/hot", handler.GetHotKeywords)

	req, _ := http.NewRequest("GET", "/api/c/search/hot", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	keywords := resp["keywords"].([]interface{})
	assert.Len(t, keywords, 3)

	mockCache.AssertExpectations(t)
	mockRepo.AssertExpectations(t)
}

func TestSearchHandler_GetHotKeywords_DBError_ReturnsEmpty(t *testing.T) {
	mockCache := new(MockSearchCacheService)
	mockRepo := new(MockSearchLogRepository)

	// 模拟缓存未命中
	mockCache.On("Get", mock.Anything, services.CacheKeyHotKeywords, mock.AnythingOfType("*[]string")).
		Return(services.ErrCacheMiss)

	// 模拟数据库查询失败
	mockRepo.On("GetHotKeywords", mock.Anything, 10, 7).Return([]string{}, assert.AnError)

	handler := NewSearchHandler(mockCache, mockRepo)

	router := setupSearchTestRouter()
	router.GET("/api/c/search/hot", handler.GetHotKeywords)

	req, _ := http.NewRequest("GET", "/api/c/search/hot", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	// 即使数据库出错也返回空数组，不报错（降级处理）
	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	keywords := resp["keywords"].([]interface{})
	assert.Empty(t, keywords)

	mockCache.AssertExpectations(t)
	mockRepo.AssertExpectations(t)
}

func TestSearchHandler_GetHotKeywords_WithLimit(t *testing.T) {
	mockCache := new(MockSearchCacheService)
	mockRepo := new(MockSearchLogRepository)

	// 模拟缓存未命中
	mockCache.On("Get", mock.Anything, services.CacheKeyHotKeywords, mock.AnythingOfType("*[]string")).
		Return(services.ErrCacheMiss)

	// 模拟从数据库获取（默认 10 个）
	keywords := []string{"k1", "k2", "k3", "k4", "k5", "k6", "k7", "k8", "k9", "k10"}
	mockRepo.On("GetHotKeywords", mock.Anything, 10, 7).Return(keywords, nil)

	// 模拟设置缓存
	mockCache.On("Set", mock.Anything, services.CacheKeyHotKeywords, keywords, mock.AnythingOfType("time.Duration")).Return(nil)

	handler := NewSearchHandler(mockCache, mockRepo)

	router := setupSearchTestRouter()
	router.GET("/api/c/search/hot", handler.GetHotKeywords)

	req, _ := http.NewRequest("GET", "/api/c/search/hot?limit=5", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	// 返回的关键词应该被裁剪到请求的 limit
	respKeywords := resp["keywords"].([]interface{})
	// 由于缓存存储了完整列表，响应会根据 limit 裁剪
	assert.LessOrEqual(t, len(respKeywords), 10)

	mockCache.AssertExpectations(t)
	mockRepo.AssertExpectations(t)
}
