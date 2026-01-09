package services

import (
	"context"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"
)

// MockStatsRepository Mock 统计仓库
type MockStatsRepository struct {
	mock.Mock
}

func (m *MockStatsRepository) CountFavorites(ctx context.Context, userID uint) (int64, error) {
	args := m.Called(ctx, userID)
	return args.Get(0).(int64), args.Error(1)
}

func (m *MockStatsRepository) CountReadingRecords(ctx context.Context, userID uint) (int64, error) {
	args := m.Called(ctx, userID)
	return args.Get(0).(int64), args.Error(1)
}

func (m *MockStatsRepository) CountCompletedBooks(ctx context.Context, userID uint) (int64, error) {
	args := m.Called(ctx, userID)
	return args.Get(0).(int64), args.Error(1)
}

func (m *MockStatsRepository) SumReadingDuration(ctx context.Context, userID uint) (int64, error) {
	args := m.Called(ctx, userID)
	return args.Get(0).(int64), args.Error(1)
}

func (m *MockStatsRepository) CountFeedbacks(ctx context.Context, userID uint) (int64, error) {
	args := m.Called(ctx, userID)
	return args.Get(0).(int64), args.Error(1)
}

// MockStatsCacheService Mock 统计缓存服务
type MockStatsCacheService struct {
	mock.Mock
}

func (m *MockStatsCacheService) Get(ctx context.Context, key string, dest interface{}) error {
	args := m.Called(ctx, key, dest)
	return args.Error(0)
}

func (m *MockStatsCacheService) Set(ctx context.Context, key string, value interface{}) error {
	args := m.Called(ctx, key, value)
	return args.Error(0)
}

func (m *MockStatsCacheService) Delete(ctx context.Context, key string) error {
	args := m.Called(ctx, key)
	return args.Error(0)
}

func TestStatsService_GetUserStats_FromCache(t *testing.T) {
	mockRepo := new(MockStatsRepository)
	mockCache := new(MockStatsCacheService)
	ctx := context.Background()

	// 模拟缓存命中
	mockCache.On("Get", ctx, UserStatsKey(uint(1)), mock.AnythingOfType("*services.UserStats")).
		Run(func(args mock.Arguments) {
			dest := args.Get(2).(*UserStats)
			*dest = UserStats{
				FavoriteCount: 10,
				ReadCount:     20,
				CompletedCount: 5,
				TotalDuration:  3600,
				FeedbackCount:  3,
			}
		}).
		Return(nil)

	svc := NewStatsService(mockRepo, mockCache)

	stats, err := svc.GetUserStats(ctx, 1)
	require.NoError(t, err)
	assert.NotNil(t, stats)
	assert.Equal(t, int64(10), stats.FavoriteCount)
	assert.Equal(t, int64(20), stats.ReadCount)
	assert.Equal(t, int64(5), stats.CompletedCount)
	assert.Equal(t, int64(3600), stats.TotalDuration)
	assert.Equal(t, int64(3), stats.FeedbackCount)

	mockCache.AssertExpectations(t)
	// 缓存命中时不应该查询数据库
	mockRepo.AssertNotCalled(t, "CountFavorites")
}

