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
	"github.com/golang-jwt/jwt/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/interfaces"
	"github.com/yuni-ai/magic-book/internal/services"
)

// MockWechatService Mock 微信服务
type MockWechatService struct {
	mock.Mock
}

func (m *MockWechatService) Code2Session(code string) (*services.Code2SessionResult, error) {
	args := m.Called(code)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*services.Code2SessionResult), args.Error(1)
}

// MockCacheService Mock 缓存服务
type MockCacheService struct {
	mock.Mock
}

func (m *MockCacheService) Get(ctx context.Context, key string, dest interface{}) error {
	args := m.Called(ctx, key, dest)
	return args.Error(0)
}

func (m *MockCacheService) Set(ctx context.Context, key string, value interface{}, ttl time.Duration) error {
	args := m.Called(ctx, key, value, ttl)
	return args.Error(0)
}

func (m *MockCacheService) Delete(ctx context.Context, keys ...string) error {
	args := m.Called(ctx, keys)
	return args.Error(0)
}

// MockUserRepository Mock 用户仓库
type MockUserRepository struct {
	mock.Mock
}

func (m *MockUserRepository) FindByOpenID(openID string) (*db.CUser, error) {
	args := m.Called(openID)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.CUser), args.Error(1)
}

func (m *MockUserRepository) Create(user *db.CUser) error {
	args := m.Called(user)
	return args.Error(0)
}

func (m *MockUserRepository) Update(user *db.CUser) error {
	args := m.Called(user)
	return args.Error(0)
}

func setupTestRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	return gin.New()
}

func TestCAuthHandler_WechatLogin_NewUser_Success(t *testing.T) {
	mockWechat := new(MockWechatService)
	mockCache := new(MockCacheService)
	mockUserRepo := new(MockUserRepository)

	// 设置期望
	mockWechat.On("Code2Session", "valid_code").Return(&services.Code2SessionResult{
		OpenID:     "test_openid",
		SessionKey: "test_session_key",
		UnionID:    "test_unionid",
	}, nil)

	mockUserRepo.On("FindByOpenID", "test_openid").Return(nil, interfaces.ErrUserNotFound)
	mockUserRepo.On("Create", mock.AnythingOfType("*db.CUser")).Return(nil).Run(func(args mock.Arguments) {
		user := args.Get(0).(*db.CUser)
		user.ID = 1 // 模拟数据库分配 ID
	})

	mockCache.On("Set", mock.Anything, mock.Anything, mock.Anything, mock.Anything).Return(nil)

	handler := NewCAuthHandler(mockWechat, mockUserRepo, mockCache, "test_jwt_secret")

	router := setupTestRouter()
	router.POST("/api/c/auth/wechat-login", handler.WechatLogin)

	body := `{"code": "valid_code"}`
	req, _ := http.NewRequest("POST", "/api/c/auth/wechat-login", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp CAuthResponse
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)
	assert.NotEmpty(t, resp.Token)
	assert.NotNil(t, resp.User)
	assert.Equal(t, "test_openid", resp.User.OpenID)

	mockWechat.AssertExpectations(t)
	mockUserRepo.AssertExpectations(t)
}

