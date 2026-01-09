package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/services"
)

// MockFeedbackService Mock 反馈服务
type MockFeedbackService struct {
	mock.Mock
}

func (m *MockFeedbackService) Create(ctx context.Context, userID, bookID uint, isLiked bool, tags, comment string) (*db.Feedback, error) {
	args := m.Called(ctx, userID, bookID, isLiked, tags, comment)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.Feedback), args.Error(1)
}

func (m *MockFeedbackService) FindByUserAndBook(ctx context.Context, userID, bookID uint) (*db.Feedback, error) {
	args := m.Called(ctx, userID, bookID)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.Feedback), args.Error(1)
}

func (m *MockFeedbackService) HasFeedback(ctx context.Context, userID, bookID uint) (bool, error) {
	args := m.Called(ctx, userID, bookID)
	return args.Bool(0), args.Error(1)
}

func (m *MockFeedbackService) Update(ctx context.Context, userID, bookID uint, isLiked bool, tags, comment string) (*db.Feedback, error) {
	args := m.Called(ctx, userID, bookID, isLiked, tags, comment)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.Feedback), args.Error(1)
}

func (m *MockFeedbackService) Delete(ctx context.Context, id uint) error {
	args := m.Called(ctx, id)
	return args.Error(0)
}

func (m *MockFeedbackService) GetBookStats(ctx context.Context, bookID uint) (*services.FeedbackStats, error) {
	args := m.Called(ctx, bookID)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*services.FeedbackStats), args.Error(1)
}

func setupFeedbackTestRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	return gin.New()
}

func TestFeedbackHandler_Create_Success(t *testing.T) {
	mockSvc := new(MockFeedbackService)

	// 模拟创建成功
	mockSvc.On("Create", mock.Anything, uint(1), uint(10), true, "有趣,推荐", "很棒的绘本！").Return(&db.Feedback{
		ID:      1,
		UserID:  1,
		BookID:  10,
		IsLiked: true,
		Tags:    "有趣,推荐",
		Comment: "很棒的绘本！",
	}, nil)

	handler := NewFeedbackHandler(mockSvc)

	router := setupFeedbackTestRouter()
	router.POST("/api/c/feedback", func(c *gin.Context) {
		c.Set("user_id", float64(1)) // 模拟已登录用户
		handler.Create(c)
	})

	body := `{"book_id": 10, "is_liked": true, "tags": "有趣,推荐", "comment": "很棒的绘本！"}`
	req, _ := http.NewRequest("POST", "/api/c/feedback", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusCreated, w.Code)

	var resp db.Feedback
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.Equal(t, uint(1), resp.ID)
	assert.Equal(t, uint(1), resp.UserID)
	assert.Equal(t, uint(10), resp.BookID)
	assert.True(t, resp.IsLiked)
	assert.Equal(t, "有趣,推荐", resp.Tags)

	mockSvc.AssertExpectations(t)
}

func TestFeedbackHandler_Create_AlreadyExists_Returns409(t *testing.T) {
	mockSvc := new(MockFeedbackService)

	// 模拟已存在反馈
	mockSvc.On("Create", mock.Anything, uint(1), uint(10), true, "有趣", "").Return(nil, services.ErrFeedbackExists)

	handler := NewFeedbackHandler(mockSvc)

	router := setupFeedbackTestRouter()
	router.POST("/api/c/feedback", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.Create(c)
	})

	body := `{"book_id": 10, "is_liked": true, "tags": "有趣"}`
	req, _ := http.NewRequest("POST", "/api/c/feedback", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusConflict, w.Code)
	assert.Contains(t, w.Body.String(), "已提交过反馈")

	mockSvc.AssertExpectations(t)
}