func TestStatsService_GetUserStats_FromDB(t *testing.T) {
	mockRepo := new(MockStatsRepository)
	mockCache := new(MockStatsCacheService)
	ctx := context.Background()

	// 模拟缓存未命中
	mockCache.On("Get", ctx, UserStatsKey(uint(1)), mock.AnythingOfType("*services.UserStats")).
		Return(ErrCacheMiss)

	// 模拟从数据库查询
	mockRepo.On("CountFavorites", ctx, uint(1)).Return(int64(15), nil)
	mockRepo.On("CountReadingRecords", ctx, uint(1)).Return(int64(25), nil)
	mockRepo.On("CountCompletedBooks", ctx, uint(1)).Return(int64(8), nil)
	mockRepo.On("SumReadingDuration", ctx, uint(1)).Return(int64(7200), nil)
	mockRepo.On("CountFeedbacks", ctx, uint(1)).Return(int64(5), nil)

	// 模拟设置缓存
	mockCache.On("Set", ctx, UserStatsKey(uint(1)), mock.AnythingOfType("UserStats")).Return(nil)

	svc := NewStatsService(mockRepo, mockCache)

	stats, err := svc.GetUserStats(ctx, 1)
	require.NoError(t, err)
	assert.NotNil(t, stats)
	assert.Equal(t, int64(15), stats.FavoriteCount)
	assert.Equal(t, int64(25), stats.ReadCount)
	assert.Equal(t, int64(8), stats.CompletedCount)
	assert.Equal(t, int64(7200), stats.TotalDuration)
	assert.Equal(t, int64(5), stats.FeedbackCount)

	mockCache.AssertExpectations(t)
	mockRepo.AssertExpectations(t)
}

func TestStatsService_RefreshUserStats_Success(t *testing.T) {
	mockRepo := new(MockStatsRepository)
	mockCache := new(MockStatsCacheService)
	ctx := context.Background()

	// 模拟删除缓存
	mockCache.On("Delete", ctx, UserStatsKey(uint(1))).Return(nil)

	// 模拟从数据库查询
	mockRepo.On("CountFavorites", ctx, uint(1)).Return(int64(10), nil)
	mockRepo.On("CountReadingRecords", ctx, uint(1)).Return(int64(20), nil)
	mockRepo.On("CountCompletedBooks", ctx, uint(1)).Return(int64(5), nil)
	mockRepo.On("SumReadingDuration", ctx, uint(1)).Return(int64(3600), nil)
	mockRepo.On("CountFeedbacks", ctx, uint(1)).Return(int64(3), nil)

	// 模拟设置缓存
	mockCache.On("Set", ctx, UserStatsKey(uint(1)), mock.AnythingOfType("UserStats")).Return(nil)

	svc := NewStatsService(mockRepo, mockCache)

	stats, err := svc.RefreshUserStats(ctx, 1)
	require.NoError(t, err)
	assert.NotNil(t, stats)
	assert.Equal(t, int64(10), stats.FavoriteCount)

	// 确保缓存被删除并重新设置
	mockCache.AssertCalled(t, "Delete", ctx, UserStatsKey(uint(1)))
	mockCache.AssertCalled(t, "Set", ctx, UserStatsKey(uint(1)), mock.AnythingOfType("UserStats"))
	mockRepo.AssertExpectations(t)
}

func TestStatsService_InvalidateStats_Success(t *testing.T) {
	mockRepo := new(MockStatsRepository)
	mockCache := new(MockStatsCacheService)
	ctx := context.Background()

	// 模拟删除缓存
	mockCache.On("Delete", ctx, UserStatsKey(uint(1))).Return(nil)

	svc := NewStatsService(mockRepo, mockCache)

	err := svc.InvalidateStats(ctx, 1)
	require.NoError(t, err)

	mockCache.AssertExpectations(t)
}

func TestStatsService_GetUserStats_DBError_ReturnsError(t *testing.T) {
	mockRepo := new(MockStatsRepository)
	mockCache := new(MockStatsCacheService)
	ctx := context.Background()

	// 模拟缓存未命中
	mockCache.On("Get", ctx, UserStatsKey(uint(1)), mock.AnythingOfType("*services.UserStats")).
		Return(ErrCacheMiss)

	// 模拟数据库查询失败
	mockRepo.On("CountFavorites", ctx, uint(1)).Return(int64(0), assert.AnError)

	svc := NewStatsService(mockRepo, mockCache)

	stats, err := svc.GetUserStats(ctx, 1)
	assert.Error(t, err)
	assert.Nil(t, stats)

	mockCache.AssertExpectations(t)
	mockRepo.AssertExpectations(t)
}
