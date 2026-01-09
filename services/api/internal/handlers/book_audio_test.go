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
	"github.com/yuni-ai/magic-book/internal/db"
)

// MockBookAudioService Mock 绘本音频服务
type MockBookAudioService struct {
	mock.Mock
}

func (m *MockBookAudioService) GetBookByID(ctx context.Context, bookID uint) (*db.Book, error) {
	args := m.Called(ctx, bookID)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.Book), args.Error(1)
}

func (m *MockBookAudioService) GetPageAudioURL(ctx context.Context, bookID uint, page int) (string, error) {
	args := m.Called(ctx, bookID, page)
	return args.String(0), args.Error(1)
}

func (m *MockBookAudioService) GenerateSignedURL(ctx context.Context, objectKey string, expiry time.Duration) (string, error) {
	args := m.Called(ctx, objectKey, expiry)
	return args.String(0), args.Error(1)
}

func setupBookAudioTestRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	return gin.New()
}

func TestBookAudioHandler_GetPageAudio_Success(t *testing.T) {
	mockSvc := new(MockBookAudioService)

	// 模拟绘本存在
	mockSvc.On("GetBookByID", mock.Anything, uint(10)).Return(&db.Book{
		ID:         10,
		Title:      "测试绘本",
		Status:     "published",
		ContentKey: "books/10/content.json",
	}, nil)

	// 模拟获取页面音频 URL
	mockSvc.On("GetPageAudioURL", mock.Anything, uint(10), 1).
		Return("books/10/audio/page1.mp3", nil)

	// 模拟生成签名 URL
	mockSvc.On("GenerateSignedURL", mock.Anything, "books/10/audio/page1.mp3", mock.AnythingOfType("time.Duration")).
		Return("https://cdn.example.com/books/10/audio/page1.mp3?sign=xxx", nil)

	handler := NewBookAudioHandler(mockSvc)

	router := setupBookAudioTestRouter()
	router.GET("/api/c/books/:id/audio/:page", handler.GetPageAudio)

	req, _ := http.NewRequest("GET", "/api/c/books/10/audio/1", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.Contains(t, resp["audio_url"], "cdn.example.com")
	assert.Equal(t, float64(1), resp["page"])

	mockSvc.AssertExpectations(t)
}

func TestBookAudioHandler_GetPageAudio_BookNotFound_Returns404(t *testing.T) {
	mockSvc := new(MockBookAudioService)

	// 模拟绘本不存在
	mockSvc.On("GetBookByID", mock.Anything, uint(999)).Return(nil, ErrBookNotFound)

	handler := NewBookAudioHandler(mockSvc)

	router := setupBookAudioTestRouter()
	router.GET("/api/c/books/:id/audio/:page", handler.GetPageAudio)

	req, _ := http.NewRequest("GET", "/api/c/books/999/audio/1", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusNotFound, w.Code)
	mockSvc.AssertExpectations(t)
}

func TestBookAudioHandler_GetPageAudio_PageNotFound_Returns404(t *testing.T) {
	mockSvc := new(MockBookAudioService)

	// 模拟绘本存在
	mockSvc.On("GetBookByID", mock.Anything, uint(10)).Return(&db.Book{
		ID:         10,
		Title:      "测试绘本",
		Status:     "published",
		ContentKey: "books/10/content.json",
	}, nil)

	// 模拟页码不存在
	mockSvc.On("GetPageAudioURL", mock.Anything, uint(10), 5).
		Return("", ErrPageNotFound)

	handler := NewBookAudioHandler(mockSvc)

	router := setupBookAudioTestRouter()
	router.GET("/api/c/books/:id/audio/:page", handler.GetPageAudio)

	// 请求不存在的页码
	req, _ := http.NewRequest("GET", "/api/c/books/10/audio/5", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusNotFound, w.Code)
	assert.Contains(t, w.Body.String(), "页码不存在")

	mockSvc.AssertExpectations(t)
}

func TestBookAudioHandler_GetPageAudio_InvalidBookID_Returns400(t *testing.T) {
	mockSvc := new(MockBookAudioService)

	handler := NewBookAudioHandler(mockSvc)

	router := setupBookAudioTestRouter()
	router.GET("/api/c/books/:id/audio/:page", handler.GetPageAudio)

	req, _ := http.NewRequest("GET", "/api/c/books/invalid/audio/1", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestBookAudioHandler_GetPageAudio_InvalidPageNumber_Returns400(t *testing.T) {
	mockSvc := new(MockBookAudioService)

	handler := NewBookAudioHandler(mockSvc)

	router := setupBookAudioTestRouter()
	router.GET("/api/c/books/:id/audio/:page", handler.GetPageAudio)

	req, _ := http.NewRequest("GET", "/api/c/books/10/audio/abc", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestBookAudioHandler_GetPageAudio_NoAudio_ReturnsNull(t *testing.T) {
	mockSvc := new(MockBookAudioService)

	// 模拟绘本存在
	mockSvc.On("GetBookByID", mock.Anything, uint(10)).Return(&db.Book{
		ID:         10,
		Title:      "测试绘本",
		Status:     "published",
		ContentKey: "books/10/content.json",
	}, nil)

	// 模拟页面没有音频（返回空字符串）
	mockSvc.On("GetPageAudioURL", mock.Anything, uint(10), 1).
		Return("", nil)

	handler := NewBookAudioHandler(mockSvc)

	router := setupBookAudioTestRouter()
	router.GET("/api/c/books/:id/audio/:page", handler.GetPageAudio)

	req, _ := http.NewRequest("GET", "/api/c/books/10/audio/1", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.Nil(t, resp["audio_url"])

	mockSvc.AssertExpectations(t)
}

func TestBookAudioHandler_GetPageAudio_UnpublishedBook_Returns404(t *testing.T) {
	mockSvc := new(MockBookAudioService)

	// 模拟绘本存在但未发布
	mockSvc.On("GetBookByID", mock.Anything, uint(10)).Return(&db.Book{
		ID:         10,
		Title:      "测试绘本",
		Status:     "draft",
		ContentKey: "books/10/content.json",
	}, nil)

	handler := NewBookAudioHandler(mockSvc)

	router := setupBookAudioTestRouter()
	router.GET("/api/c/books/:id/audio/:page", handler.GetPageAudio)

	req, _ := http.NewRequest("GET", "/api/c/books/10/audio/1", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusNotFound, w.Code)
	mockSvc.AssertExpectations(t)
}