func TestFeedbackHandler_Create_Unauthorized_Returns401(t *testing.T) {
	mockSvc := new(MockFeedbackService)

	handler := NewFeedbackHandler(mockSvc)

	router := setupFeedbackTestRouter()
	// 不设置 user_id，模拟未登录
	router.POST("/api/c/feedback", handler.Create)

	body := `{"book_id": 10, "is_liked": true}`
	req, _ := http.NewRequest("POST", "/api/c/feedback", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestFeedbackHandler_Create_InvalidJSON_Returns400(t *testing.T) {
	mockSvc := new(MockFeedbackService)

	handler := NewFeedbackHandler(mockSvc)

	router := setupFeedbackTestRouter()
	router.POST("/api/c/feedback", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.Create(c)
	})

	body := `{"book_id": "not a number"}`
	req, _ := http.NewRequest("POST", "/api/c/feedback", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestFeedbackHandler_Create_MissingBookID_Returns400(t *testing.T) {
	mockSvc := new(MockFeedbackService)

	handler := NewFeedbackHandler(mockSvc)

	router := setupFeedbackTestRouter()
	router.POST("/api/c/feedback", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.Create(c)
	})

	body := `{"is_liked": true}`
	req, _ := http.NewRequest("POST", "/api/c/feedback", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestFeedbackHandler_GetBookFeedback_Exists(t *testing.T) {
	mockSvc := new(MockFeedbackService)

	// 模拟查询到反馈
	mockSvc.On("FindByUserAndBook", mock.Anything, uint(1), uint(10)).Return(&db.Feedback{
		ID:      1,
		UserID:  1,
		BookID:  10,
		IsLiked: true,
		Tags:    "有趣",
		Comment: "很棒",
	}, nil)

	handler := NewFeedbackHandler(mockSvc)

	router := setupFeedbackTestRouter()
	router.GET("/api/c/feedback/book/:id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.GetBookFeedback(c)
	})

	req, _ := http.NewRequest("GET", "/api/c/feedback/book/10", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	feedback := resp["feedback"].(map[string]interface{})
	assert.Equal(t, float64(1), feedback["id"])
	assert.Equal(t, true, feedback["is_liked"])
	assert.Equal(t, "有趣", feedback["tags"])

	mockSvc.AssertExpectations(t)
}

func TestFeedbackHandler_GetBookFeedback_NotExists_ReturnsNull(t *testing.T) {
	mockSvc := new(MockFeedbackService)

	// 模拟未找到反馈
	mockSvc.On("FindByUserAndBook", mock.Anything, uint(1), uint(10)).Return(nil, services.ErrFeedbackNotFound)

	handler := NewFeedbackHandler(mockSvc)

	router := setupFeedbackTestRouter()
	router.GET("/api/c/feedback/book/:id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.GetBookFeedback(c)
	})

	req, _ := http.NewRequest("GET", "/api/c/feedback/book/10", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp map[string]interface{}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.Nil(t, resp["feedback"])

	mockSvc.AssertExpectations(t)
}

func TestFeedbackHandler_GetBookFeedback_Unauthorized_Returns401(t *testing.T) {
	mockSvc := new(MockFeedbackService)

	handler := NewFeedbackHandler(mockSvc)

	router := setupFeedbackTestRouter()
	// 不设置 user_id，模拟未登录
	router.GET("/api/c/feedback/book/:id", handler.GetBookFeedback)

	req, _ := http.NewRequest("GET", "/api/c/feedback/book/10", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

func TestFeedbackHandler_GetBookFeedback_InvalidBookID_Returns400(t *testing.T) {
	mockSvc := new(MockFeedbackService)

	handler := NewFeedbackHandler(mockSvc)

	router := setupFeedbackTestRouter()
	router.GET("/api/c/feedback/book/:id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		handler.GetBookFeedback(c)
	})

	req, _ := http.NewRequest("GET", "/api/c/feedback/book/invalid", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestFeedbackHandler_GetBookStats_Success(t *testing.T) {
	mockSvc := new(MockFeedbackService)

	// 模拟查询统计成功
	mockSvc.On("GetBookStats", mock.Anything, uint(10)).Return(&services.FeedbackStats{
		TotalCount: 100,
		LikeCount:  80,
		LikeRate:   0.8,
	}, nil)

	handler := NewFeedbackHandler(mockSvc)

	router := setupFeedbackTestRouter()
	router.GET("/api/c/feedback/book/:id/stats", handler.GetBookStats)

	req, _ := http.NewRequest("GET", "/api/c/feedback/book/10/stats", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp services.FeedbackStats
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)

	assert.Equal(t, int64(100), resp.TotalCount)
	assert.Equal(t, int64(80), resp.LikeCount)
	assert.Equal(t, 0.8, resp.LikeRate)

	mockSvc.AssertExpectations(t)
}
