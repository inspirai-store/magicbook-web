package services

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
	"github.com/yuni-ai/magic-book/internal/db"
)

// MockReadingRepository Mock 阅读记录仓库
type MockReadingRepository struct {
	mock.Mock
}

func (m *MockReadingRepository) FindByUserAndBook(ctx context.Context, userID, bookID uint) (*db.ReadingRecord, error) {
	args := m.Called(ctx, userID, bookID)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.ReadingRecord), args.Error(1)
}

func (m *MockReadingRepository) Create(ctx context.Context, record *db.ReadingRecord) error {
	args := m.Called(ctx, record)
	return args.Error(0)
}

func (m *MockReadingRepository) Update(ctx context.Context, record *db.ReadingRecord) error {
	args := m.Called(ctx, record)
	return args.Error(0)
}

func (m *MockReadingRepository) FindByUserID(ctx context.Context, userID uint, limit, offset int) ([]db.ReadingRecord, error) {
	args := m.Called(ctx, userID, limit, offset)
	return args.Get(0).([]db.ReadingRecord), args.Error(1)
}

func (m *MockReadingRepository) CountByUserID(ctx context.Context, userID uint) (int64, error) {
	args := m.Called(ctx, userID)
	return args.Get(0).(int64), args.Error(1)
}

func TestReadingService_SaveProgress_NewRecord(t *testing.T) {
	mockRepo := new(MockReadingRepository)
	ctx := context.Background()

	// 模拟查询不存在
	mockRepo.On("FindByUserAndBook", ctx, uint(1), uint(10)).Return(nil, ErrReadingRecordNotFound)

	// 模拟创建成功
	mockRepo.On("Create", ctx, mock.AnythingOfType("*db.ReadingRecord")).Return(nil)

	svc := NewReadingService(mockRepo)

	record, err := svc.SaveProgress(ctx, 1, 10, 5, 20, 120)
	require.NoError(t, err)
	assert.NotNil(t, record)
	assert.Equal(t, uint(1), record.UserID)
	assert.Equal(t, uint(10), record.BookID)
	assert.Equal(t, 5, record.LastPage)
	assert.Equal(t, 20, record.TotalPages)
	assert.Equal(t, int64(120), record.TotalDuration)
	assert.Equal(t, 1, record.ReadCount)
	assert.False(t, record.Completed)

	mockRepo.AssertExpectations(t)
}

func TestReadingService_SaveProgress_UpdateExisting(t *testing.T) {
	mockRepo := new(MockReadingRepository)
	ctx := context.Background()

	// 模拟查询存在
	existingRecord := &db.ReadingRecord{
		ID:            1,
		UserID:        1,
		BookID:        10,
		LastPage:      3,
		TotalPages:    20,
		ReadCount:     2,
		TotalDuration: 240,
		Completed:     false,
		LastReadAt:    time.Now().Add(-24 * time.Hour),
	}
	mockRepo.On("FindByUserAndBook", ctx, uint(1), uint(10)).Return(existingRecord, nil)

	// 模拟更新成功
	mockRepo.On("Update", ctx, mock.AnythingOfType("*db.ReadingRecord")).Return(nil)

	svc := NewReadingService(mockRepo)

	record, err := svc.SaveProgress(ctx, 1, 10, 8, 20, 60)
	require.NoError(t, err)
	assert.NotNil(t, record)
	assert.Equal(t, 8, record.LastPage)
	assert.Equal(t, int64(300), record.TotalDuration) // 240 + 60
	assert.Equal(t, 3, record.ReadCount)              // 2 + 1
	assert.False(t, record.Completed)

	mockRepo.AssertExpectations(t)
}

func TestReadingService_SaveProgress_Complete(t *testing.T) {
	mockRepo := new(MockReadingRepository)
	ctx := context.Background()

	// 模拟查询不存在
	mockRepo.On("FindByUserAndBook", ctx, uint(1), uint(10)).Return(nil, ErrReadingRecordNotFound)

	// 模拟创建成功
	mockRepo.On("Create", ctx, mock.AnythingOfType("*db.ReadingRecord")).Return(nil)

	svc := NewReadingService(mockRepo)

	// 阅读到最后一页
	record, err := svc.SaveProgress(ctx, 1, 10, 20, 20, 300)
	require.NoError(t, err)
	assert.NotNil(t, record)
	assert.True(t, record.Completed) // 应该标记为已完成

	mockRepo.AssertExpectations(t)
}

