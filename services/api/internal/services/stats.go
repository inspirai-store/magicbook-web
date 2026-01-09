package services

import (
	"context"
	"errors"
)

// UserStats 用户统计数据
type UserStats struct {
	FavoriteCount  int64 `json:"favorite_count"`  // 收藏数量
	ReadCount      int64 `json:"read_count"`      // 阅读绘本数量
	CompletedCount int64 `json:"completed_count"` // 完成阅读数量
	TotalDuration  int64 `json:"total_duration"`  // 总阅读时长（秒）
	FeedbackCount  int64 `json:"feedback_count"`  // 反馈数量
}

// IStatsRepository 统计仓库接口
type IStatsRepository interface {
	CountFavorites(ctx context.Context, userID uint) (int64, error)
	CountReadingRecords(ctx context.Context, userID uint) (int64, error)
	CountCompletedBooks(ctx context.Context, userID uint) (int64, error)
	SumReadingDuration(ctx context.Context, userID uint) (int64, error)
	CountFeedbacks(ctx context.Context, userID uint) (int64, error)
}

// IStatsCacheService 统计缓存服务接口
type IStatsCacheService interface {
	Get(ctx context.Context, key string, dest interface{}) error
	Set(ctx context.Context, key string, value interface{}) error
	Delete(ctx context.Context, key string) error
}

// StatsService 统计服务
type StatsService struct {
	repo  IStatsRepository
	cache IStatsCacheService
}

// NewStatsService 创建统计服务实例
func NewStatsService(repo IStatsRepository, cache IStatsCacheService) *StatsService {
	return &StatsService{
		repo:  repo,
		cache: cache,
	}
}

// GetUserStats 获取用户统计数据（优先从缓存获取）
func (s *StatsService) GetUserStats(ctx context.Context, userID uint) (*UserStats, error) {
	cacheKey := UserStatsKey(userID)

	// 尝试从缓存获取
	var stats UserStats
	err := s.cache.Get(ctx, cacheKey, &stats)
	if err == nil {
		return &stats, nil
	}

	// 缓存未命中，从数据库查询
	if errors.Is(err, ErrCacheMiss) {
		return s.fetchAndCacheStats(ctx, userID)
	}

	// 其他错误，也尝试从数据库查询
	return s.fetchAndCacheStats(ctx, userID)
}

// RefreshUserStats 强制刷新用户统计数据
func (s *StatsService) RefreshUserStats(ctx context.Context, userID uint) (*UserStats, error) {
	cacheKey := UserStatsKey(userID)

	// 先删除缓存
	_ = s.cache.Delete(ctx, cacheKey)

	// 重新从数据库查询并缓存
	return s.fetchAndCacheStats(ctx, userID)
}

// InvalidateStats 使统计缓存失效
func (s *StatsService) InvalidateStats(ctx context.Context, userID uint) error {
	cacheKey := UserStatsKey(userID)
	return s.cache.Delete(ctx, cacheKey)
}

// fetchAndCacheStats 从数据库查询并缓存统计数据
func (s *StatsService) fetchAndCacheStats(ctx context.Context, userID uint) (*UserStats, error) {
	// 并行查询各项统计（这里简化为顺序查询）
	favoriteCount, err := s.repo.CountFavorites(ctx, userID)
	if err != nil {
		return nil, err
	}

	readCount, err := s.repo.CountReadingRecords(ctx, userID)
	if err != nil {
		return nil, err
	}

	completedCount, err := s.repo.CountCompletedBooks(ctx, userID)
	if err != nil {
		return nil, err
	}

	totalDuration, err := s.repo.SumReadingDuration(ctx, userID)
	if err != nil {
		return nil, err
	}

	feedbackCount, err := s.repo.CountFeedbacks(ctx, userID)
	if err != nil {
		return nil, err
	}

	stats := UserStats{
		FavoriteCount:  favoriteCount,
		ReadCount:      readCount,
		CompletedCount: completedCount,
		TotalDuration:  totalDuration,
		FeedbackCount:  feedbackCount,
	}

	// 缓存结果（忽略缓存错误）
	cacheKey := UserStatsKey(userID)
	_ = s.cache.Set(ctx, cacheKey, stats)

	return &stats, nil
}
