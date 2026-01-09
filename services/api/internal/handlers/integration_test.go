package handlers

import (
	"bytes"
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
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/interfaces"
	"github.com/yuni-ai/magic-book/internal/services"
)

// 集成测试：验证完整的用户流程

// ========== Mock 定义 ==========

// MockIntegrationWechatService 模拟微信服务
type MockIntegrationWechatService struct {
	mock.Mock
}

func (m *MockIntegrationWechatService) Code2Session(code string) (*services.Code2SessionResult, error) {
	args := m.Called(code)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*services.Code2SessionResult), args.Error(1)
}

// MockIntegrationUserRepository 模拟用户仓库
type MockIntegrationUserRepository struct {
	mock.Mock
	users map[string]*db.CUser
}

func NewMockIntegrationUserRepository() *MockIntegrationUserRepository {
	return &MockIntegrationUserRepository{
		users: make(map[string]*db.CUser),
	}
}

func (m *MockIntegrationUserRepository) FindByOpenID(openID string) (*db.CUser, error) {
	args := m.Called(openID)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.CUser), args.Error(1)
}

func (m *MockIntegrationUserRepository) Create(user *db.CUser) error {
	args := m.Called(user)
	if args.Error(0) == nil {
		user.ID = 1 // 模拟分配 ID
		m.users[user.OpenID] = user
	}
	return args.Error(0)
}

func (m *MockIntegrationUserRepository) Update(user *db.CUser) error {
	args := m.Called(user)
	return args.Error(0)
}

// MockIntegrationCacheService 模拟缓存服务
type MockIntegrationCacheService struct {
	mock.Mock
	cache map[string]interface{}
}

func NewMockIntegrationCacheService() *MockIntegrationCacheService {
	return &MockIntegrationCacheService{
		cache: make(map[string]interface{}),
	}
}

func (m *MockIntegrationCacheService) Get(ctx context.Context, key string, dest interface{}) error {
	args := m.Called(ctx, key, dest)
	return args.Error(0)
}

func (m *MockIntegrationCacheService) Set(ctx context.Context, key string, value interface{}, ttl time.Duration) error {
	args := m.Called(ctx, key, value, ttl)
	m.cache[key] = value
	return args.Error(0)
}

func (m *MockIntegrationCacheService) Delete(ctx context.Context, keys ...string) error {
	args := m.Called(ctx, keys)
	for _, key := range keys {
		delete(m.cache, key)
	}
	return args.Error(0)
}

// ========== 集成测试 ==========

func setupIntegrationTestRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	return gin.New()
}

