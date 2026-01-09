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
)

// MockFavoriteRepository Mock 收藏仓库
type MockFavoriteRepository struct {
	mock.Mock
}

func (m *MockFavoriteRepository) FindByUserID(userID uint) ([]db.Favorite, error) {
	args := m.Called(userID)
	return args.Get(0).([]db.Favorite), args.Error(1)
}

func (m *MockFavoriteRepository) FindByUserAndBookIDs(userID uint, bookIDs []uint) ([]db.Favorite, error) {
	args := m.Called(userID, bookIDs)
	return args.Get(0).([]db.Favorite), args.Error(1)
}

func (m *MockFavoriteRepository) Create(favorite *db.Favorite) error {
	args := m.Called(favorite)
	return args.Error(0)
}

func (m *MockFavoriteRepository) Delete(userID, bookID uint) error {
	args := m.Called(userID, bookID)
	return args.Error(0)
}

func setupFavoriteTestRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	return gin.New()
}

func TestFavoriteHandler_Check_Success(t *testing.T) {
	mockRepo := new(MockFavoriteRepository)

	// 模拟用户已收藏 bookID 1 和 3
	mockRepo.On("FindByUserAndBookIDs", uint(1), []uint{1, 2, 3}).Return([]db.Favorite{
		{ID: 1, UserID: 1, BookID: 1},
		{ID: 3, UserID: 1, BookID: 3},
	}, nil)

	handler := NewFavoriteHandler(mockRepo)

	router := setupFavoriteTestRouter()
	router.POST("/api/c/favorites/check", func(c *gin.Context) {
		c.Set("user_id", float64(1)) // 模拟已登录用户
		handler.CheckFavorites(c)
	})

	body := `{"book_ids": [1, 2, 3]}`
	req, _ := http.NewRequest("POST", "/api/c/favorites/check", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp CheckFavoritesResponse
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.True(t, resp.Favorites[1])  // bookID 1 已收藏
	assert.False(t, resp.Favorites[2]) // bookID 2 未收藏
	assert.True(t, resp.Favorites[3])  // bookID 3 已收藏

	mockRepo.AssertExpectations(t)
}

func TestFavoriteHandler_Check_EmptyBookIDs_Returns400(t *testing.T) {
	mockRepo := new(MockFavoriteRepository)

	handler := NewFavoriteHandler(mockRepo)

	router := setupFavoriteTestRouter()
	router.POST("/api/c/favorites/check", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.CheckFavorites(c)
	})

	body := `{"book_ids": []}`
	req, _ := http.NewRequest("POST", "/api/c/favorites/check", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestFavoriteHandler_Check_TooManyIDs_Returns400(t *testing.T) {
	mockRepo := new(MockFavoriteRepository)

	handler := NewFavoriteHandler(mockRepo)

	router := setupFavoriteTestRouter()
	router.POST("/api/c/favorites/check", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.CheckFavorites(c)
	})

	// 生成超过 50 个 ID
	bookIDs := make([]uint, 51)
	for i := range bookIDs {
		bookIDs[i] = uint(i + 1)
	}
	bodyData, _ := json.Marshal(map[string][]uint{"book_ids": bookIDs})

	req, _ := http.NewRequest("POST", "/api/c/favorites/check", bytes.NewBuffer(bodyData))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
	assert.Contains(t, w.Body.String(), "50")
}

func TestFavoriteHandler_Check_Unauthorized_Returns401(t *testing.T) {
	mockRepo := new(MockFavoriteRepository)

	handler := NewFavoriteHandler(mockRepo)

	router := setupFavoriteTestRouter()
	// 不设置 user_id，模拟未登录
	router.POST("/api/c/favorites/check", handler.CheckFavorites)

	body := `{"book_ids": [1, 2, 3]}`
	req, _ := http.NewRequest("POST", "/api/c/favorites/check", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestFavoriteHandler_Check_NoFavorites_ReturnsAllFalse(t *testing.T) {
	mockRepo := new(MockFavoriteRepository)

	// 模拟用户没有收藏任何绘本
	mockRepo.On("FindByUserAndBookIDs", uint(1), []uint{1, 2, 3}).Return([]db.Favorite{}, nil)

	handler := NewFavoriteHandler(mockRepo)

	router := setupFavoriteTestRouter()
	router.POST("/api/c/favorites/check", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.CheckFavorites(c)
	})

	body := `{"book_ids": [1, 2, 3]}`
	req, _ := http.NewRequest("POST", "/api/c/favorites/check", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp CheckFavoritesResponse
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.False(t, resp.Favorites[1])
	assert.False(t, resp.Favorites[2])
	assert.False(t, resp.Favorites[3])

	mockRepo.AssertExpectations(t)
}

func TestFavoriteHandler_Check_InvalidJSON_Returns400(t *testing.T) {
	mockRepo := new(MockFavoriteRepository)

	handler := NewFavoriteHandler(mockRepo)

	router := setupFavoriteTestRouter()
	router.POST("/api/c/favorites/check", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.CheckFavorites(c)
	})

	body := `{"book_ids": "not an array"}`
	req, _ := http.NewRequest("POST", "/api/c/favorites/check", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

// MockFavoriteCacheService Mock 收藏缓存服务
type MockFavoriteCacheService struct {
	mock.Mock
}

func (m *MockFavoriteCacheService) Get(ctx context.Context, key string, dest interface{}) error {
	args := m.Called(ctx, key, dest)
	return args.Error(0)
}

func (m *MockFavoriteCacheService) Set(ctx context.Context, key string, value interface{}, ttl time.Duration) error {
	args := m.Called(ctx, key, value, ttl)
	return args.Error(0)
}

func (m *MockFavoriteCacheService) Delete(ctx context.Context, keys ...string) error {
	args := m.Called(ctx, keys)
	return args.Error(0)
}

// MockBookRepository Mock 绘本仓库
type MockBookRepository struct {
	mock.Mock
}

func (m *MockBookRepository) FindPublishedByID(bookID uint) (*db.Book, error) {
	args := m.Called(bookID)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.Book), args.Error(1)
}

func TestFavoriteHandler_Add_InvalidatesCache(t *testing.T) {
	mockRepo := new(MockFavoriteRepository)
	mockCache := new(MockFavoriteCacheService)
	mockBookRepo := new(MockBookRepository)

	// 模拟绘本存在
	mockBookRepo.On("FindPublishedByID", uint(1)).Return(&db.Book{ID: 1, Status: "published"}, nil)

	// 模拟查询现有收藏（不存在）
	mockRepo.On("FindByUserAndBookIDs", uint(1), []uint{1}).Return([]db.Favorite{}, nil)

	// 模拟创建收藏成功
	mockRepo.On("Create", mock.AnythingOfType("*db.Favorite")).Return(nil)

	// 期望缓存被删除
	mockCache.On("Delete", mock.Anything, mock.Anything).Return(nil)

	handler := NewFavoriteHandlerWithCache(mockRepo, mockBookRepo, mockCache)

	router := setupFavoriteTestRouter()
	router.POST("/api/c/favorites", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.AddFavorite(c)
	})

	body := `{"book_id": 1}`
	req, _ := http.NewRequest("POST", "/api/c/favorites", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusCreated, w.Code)

	// 验证缓存被删除
	mockCache.AssertCalled(t, "Delete", mock.Anything, mock.Anything)
	mockRepo.AssertExpectations(t)
	mockBookRepo.AssertExpectations(t)
}

func TestFavoriteHandler_Remove_InvalidatesCache(t *testing.T) {
	mockRepo := new(MockFavoriteRepository)
	mockCache := new(MockFavoriteCacheService)
	mockBookRepo := new(MockBookRepository)

	// 模拟删除成功
	mockRepo.On("Delete", uint(1), uint(1)).Return(nil)

	// 期望缓存被删除
	mockCache.On("Delete", mock.Anything, mock.Anything).Return(nil)

	handler := NewFavoriteHandlerWithCache(mockRepo, mockBookRepo, mockCache)

	router := setupFavoriteTestRouter()
	router.DELETE("/api/c/favorites/:book_id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.RemoveFavorite(c)
	})

	req, _ := http.NewRequest("DELETE", "/api/c/favorites/1", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	// 验证缓存被删除
	mockCache.AssertCalled(t, "Delete", mock.Anything, mock.Anything)
	mockRepo.AssertExpectations(t)
}

func TestFavoriteHandler_Add_BookNotFound_Returns404(t *testing.T) {
	mockRepo := new(MockFavoriteRepository)
	mockCache := new(MockFavoriteCacheService)
	mockBookRepo := new(MockBookRepository)

	// 模拟绘本不存在
	mockBookRepo.On("FindPublishedByID", uint(999)).Return(nil, ErrBookNotFound)

	handler := NewFavoriteHandlerWithCache(mockRepo, mockBookRepo, mockCache)

	router := setupFavoriteTestRouter()
	router.POST("/api/c/favorites", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.AddFavorite(c)
	})

	body := `{"book_id": 999}`
	req, _ := http.NewRequest("POST", "/api/c/favorites", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusNotFound, w.Code)
	mockBookRepo.AssertExpectations(t)
}

func TestFavoriteHandler_Add_AlreadyFavorited_Returns409(t *testing.T) {
	mockRepo := new(MockFavoriteRepository)
	mockCache := new(MockFavoriteCacheService)
	mockBookRepo := new(MockBookRepository)

	// 模拟绘本存在
	mockBookRepo.On("FindPublishedByID", uint(1)).Return(&db.Book{ID: 1, Status: "published"}, nil)

	// 模拟已经收藏
	mockRepo.On("FindByUserAndBookIDs", uint(1), []uint{1}).Return([]db.Favorite{
		{ID: 1, UserID: 1, BookID: 1},
	}, nil)

	handler := NewFavoriteHandlerWithCache(mockRepo, mockBookRepo, mockCache)

	router := setupFavoriteTestRouter()
	router.POST("/api/c/favorites", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.AddFavorite(c)
	})

	body := `{"book_id": 1}`
	req, _ := http.NewRequest("POST", "/api/c/favorites", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusConflict, w.Code)
	mockRepo.AssertExpectations(t)
	mockBookRepo.AssertExpectations(t)
}