func TestCAuthHandler_WechatLogin_ExistingUser_Success(t *testing.T) {
	mockWechat := new(MockWechatService)
	mockCache := new(MockCacheService)
	mockUserRepo := new(MockUserRepository)

	existingUser := &db.CUser{
		ID:       10,
		OpenID:   "existing_openid",
		UnionID:  "existing_unionid",
		Platform: "wechat_mini",
		Nickname: "老用户",
	}

	mockWechat.On("Code2Session", "valid_code").Return(&services.Code2SessionResult{
		OpenID:     "existing_openid",
		SessionKey: "new_session_key",
		UnionID:    "existing_unionid",
	}, nil)

	mockUserRepo.On("FindByOpenID", "existing_openid").Return(existingUser, nil)
	mockCache.On("Set", mock.Anything, mock.Anything, mock.Anything, mock.Anything).Return(nil)

	handler := NewCAuthHandler(mockWechat, mockUserRepo, mockCache, "test_jwt_secret")

	router := setupTestRouter()
	router.POST("/api/c/auth/wechat-login", handler.WechatLogin)

	body := `{"code": "valid_code"}`
	req, _ := http.NewRequest("POST", "/api/c/auth/wechat-login", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp CAuthResponse
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)
	assert.NotEmpty(t, resp.Token)
	assert.Equal(t, uint(10), resp.User.ID)
	assert.Equal(t, "老用户", resp.User.Nickname)

	mockWechat.AssertExpectations(t)
	mockUserRepo.AssertExpectations(t)
}

