package services

import (
	"context"
	"errors"
	"time"

	"github.com/yuni-ai/magic-book/internal/db"
)

// 阅读服务错误
var (
	ErrReadingRecordNotFound = errors.New("reading record not found")
)

// IReadingRepository 阅读记录仓库接口
type IReadingRepository interface {
	FindByUserAndBook(ctx context.Context, userID, bookID uint) (*db.ReadingRecord, error)
	Create(ctx context.Context, record *db.ReadingRecord) error
	Update(ctx context.Context, record *db.ReadingRecord) error
	FindByUserID(ctx context.Context, userID uint, limit, offset int) ([]db.ReadingRecord, error)
	CountByUserID(ctx context.Context, userID uint) (int64, error)
}

// ReadingService 阅读服务
type ReadingService struct {
	repo IReadingRepository
}

// NewReadingService 创建阅读服务实例
func NewReadingService(repo IReadingRepository) *ReadingService {
	return &ReadingService{repo: repo}
}

// SaveProgress 保存阅读进度
// 如果记录不存在则创建，存在则更新
func (s *ReadingService) SaveProgress(ctx context.Context, userID, bookID uint, lastPage, totalPages int, duration int64) (*db.ReadingRecord, error) {
	// 查找现有记录
	record, err := s.repo.FindByUserAndBook(ctx, userID, bookID)
	if err != nil && !errors.Is(err, ErrReadingRecordNotFound) {
		return nil, err
	}

	now := time.Now()

	if record == nil {
		// 创建新记录
		record = &db.ReadingRecord{
			UserID:        userID,
			BookID:        bookID,
			LastPage:      lastPage,
			TotalPages:    totalPages,
			ReadCount:     1,
			TotalDuration: duration,
			Completed:     lastPage >= totalPages,
			LastReadAt:    now,
		}
		if err := s.repo.Create(ctx, record); err != nil {
			return nil, err
		}
	} else {
		// 更新现有记录
		record.LastPage = lastPage
		record.TotalPages = totalPages
		record.ReadCount++
		record.TotalDuration += duration
		record.Completed = lastPage >= totalPages
		record.LastReadAt = now

		if err := s.repo.Update(ctx, record); err != nil {
			return nil, err
		}
	}

	return record, nil
}

// GetProgress 获取用户对某绘本的阅读进度
func (s *ReadingService) GetProgress(ctx context.Context, userID, bookID uint) (*db.ReadingRecord, error) {
	return s.repo.FindByUserAndBook(ctx, userID, bookID)
}

// GetHistory 获取用户阅读历史
func (s *ReadingService) GetHistory(ctx context.Context, userID uint, limit, offset int) ([]db.ReadingRecord, int64, error) {
	records, err := s.repo.FindByUserID(ctx, userID, limit, offset)
	if err != nil {
		return nil, 0, err
	}

	total, err := s.repo.CountByUserID(ctx, userID)
	if err != nil {
		return nil, 0, err
	}

	return records, total, nil
}