func TestReadingService_GetProgress_Exists(t *testing.T) {
	mockRepo := new(MockReadingRepository)
	ctx := context.Background()

	expectedRecord := &db.ReadingRecord{
		ID:            1,
		UserID:        1,
		BookID:        10,
		LastPage:      5,
		TotalPages:    20,
		ReadCount:     3,
		TotalDuration: 360,
		Completed:     false,
	}
	mockRepo.On("FindByUserAndBook", ctx, uint(1), uint(10)).Return(expectedRecord, nil)

	svc := NewReadingService(mockRepo)

	record, err := svc.GetProgress(ctx, 1, 10)
	require.NoError(t, err)
	assert.NotNil(t, record)
	assert.Equal(t, 5, record.LastPage)
	assert.Equal(t, 3, record.ReadCount)

	mockRepo.AssertExpectations(t)
}

func TestReadingService_GetProgress_NotExists(t *testing.T) {
	mockRepo := new(MockReadingRepository)
	ctx := context.Background()

	mockRepo.On("FindByUserAndBook", ctx, uint(1), uint(10)).Return(nil, ErrReadingRecordNotFound)

	svc := NewReadingService(mockRepo)

	record, err := svc.GetProgress(ctx, 1, 10)
	assert.Error(t, err)
	assert.Nil(t, record)
	assert.Equal(t, ErrReadingRecordNotFound, err)

	mockRepo.AssertExpectations(t)
}

func TestReadingService_GetHistory_Success(t *testing.T) {
	mockRepo := new(MockReadingRepository)
	ctx := context.Background()

	// 模拟返回阅读记录列表
	records := []db.ReadingRecord{
		{ID: 1, UserID: 1, BookID: 10, LastPage: 5},
		{ID: 2, UserID: 1, BookID: 20, LastPage: 10},
		{ID: 3, UserID: 1, BookID: 30, LastPage: 15},
	}
	mockRepo.On("FindByUserID", ctx, uint(1), 10, 0).Return(records, nil)
	mockRepo.On("CountByUserID", ctx, uint(1)).Return(int64(3), nil)

	svc := NewReadingService(mockRepo)

	result, total, err := svc.GetHistory(ctx, 1, 10, 0)
	require.NoError(t, err)
	assert.Equal(t, int64(3), total)
	assert.Len(t, result, 3)
	assert.Equal(t, uint(10), result[0].BookID)

	mockRepo.AssertExpectations(t)
}

func TestReadingService_GetHistory_Empty(t *testing.T) {
	mockRepo := new(MockReadingRepository)
	ctx := context.Background()

	mockRepo.On("FindByUserID", ctx, uint(1), 10, 0).Return([]db.ReadingRecord{}, nil)
	mockRepo.On("CountByUserID", ctx, uint(1)).Return(int64(0), nil)

	svc := NewReadingService(mockRepo)

	result, total, err := svc.GetHistory(ctx, 1, 10, 0)
	require.NoError(t, err)
	assert.Equal(t, int64(0), total)
	assert.Empty(t, result)

	mockRepo.AssertExpectations(t)
}

func TestReadingService_GetHistory_WithPagination(t *testing.T) {
	mockRepo := new(MockReadingRepository)
	ctx := context.Background()

	// 模拟第二页数据
	records := []db.ReadingRecord{
		{ID: 11, UserID: 1, BookID: 110, LastPage: 5},
		{ID: 12, UserID: 1, BookID: 120, LastPage: 10},
	}
	mockRepo.On("FindByUserID", ctx, uint(1), 10, 10).Return(records, nil)
	mockRepo.On("CountByUserID", ctx, uint(1)).Return(int64(12), nil)

	svc := NewReadingService(mockRepo)

	result, total, err := svc.GetHistory(ctx, 1, 10, 10)
	require.NoError(t, err)
	assert.Equal(t, int64(12), total)
	assert.Len(t, result, 2)

	mockRepo.AssertExpectations(t)
}