func TestCAuthHandler_WechatLogin_InvalidCode_Returns400(t *testing.T) {
	mockWechat := new(MockWechatService)
	mockCache := new(MockCacheService)
	mockUserRepo := new(MockUserRepository)

	mockWechat.On("Code2Session", "invalid_code").Return(nil, &services.WechatError{
		ErrCode: 40029,
		ErrMsg:  "invalid code",
	})

	handler := NewCAuthHandler(mockWechat, mockUserRepo, mockCache, "test_jwt_secret")

	router := setupTestRouter()
	router.POST("/api/c/auth/wechat-login", handler.WechatLogin)

	body := `{"code": "invalid_code"}`
	req, _ := http.NewRequest("POST", "/api/c/auth/wechat-login", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
	assert.Contains(t, w.Body.String(), "invalid code")

	mockWechat.AssertExpectations(t)
}

func TestCAuthHandler_WechatLogin_MissingCode_Returns400(t *testing.T) {
	mockWechat := new(MockWechatService)
	mockCache := new(MockCacheService)
	mockUserRepo := new(MockUserRepository)

	handler := NewCAuthHandler(mockWechat, mockUserRepo, mockCache, "test_jwt_secret")

	router := setupTestRouter()
	router.POST("/api/c/auth/wechat-login", handler.WechatLogin)

	body := `{}`
	req, _ := http.NewRequest("POST", "/api/c/auth/wechat-login", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
	assert.Contains(t, w.Body.String(), "code")
}

func TestCAuthHandler_WechatLogin_EmptyCode_Returns400(t *testing.T) {
	mockWechat := new(MockWechatService)
	mockCache := new(MockCacheService)
	mockUserRepo := new(MockUserRepository)

	handler := NewCAuthHandler(mockWechat, mockUserRepo, mockCache, "test_jwt_secret")

	router := setupTestRouter()
	router.POST("/api/c/auth/wechat-login", handler.WechatLogin)

	body := `{"code": ""}`
	req, _ := http.NewRequest("POST", "/api/c/auth/wechat-login", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestCAuthHandler_WechatLogin_ServiceUnavailable_Returns503(t *testing.T) {
	mockWechat := new(MockWechatService)
	mockCache := new(MockCacheService)
	mockUserRepo := new(MockUserRepository)

	mockWechat.On("Code2Session", "valid_code").Return(nil, &services.WechatError{
		ErrCode: -1,
		ErrMsg:  "system error",
	})

	handler := NewCAuthHandler(mockWechat, mockUserRepo, mockCache, "test_jwt_secret")

	router := setupTestRouter()
	router.POST("/api/c/auth/wechat-login", handler.WechatLogin)

	body := `{"code": "valid_code"}`
	req, _ := http.NewRequest("POST", "/api/c/auth/wechat-login", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusServiceUnavailable, w.Code)

	mockWechat.AssertExpectations(t)
}

// generateTestToken 生成测试用 JWT Token
func generateTestToken(t *testing.T, userID uint, openID string, expiresIn time.Duration, secret string) string {
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"user_id":  userID,
		"open_id":  openID,
		"platform": "wechat_mini",
		"type":     "c_user",
		"exp":      time.Now().Add(expiresIn).Unix(),
		"iat":      time.Now().Unix(),
	})
	tokenString, err := token.SignedString([]byte(secret))
	require.NoError(t, err)
	return tokenString
}

func TestCAuthHandler_RefreshToken_ValidToken_Success(t *testing.T) {
	mockWechat := new(MockWechatService)
	mockCache := new(MockCacheService)
	mockUserRepo := new(MockUserRepository)

	handler := NewCAuthHandler(mockWechat, mockUserRepo, mockCache, "test_jwt_secret")

	router := setupTestRouter()
	router.POST("/api/c/auth/refresh", handler.RefreshToken)

	// 生成一个还有 1 天过期的 token（在刷新窗口内）
	oldToken := generateTestToken(t, 1, "test_openid", 24*time.Hour, "test_jwt_secret")

	req, _ := http.NewRequest("POST", "/api/c/auth/refresh", nil)
	req.Header.Set("Authorization", "Bearer "+oldToken)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)
	assert.NotEmpty(t, resp["token"])
}

func TestCAuthHandler_RefreshToken_TooEarly_Returns400(t *testing.T) {
	mockWechat := new(MockWechatService)
	mockCache := new(MockCacheService)
	mockUserRepo := new(MockUserRepository)

	handler := NewCAuthHandler(mockWechat, mockUserRepo, mockCache, "test_jwt_secret")

	router := setupTestRouter()
	router.POST("/api/c/auth/refresh", handler.RefreshToken)

	// 生成一个还有 6 天过期的 token（不在刷新窗口内，需要剩余 <= 2 天才能刷新）
	oldToken := generateTestToken(t, 1, "test_openid", 6*24*time.Hour, "test_jwt_secret")

	req, _ := http.NewRequest("POST", "/api/c/auth/refresh", nil)
	req.Header.Set("Authorization", "Bearer "+oldToken)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
	assert.Contains(t, w.Body.String(), "too early")
}

func TestCAuthHandler_RefreshToken_Expired_Returns401(t *testing.T) {
	mockWechat := new(MockWechatService)
	mockCache := new(MockCacheService)
	mockUserRepo := new(MockUserRepository)

	handler := NewCAuthHandler(mockWechat, mockUserRepo, mockCache, "test_jwt_secret")

	router := setupTestRouter()
	router.POST("/api/c/auth/refresh", handler.RefreshToken)

	// 生成一个已经过期的 token
	oldToken := generateTestToken(t, 1, "test_openid", -1*time.Hour, "test_jwt_secret")

	req, _ := http.NewRequest("POST", "/api/c/auth/refresh", nil)
	req.Header.Set("Authorization", "Bearer "+oldToken)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestCAuthHandler_RefreshToken_MissingToken_Returns401(t *testing.T) {
	mockWechat := new(MockWechatService)
	mockCache := new(MockCacheService)
	mockUserRepo := new(MockUserRepository)

	handler := NewCAuthHandler(mockWechat, mockUserRepo, mockCache, "test_jwt_secret")

	router := setupTestRouter()
	router.POST("/api/c/auth/refresh", handler.RefreshToken)

	req, _ := http.NewRequest("POST", "/api/c/auth/refresh", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestCAuthHandler_RefreshToken_InvalidToken_Returns401(t *testing.T) {
	mockWechat := new(MockWechatService)
	mockCache := new(MockCacheService)
	mockUserRepo := new(MockUserRepository)

	handler := NewCAuthHandler(mockWechat, mockUserRepo, mockCache, "test_jwt_secret")

	router := setupTestRouter()
	router.POST("/api/c/auth/refresh", handler.RefreshToken)

	req, _ := http.NewRequest("POST", "/api/c/auth/refresh", nil)
	req.Header.Set("Authorization", "Bearer invalid_token")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}
