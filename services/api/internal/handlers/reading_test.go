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
	"github.com/yuni-ai/magic-book/internal/services"
)

// MockReadingService Mock 阅读服务
type MockReadingService struct {
	mock.Mock
}

func (m *MockReadingService) SaveProgress(ctx context.Context, userID, bookID uint, lastPage, totalPages int, duration int64) (*db.ReadingRecord, error) {
	args := m.Called(ctx, userID, bookID, lastPage, totalPages, duration)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.ReadingRecord), args.Error(1)
}

func (m *MockReadingService) GetProgress(ctx context.Context, userID, bookID uint) (*db.ReadingRecord, error) {
	args := m.Called(ctx, userID, bookID)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.ReadingRecord), args.Error(1)
}

func (m *MockReadingService) GetHistory(ctx context.Context, userID uint, limit, offset int) ([]db.ReadingRecord, int64, error) {
	args := m.Called(ctx, userID, limit, offset)
	return args.Get(0).([]db.ReadingRecord), args.Get(1).(int64), args.Error(2)
}

func setupReadingTestRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	return gin.New()
}

func TestReadingHandler_UpdateProgress_Success(t *testing.T) {
	mockSvc := new(MockReadingService)

	now := time.Now()
	mockSvc.On("SaveProgress", mock.Anything, uint(1), uint(10), 5, 20, int64(120)).Return(&db.ReadingRecord{
		ID:            1,
		UserID:        1,
		BookID:        10,
		LastPage:      5,
		TotalPages:    20,
		ReadCount:     1,
		TotalDuration: 120,
		Completed:     false,
		LastReadAt:    now,
	}, nil)

	handler := NewReadingHandler(mockSvc)

	router := setupReadingTestRouter()
	router.POST("/api/c/reading/progress", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.UpdateProgress(c)
	})

	body := `{"book_id": 10, "last_page": 5, "total_pages": 20, "duration": 120}`
	req, _ := http.NewRequest("POST", "/api/c/reading/progress", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp db.ReadingRecord
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.Equal(t, uint(10), resp.BookID)
	assert.Equal(t, 5, resp.LastPage)
	assert.Equal(t, 20, resp.TotalPages)
	assert.Equal(t, int64(120), resp.TotalDuration)

	mockSvc.AssertExpectations(t)
}

