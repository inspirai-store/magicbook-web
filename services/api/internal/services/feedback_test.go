package services

import (
	"context"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
	"github.com/yuni-ai/magic-book/internal/db"
)

// MockFeedbackRepository Mock 反馈仓库
type MockFeedbackRepository struct {
	mock.Mock
}

func (m *MockFeedbackRepository) Create(ctx context.Context, feedback *db.Feedback) error {
	args := m.Called(ctx, feedback)
	return args.Error(0)
}

func (m *MockFeedbackRepository) FindByUserAndBook(ctx context.Context, userID, bookID uint) (*db.Feedback, error) {
	args := m.Called(ctx, userID, bookID)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.Feedback), args.Error(1)
}

func (m *MockFeedbackRepository) Update(ctx context.Context, feedback *db.Feedback) error {
	args := m.Called(ctx, feedback)
	return args.Error(0)
}

func (m *MockFeedbackRepository) Delete(ctx context.Context, id uint) error {
	args := m.Called(ctx, id)
	return args.Error(0)
}

func (m *MockFeedbackRepository) CountByBook(ctx context.Context, bookID uint) (int64, error) {
	args := m.Called(ctx, bookID)
	return args.Get(0).(int64), args.Error(1)
}

func (m *MockFeedbackRepository) GetBookStats(ctx context.Context, bookID uint) (*FeedbackStats, error) {
	args := m.Called(ctx, bookID)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*FeedbackStats), args.Error(1)
}

func TestFeedbackService_Create_Success(t *testing.T) {
	mockRepo := new(MockFeedbackRepository)
	ctx := context.Background()

	// 模拟查询不存在
	mockRepo.On("FindByUserAndBook", ctx, uint(1), uint(10)).Return(nil, ErrFeedbackNotFound)

	// 模拟创建成功
	mockRepo.On("Create", ctx, mock.AnythingOfType("*db.Feedback")).Return(nil)

	svc := NewFeedbackService(mockRepo)

	feedback, err := svc.Create(ctx, 1, 10, true, "有趣,推荐", "很棒的绘本！")
	require.NoError(t, err)
	assert.NotNil(t, feedback)
	assert.Equal(t, uint(1), feedback.UserID)
	assert.Equal(t, uint(10), feedback.BookID)
	assert.True(t, feedback.IsLiked)
	assert.Equal(t, "有趣,推荐", feedback.Tags)
	assert.Equal(t, "很棒的绘本！", feedback.Comment)

	mockRepo.AssertExpectations(t)
}

func TestFeedbackService_Create_Duplicate_ReturnsError(t *testing.T) {
	mockRepo := new(MockFeedbackRepository)
	ctx := context.Background()

	// 模拟查询已存在
	existingFeedback := &db.Feedback{
		ID:      1,
		UserID:  1,
		BookID:  10,
		IsLiked: true,
	}
	mockRepo.On("FindByUserAndBook", ctx, uint(1), uint(10)).Return(existingFeedback, nil)

	svc := NewFeedbackService(mockRepo)

	feedback, err := svc.Create(ctx, 1, 10, true, "有趣", "")
	assert.Error(t, err)
	assert.Nil(t, feedback)
	assert.Equal(t, ErrFeedbackExists, err)

	mockRepo.AssertExpectations(t)
}

func TestFeedbackService_FindByUserAndBook_Exists(t *testing.T) {
	mockRepo := new(MockFeedbackRepository)
	ctx := context.Background()

	expectedFeedback := &db.Feedback{
		ID:      1,
		UserID:  1,
		BookID:  10,
		IsLiked: true,
		Tags:    "有趣",
		Comment: "很棒",
	}
	mockRepo.On("FindByUserAndBook", ctx, uint(1), uint(10)).Return(expectedFeedback, nil)

	svc := NewFeedbackService(mockRepo)

	feedback, err := svc.FindByUserAndBook(ctx, 1, 10)
	require.NoError(t, err)
	assert.NotNil(t, feedback)
	assert.Equal(t, uint(1), feedback.ID)
	assert.Equal(t, uint(1), feedback.UserID)
	assert.Equal(t, uint(10), feedback.BookID)

	mockRepo.AssertExpectations(t)
}

