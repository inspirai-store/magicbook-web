// Package repository 提供数据访问层实现和适配器
package repository

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/handlers"
	"github.com/yuni-ai/magic-book/internal/services"
	"github.com/yuni-ai/magic-book/internal/storage"
	"gorm.io/gorm"
)

// ==================== CacheAdapter ====================

// CacheAdapter 将 CacheService 适配为 Handler 需要的缓存接口
type CacheAdapter struct {
	svc *services.CacheService
}

// NewCacheAdapter 创建缓存适配器实例
func NewCacheAdapter(svc *services.CacheService) *CacheAdapter {
	return &CacheAdapter{svc: svc}
}

// Get 获取缓存值
func (a *CacheAdapter) Get(ctx context.Context, key string, dest interface{}) error {
	return a.svc.Get(ctx, key, dest)
}

// Set 设置缓存值
func (a *CacheAdapter) Set(ctx context.Context, key string, value interface{}, ttl time.Duration) error {
	return a.svc.Set(ctx, key, value, ttl)
}

// Delete 删除缓存键
func (a *CacheAdapter) Delete(ctx context.Context, keys ...string) error {
	return a.svc.Delete(ctx, keys...)
}

// ==================== StatsCacheAdapter ====================

// StatsCacheAdapter 将 CacheService 适配为 StatsService 需要的缓存接口
type StatsCacheAdapter struct {
	svc *services.CacheService
	ttl time.Duration
}

// NewStatsCacheAdapter 创建统计缓存适配器实例
func NewStatsCacheAdapter(svc *services.CacheService) *StatsCacheAdapter {
	return &StatsCacheAdapter{
		svc: svc,
		ttl: 10 * time.Minute, // 默认缓存 10 分钟
	}
}

// Get 获取缓存值
func (a *StatsCacheAdapter) Get(ctx context.Context, key string, dest interface{}) error {
	return a.svc.Get(ctx, key, dest)
}

// Set 设置缓存值
func (a *StatsCacheAdapter) Set(ctx context.Context, key string, value interface{}) error {
	return a.svc.Set(ctx, key, value, a.ttl)
}

// Delete 删除缓存键
func (a *StatsCacheAdapter) Delete(ctx context.Context, key string) error {
	return a.svc.Delete(ctx, key)
}

// ==================== RateLimiterStore ====================

// RateLimiterStore 将 CacheService 适配为限流中间件需要的存储接口
type RateLimiterStore struct {
	svc *services.CacheService
}

// NewRateLimiterStore 创建限流存储适配器实例
func NewRateLimiterStore(svc *services.CacheService) *RateLimiterStore {
	return &RateLimiterStore{svc: svc}
}

// Incr 递增计数器
func (s *RateLimiterStore) Incr(ctx context.Context, key string) (int64, error) {
	return s.svc.Incr(ctx, key)
}

// Expire 设置键的过期时间
func (s *RateLimiterStore) Expire(ctx context.Context, key string, duration time.Duration) error {
	return s.svc.Expire(ctx, key, duration)
}

// TTL 获取键的剩余过期时间
func (s *RateLimiterStore) TTL(ctx context.Context, key string) (time.Duration, error) {
	return s.svc.TTL(ctx, key)
}

// ==================== SearchLogRepository ====================

// SearchLogRepository 搜索日志仓库实现
type SearchLogRepository struct {
	db *gorm.DB
}

// NewSearchLogRepository 创建搜索日志仓库实例
func NewSearchLogRepository(db *gorm.DB) *SearchLogRepository {
	return &SearchLogRepository{db: db}
}

// Create 创建搜索日志
func (r *SearchLogRepository) Create(ctx context.Context, userID *uint, keyword string, resultCount int, platform string) error {
	var uid uint
	if userID != nil {
		uid = *userID
	}

	log := &db.SearchLog{
		UserID:      uid,
		Keyword:     keyword,
		ResultCount: resultCount,
		Platform:    platform,
	}
	return r.db.WithContext(ctx).Create(log).Error
}

// GetHotKeywords 获取热门搜索关键词
func (r *SearchLogRepository) GetHotKeywords(ctx context.Context, limit int, days int) ([]string, error) {
	since := time.Now().AddDate(0, 0, -days)

	type Result struct {
		Keyword string
		Count   int64
	}

	var results []Result
	err := r.db.WithContext(ctx).
		Model(&db.SearchLog{}).
		Select("keyword, COUNT(*) as count").
		Where("created_at >= ?", since).
		Group("keyword").
		Order("count DESC").
		Limit(limit).
		Scan(&results).Error

	if err != nil {
		return nil, err
	}

	keywords := make([]string, len(results))
	for i, r := range results {
		keywords[i] = r.Keyword
	}
	return keywords, nil
}