// TestIntegration_LoginFlow 测试完整登录流程
// 流程：微信登录 -> 新用户创建 -> 返回 Token -> Token 刷新
func TestIntegration_LoginFlow(t *testing.T) {
	// 准备 Mock 服务
	mockWechat := new(MockIntegrationWechatService)
	mockUserRepo := NewMockIntegrationUserRepository()
	mockCache := NewMockIntegrationCacheService()

	// 1. 模拟微信登录成功
	mockWechat.On("Code2Session", "valid_code").Return(&services.Code2SessionResult{
		OpenID:     "openid_123",
		SessionKey: "session_key_abc",
		UnionID:    "unionid_456",
	}, nil)

	// 2. 模拟用户不存在（新用户）
	mockUserRepo.On("FindByOpenID", "openid_123").Return(nil, interfaces.ErrUserNotFound).Once()

	// 3. 模拟创建用户成功
	mockUserRepo.On("Create", mock.AnythingOfType("*db.CUser")).Return(nil)

	// 4. 模拟缓存 session_key
	mockCache.On("Set", mock.Anything, mock.AnythingOfType("string"), mock.Anything, mock.AnythingOfType("time.Duration")).Return(nil)

	// 创建 Handler
	authHandler := NewCAuthHandler(mockWechat, mockUserRepo, mockCache, "test_jwt_secret")

	router := setupIntegrationTestRouter()
	router.POST("/api/c/auth/wechat-login", authHandler.WechatLogin)

	// 执行登录请求
	body := `{"code": "valid_code"}`
	req, _ := http.NewRequest("POST", "/api/c/auth/wechat-login", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	// 验证响应
	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	// 验证返回了 Token
	assert.NotEmpty(t, resp["token"])
	assert.NotNil(t, resp["user"])

	// 验证 Mock 调用
	mockWechat.AssertExpectations(t)
	mockUserRepo.AssertExpectations(t)
	mockCache.AssertExpectations(t)
}

// TestIntegration_FavoriteFlow 测试收藏流程
// 流程：添加收藏 -> 检查收藏状态 -> 取消收藏
func TestIntegration_FavoriteFlow(t *testing.T) {
	mockFavRepo := new(MockFavoriteRepository)
	mockBookRepo := new(MockBookRepository)
	mockCache := new(MockFavoriteCacheService)

	// 1. 检查绘本存在
	mockBookRepo.On("FindPublishedByID", uint(10)).Return(&db.Book{
		ID:     10,
		Title:  "测试绘本",
		Status: "published",
	}, nil)

	// 2. 检查未收藏
	mockFavRepo.On("FindByUserAndBookIDs", uint(1), []uint{10}).Return([]db.Favorite{}, nil).Once()

	// 3. 创建收藏
	mockFavRepo.On("Create", mock.AnythingOfType("*db.Favorite")).Return(nil)

	// 4. 清除缓存
	mockCache.On("Delete", mock.Anything, mock.Anything).Return(nil)

	// 5. 再次检查收藏状态（已收藏）
	mockFavRepo.On("FindByUserAndBookIDs", uint(1), []uint{10}).Return([]db.Favorite{
		{ID: 1, UserID: 1, BookID: 10},
	}, nil).Once()

	// 6. 删除收藏
	mockFavRepo.On("Delete", uint(1), uint(10)).Return(nil)

	handler := NewFavoriteHandlerWithCache(mockFavRepo, mockBookRepo, mockCache)

	router := setupIntegrationTestRouter()
	router.POST("/api/c/favorites", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.AddFavorite(c)
	})
	router.POST("/api/c/favorites/check", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.CheckFavorites(c)
	})
	router.DELETE("/api/c/favorites/:book_id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.RemoveFavorite(c)
	})

	// Step 1: 添加收藏
	addReq, _ := http.NewRequest("POST", "/api/c/favorites", bytes.NewBufferString(`{"book_id": 10}`))
	addReq.Header.Set("Content-Type", "application/json")
	addW := httptest.NewRecorder()
	router.ServeHTTP(addW, addReq)
	assert.Equal(t, http.StatusCreated, addW.Code)

	// Step 2: 检查收藏状态
	checkReq, _ := http.NewRequest("POST", "/api/c/favorites/check", bytes.NewBufferString(`{"book_ids": [10]}`))
	checkReq.Header.Set("Content-Type", "application/json")
	checkW := httptest.NewRecorder()
	router.ServeHTTP(checkW, checkReq)
	assert.Equal(t, http.StatusOK, checkW.Code)

	var checkResp CheckFavoritesResponse
	json.Unmarshal(checkW.Body.Bytes(), &checkResp)
	assert.True(t, checkResp.Favorites[10])

	// Step 3: 取消收藏
	removeReq, _ := http.NewRequest("DELETE", "/api/c/favorites/10", nil)
	removeW := httptest.NewRecorder()
	router.ServeHTTP(removeW, removeReq)
	assert.Equal(t, http.StatusOK, removeW.Code)

	mockFavRepo.AssertExpectations(t)
	mockBookRepo.AssertExpectations(t)
	mockCache.AssertExpectations(t)
}

// TestIntegration_FeedbackFlow 测试反馈流程
// 流程：提交反馈 -> 查询反馈 -> 查询统计
func TestIntegration_FeedbackFlow(t *testing.T) {
	mockSvc := new(MockFeedbackService)

	// 1. 创建反馈
	mockSvc.On("Create", mock.Anything, uint(1), uint(10), true, "有趣,推荐", "很棒的绘本！").Return(&db.Feedback{
		ID:      1,
		UserID:  1,
		BookID:  10,
		IsLiked: true,
		Tags:    "有趣,推荐",
		Comment: "很棒的绘本！",
	}, nil)

	// 2. 查询反馈
	mockSvc.On("FindByUserAndBook", mock.Anything, uint(1), uint(10)).Return(&db.Feedback{
		ID:      1,
		UserID:  1,
		BookID:  10,
		IsLiked: true,
		Tags:    "有趣,推荐",
		Comment: "很棒的绘本！",
	}, nil)

	// 3. 查询统计
	mockSvc.On("GetBookStats", mock.Anything, uint(10)).Return(&services.FeedbackStats{
		TotalCount: 100,
		LikeCount:  80,
		LikeRate:   0.8,
	}, nil)

	handler := NewFeedbackHandler(mockSvc)

	router := setupIntegrationTestRouter()
	router.POST("/api/c/feedback", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.Create(c)
	})
	router.GET("/api/c/feedback/book/:id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.GetBookFeedback(c)
	})
	router.GET("/api/c/feedback/book/:id/stats", handler.GetBookStats)

	// Step 1: 提交反馈
	createReq, _ := http.NewRequest("POST", "/api/c/feedback", bytes.NewBufferString(`{
		"book_id": 10,
		"is_liked": true,
		"tags": "有趣,推荐",
		"comment": "很棒的绘本！"
	}`))
	createReq.Header.Set("Content-Type", "application/json")
	createW := httptest.NewRecorder()
	router.ServeHTTP(createW, createReq)
	assert.Equal(t, http.StatusCreated, createW.Code)

	// Step 2: 查询反馈
	getReq, _ := http.NewRequest("GET", "/api/c/feedback/book/10", nil)
	getW := httptest.NewRecorder()
	router.ServeHTTP(getW, getReq)
	assert.Equal(t, http.StatusOK, getW.Code)

	var getResp map[string]interface{}
	json.Unmarshal(getW.Body.Bytes(), &getResp)
	feedback := getResp["feedback"].(map[string]interface{})
	assert.Equal(t, true, feedback["is_liked"])

	// Step 3: 查询统计
	statsReq, _ := http.NewRequest("GET", "/api/c/feedback/book/10/stats", nil)
	statsW := httptest.NewRecorder()
	router.ServeHTTP(statsW, statsReq)
	assert.Equal(t, http.StatusOK, statsW.Code)

	var statsResp services.FeedbackStats
	json.Unmarshal(statsW.Body.Bytes(), &statsResp)
	assert.Equal(t, int64(100), statsResp.TotalCount)
	assert.Equal(t, 0.8, statsResp.LikeRate)

	mockSvc.AssertExpectations(t)
}