func TestFeedbackService_FindByUserAndBook_NotExists(t *testing.T) {
	mockRepo := new(MockFeedbackRepository)
	ctx := context.Background()

	mockRepo.On("FindByUserAndBook", ctx, uint(1), uint(10)).Return(nil, ErrFeedbackNotFound)

	svc := NewFeedbackService(mockRepo)

	feedback, err := svc.FindByUserAndBook(ctx, 1, 10)
	assert.Error(t, err)
	assert.Nil(t, feedback)
	assert.Equal(t, ErrFeedbackNotFound, err)

	mockRepo.AssertExpectations(t)
}

func TestFeedbackService_HasFeedback_True(t *testing.T) {
	mockRepo := new(MockFeedbackRepository)
	ctx := context.Background()

	existingFeedback := &db.Feedback{ID: 1, UserID: 1, BookID: 10}
	mockRepo.On("FindByUserAndBook", ctx, uint(1), uint(10)).Return(existingFeedback, nil)

	svc := NewFeedbackService(mockRepo)

	hasFeedback, err := svc.HasFeedback(ctx, 1, 10)
	require.NoError(t, err)
	assert.True(t, hasFeedback)

	mockRepo.AssertExpectations(t)
}

func TestFeedbackService_HasFeedback_False(t *testing.T) {
	mockRepo := new(MockFeedbackRepository)
	ctx := context.Background()

	mockRepo.On("FindByUserAndBook", ctx, uint(1), uint(10)).Return(nil, ErrFeedbackNotFound)

	svc := NewFeedbackService(mockRepo)

	hasFeedback, err := svc.HasFeedback(ctx, 1, 10)
	require.NoError(t, err)
	assert.False(t, hasFeedback)

	mockRepo.AssertExpectations(t)
}

func TestFeedbackService_Update_Success(t *testing.T) {
	mockRepo := new(MockFeedbackRepository)
	ctx := context.Background()

	existingFeedback := &db.Feedback{
		ID:      1,
		UserID:  1,
		BookID:  10,
		IsLiked: true,
		Tags:    "有趣",
	}
	mockRepo.On("FindByUserAndBook", ctx, uint(1), uint(10)).Return(existingFeedback, nil)
	mockRepo.On("Update", ctx, mock.AnythingOfType("*db.Feedback")).Return(nil)

	svc := NewFeedbackService(mockRepo)

	feedback, err := svc.Update(ctx, 1, 10, false, "一般", "还行吧")
	require.NoError(t, err)
	assert.NotNil(t, feedback)
	assert.False(t, feedback.IsLiked)
	assert.Equal(t, "一般", feedback.Tags)
	assert.Equal(t, "还行吧", feedback.Comment)

	mockRepo.AssertExpectations(t)
}

func TestFeedbackService_Update_NotExists_ReturnsError(t *testing.T) {
	mockRepo := new(MockFeedbackRepository)
	ctx := context.Background()

	mockRepo.On("FindByUserAndBook", ctx, uint(1), uint(10)).Return(nil, ErrFeedbackNotFound)

	svc := NewFeedbackService(mockRepo)

	feedback, err := svc.Update(ctx, 1, 10, false, "一般", "")
	assert.Error(t, err)
	assert.Nil(t, feedback)
	assert.Equal(t, ErrFeedbackNotFound, err)

	mockRepo.AssertExpectations(t)
}

func TestFeedbackService_GetBookStats_Success(t *testing.T) {
	mockRepo := new(MockFeedbackRepository)
	ctx := context.Background()

	expectedStats := &FeedbackStats{
		TotalCount: 100,
		LikeCount:  80,
		LikeRate:   0.8,
	}
	mockRepo.On("GetBookStats", ctx, uint(10)).Return(expectedStats, nil)

	svc := NewFeedbackService(mockRepo)

	stats, err := svc.GetBookStats(ctx, 10)
	require.NoError(t, err)
	assert.NotNil(t, stats)
	assert.Equal(t, int64(100), stats.TotalCount)
	assert.Equal(t, int64(80), stats.LikeCount)
	assert.Equal(t, 0.8, stats.LikeRate)

	mockRepo.AssertExpectations(t)
}