func TestReadingHandler_UpdateProgress_Unauthorized_Returns401(t *testing.T) {
	mockSvc := new(MockReadingService)

	handler := NewReadingHandler(mockSvc)

	router := setupReadingTestRouter()
	// 不设置 user_id，模拟未登录
	router.POST("/api/c/reading/progress", handler.UpdateProgress)

	body := `{"book_id": 10, "last_page": 5, "total_pages": 20, "duration": 120}`
	req, _ := http.NewRequest("POST", "/api/c/reading/progress", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestReadingHandler_UpdateProgress_InvalidJSON_Returns400(t *testing.T) {
	mockSvc := new(MockReadingService)

	handler := NewReadingHandler(mockSvc)

	router := setupReadingTestRouter()
	router.POST("/api/c/reading/progress", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.UpdateProgress(c)
	})

	body := `{"book_id": "invalid"}`
	req, _ := http.NewRequest("POST", "/api/c/reading/progress", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestReadingHandler_UpdateProgress_MissingBookID_Returns400(t *testing.T) {
	mockSvc := new(MockReadingService)

	handler := NewReadingHandler(mockSvc)

	router := setupReadingTestRouter()
	router.POST("/api/c/reading/progress", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.UpdateProgress(c)
	})

	body := `{"last_page": 5, "total_pages": 20}`
	req, _ := http.NewRequest("POST", "/api/c/reading/progress", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestReadingHandler_GetProgress_Exists(t *testing.T) {
	mockSvc := new(MockReadingService)

	now := time.Now()
	mockSvc.On("GetProgress", mock.Anything, uint(1), uint(10)).Return(&db.ReadingRecord{
		ID:            1,
		UserID:        1,
		BookID:        10,
		LastPage:      5,
		TotalPages:    20,
		ReadCount:     3,
		TotalDuration: 360,
		Completed:     false,
		LastReadAt:    now,
	}, nil)

	handler := NewReadingHandler(mockSvc)

	router := setupReadingTestRouter()
	router.GET("/api/c/reading/progress/:book_id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.GetProgress(c)
	})

	req, _ := http.NewRequest("GET", "/api/c/reading/progress/10", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	progress := resp["progress"].(map[string]interface{})
	assert.Equal(t, float64(5), progress["last_page"])
	assert.Equal(t, float64(20), progress["total_pages"])

	mockSvc.AssertExpectations(t)
}

func TestReadingHandler_GetProgress_NotExists_ReturnsNull(t *testing.T) {
	mockSvc := new(MockReadingService)

	mockSvc.On("GetProgress", mock.Anything, uint(1), uint(10)).Return(nil, services.ErrReadingRecordNotFound)

	handler := NewReadingHandler(mockSvc)

	router := setupReadingTestRouter()
	router.GET("/api/c/reading/progress/:book_id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.GetProgress(c)
	})

	req, _ := http.NewRequest("GET", "/api/c/reading/progress/10", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.Nil(t, resp["progress"])

	mockSvc.AssertExpectations(t)
}

func TestReadingHandler_GetHistory_Success(t *testing.T) {
	mockSvc := new(MockReadingService)

	now := time.Now()
	records := []db.ReadingRecord{
		{ID: 1, UserID: 1, BookID: 10, LastPage: 5, TotalPages: 20, LastReadAt: now},
		{ID: 2, UserID: 1, BookID: 20, LastPage: 10, TotalPages: 30, LastReadAt: now},
	}
	mockSvc.On("GetHistory", mock.Anything, uint(1), 10, 0).Return(records, int64(2), nil)

	handler := NewReadingHandler(mockSvc)

	router := setupReadingTestRouter()
	router.GET("/api/c/reading/history", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.GetHistory(c)
	})

	req, _ := http.NewRequest("GET", "/api/c/reading/history?page=1&page_size=10", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.Equal(t, float64(2), resp["total"])
	historyItems := resp["history"].([]interface{})
	assert.Len(t, historyItems, 2)

	mockSvc.AssertExpectations(t)
}

func TestReadingHandler_GetHistory_Empty(t *testing.T) {
	mockSvc := new(MockReadingService)

	mockSvc.On("GetHistory", mock.Anything, uint(1), 10, 0).Return([]db.ReadingRecord{}, int64(0), nil)

	handler := NewReadingHandler(mockSvc)

	router := setupReadingTestRouter()
	router.GET("/api/c/reading/history", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.GetHistory(c)
	})

	req, _ := http.NewRequest("GET", "/api/c/reading/history?page=1&page_size=10", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.Equal(t, float64(0), resp["total"])
	historyItems := resp["history"].([]interface{})
	assert.Empty(t, historyItems)

	mockSvc.AssertExpectations(t)
}

func TestReadingHandler_GetHistory_Unauthorized_Returns401(t *testing.T) {
	mockSvc := new(MockReadingService)

	handler := NewReadingHandler(mockSvc)

	router := setupReadingTestRouter()
	// 不设置 user_id，模拟未登录
	router.GET("/api/c/reading/history", handler.GetHistory)

	req, _ := http.NewRequest("GET", "/api/c/reading/history?page=1&page_size=10", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestReadingHandler_GetHistory_DefaultPagination(t *testing.T) {
	mockSvc := new(MockReadingService)

	// 默认应该是 page=1, page_size=20
	mockSvc.On("GetHistory", mock.Anything, uint(1), 20, 0).Return([]db.ReadingRecord{}, int64(0), nil)

	handler := NewReadingHandler(mockSvc)

	router := setupReadingTestRouter()
	router.GET("/api/c/reading/history", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.GetHistory(c)
	})

	// 不传分页参数
	req, _ := http.NewRequest("GET", "/api/c/reading/history", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	mockSvc.AssertExpectations(t)
}