// ==================== StatsRepository ====================

// StatsRepository 统计仓库实现
type StatsRepository struct {
	db *gorm.DB
}

// NewStatsRepository 创建统计仓库实例
func NewStatsRepository(db *gorm.DB) *StatsRepository {
	return &StatsRepository{db: db}
}

// CountFavorites 统计用户收藏数量
func (r *StatsRepository) CountFavorites(ctx context.Context, userID uint) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&db.Favorite{}).Where("user_id = ?", userID).Count(&count).Error
	return count, err
}

// CountReadingRecords 统计用户阅读绘本数量
func (r *StatsRepository) CountReadingRecords(ctx context.Context, userID uint) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&db.ReadingRecord{}).Where("user_id = ?", userID).Count(&count).Error
	return count, err
}

// CountCompletedBooks 统计用户已完成阅读的绘本数量
func (r *StatsRepository) CountCompletedBooks(ctx context.Context, userID uint) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&db.ReadingRecord{}).Where("user_id = ? AND completed = ?", userID, true).Count(&count).Error
	return count, err
}

// SumReadingDuration 统计用户总阅读时长
func (r *StatsRepository) SumReadingDuration(ctx context.Context, userID uint) (int64, error) {
	var result struct {
		Total int64
	}
	err := r.db.WithContext(ctx).
		Model(&db.ReadingRecord{}).
		Select("COALESCE(SUM(total_duration), 0) as total").
		Where("user_id = ?", userID).
		Scan(&result).Error
	return result.Total, err
}

// CountFeedbacks 统计用户反馈数量
func (r *StatsRepository) CountFeedbacks(ctx context.Context, userID uint) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&db.Feedback{}).Where("user_id = ?", userID).Count(&count).Error
	return count, err
}

// ==================== BookAudioService ====================

// BookAudioService 绘本音频服务实现
type BookAudioService struct {
	db      *gorm.DB
	cfg     *config.Config
	storage *storage.MinIOStore
}

// NewBookAudioService 创建绘本音频服务实例
func NewBookAudioService(db *gorm.DB, cfg *config.Config) *BookAudioService {
	// 初始化 MinIO 存储
	minioStore, err := storage.NewMinIOStore(
		cfg.MinIOEndpoint,
		cfg.MinIOPublicEndpoint,
		cfg.MinIOAccessKey,
		cfg.MinIOSecretKey,
		cfg.MinIOUseSSL,
	)
	if err != nil {
		// 如果初始化失败，记录日志但不阻塞（降级处理）
		return &BookAudioService{db: db, cfg: cfg}
	}
	return &BookAudioService{
		db:      db,
		cfg:     cfg,
		storage: minioStore,
	}
}

// GetBookByID 根据 ID 获取绘本
func (s *BookAudioService) GetBookByID(ctx context.Context, bookID uint) (*db.Book, error) {
	var book db.Book
	err := s.db.WithContext(ctx).First(&book, bookID).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, handlers.ErrBookNotFound
		}
		return nil, err
	}
	return &book, nil
}

// GetPageAudioURL 获取页面音频 URL
// 返回音频的 object key（非签名 URL）
func (s *BookAudioService) GetPageAudioURL(ctx context.Context, bookID uint, page int) (string, error) {
	// 获取绘本内容
	book, err := s.GetBookByID(ctx, bookID)
	if err != nil {
		return "", err
	}

	if book.ContentKey == "" {
		return "", handlers.ErrPageNotFound
	}

	// 从对象存储读取绘本内容 JSON
	if s.storage == nil {
		return "", errors.New("storage not initialized")
	}

	content, err := s.storage.GetObject(ctx, s.cfg.MinIOBucket, book.ContentKey)
	if err != nil {
		return "", err
	}

	// 解析 JSON 获取页面音频
	var bookContent struct {
		Pages []struct {
			Audio string `json:"audio,omitempty"`
		} `json:"pages"`
	}

	if err := json.Unmarshal(content, &bookContent); err != nil {
		return "", err
	}

	// 检查页码有效性
	if page < 1 || page > len(bookContent.Pages) {
		return "", handlers.ErrPageNotFound
	}

	// 获取指定页面的音频（页码从 1 开始，数组索引从 0 开始）
	audioURL := bookContent.Pages[page-1].Audio
	return audioURL, nil
}

// GenerateSignedURL 生成带签名的 URL
func (s *BookAudioService) GenerateSignedURL(ctx context.Context, objectKey string, expiry time.Duration) (string, error) {
	if s.storage == nil {
		return "", errors.New("storage not initialized")
	}
	return s.storage.GetPresignedGetURL(ctx, s.cfg.MinIOBucket, objectKey, expiry)
}