// TestIntegration_ReadingFlow 测试阅读流程
// 流程：保存进度 -> 查询进度 -> 查询历史
func TestIntegration_ReadingFlow(t *testing.T) {
	mockSvc := new(MockReadingService)
	now := time.Now()

	// 1. 保存进度
	mockSvc.On("SaveProgress", mock.Anything, uint(1), uint(10), 5, 20, int64(120)).Return(&db.ReadingRecord{
		ID:            1,
		UserID:        1,
		BookID:        10,
		LastPage:      5,
		TotalPages:    20,
		ReadCount:     1,
		TotalDuration: 120,
		LastReadAt:    now,
	}, nil)

	// 2. 查询进度
	mockSvc.On("GetProgress", mock.Anything, uint(1), uint(10)).Return(&db.ReadingRecord{
		ID:            1,
		UserID:        1,
		BookID:        10,
		LastPage:      5,
		TotalPages:    20,
		ReadCount:     1,
		TotalDuration: 120,
		LastReadAt:    now,
	}, nil)

	// 3. 查询历史
	mockSvc.On("GetHistory", mock.Anything, uint(1), 20, 0).Return([]db.ReadingRecord{
		{ID: 1, UserID: 1, BookID: 10, LastPage: 5, TotalPages: 20, LastReadAt: now},
	}, int64(1), nil)

	handler := NewReadingHandler(mockSvc)

	router := setupIntegrationTestRouter()
	router.POST("/api/c/reading/progress", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.UpdateProgress(c)
	})
	router.GET("/api/c/reading/progress/:book_id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.GetProgress(c)
	})
	router.GET("/api/c/reading/history", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.GetHistory(c)
	})

	// Step 1: 保存进度
	saveReq, _ := http.NewRequest("POST", "/api/c/reading/progress", bytes.NewBufferString(`{
		"book_id": 10,
		"last_page": 5,
		"total_pages": 20,
		"duration": 120
	}`))
	saveReq.Header.Set("Content-Type", "application/json")
	saveW := httptest.NewRecorder()
	router.ServeHTTP(saveW, saveReq)
	assert.Equal(t, http.StatusOK, saveW.Code)

	// Step 2: 查询进度
	getReq, _ := http.NewRequest("GET", "/api/c/reading/progress/10", nil)
	getW := httptest.NewRecorder()
	router.ServeHTTP(getW, getReq)
	assert.Equal(t, http.StatusOK, getW.Code)

	var getResp map[string]interface{}
	json.Unmarshal(getW.Body.Bytes(), &getResp)
	progress := getResp["progress"].(map[string]interface{})
	assert.Equal(t, float64(5), progress["last_page"])

	// Step 3: 查询历史
	historyReq, _ := http.NewRequest("GET", "/api/c/reading/history", nil)
	historyW := httptest.NewRecorder()
	router.ServeHTTP(historyW, historyReq)
	assert.Equal(t, http.StatusOK, historyW.Code)

	var historyResp map[string]interface{}
	json.Unmarshal(historyW.Body.Bytes(), &historyResp)
	assert.Equal(t, float64(1), historyResp["total"])

	mockSvc.AssertExpectations(t)
}
