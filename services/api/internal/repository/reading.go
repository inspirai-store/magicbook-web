package repository

import (
	"context"
	"errors"

	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/services"
	"gorm.io/gorm"
)

// ReadingRepository 阅读记录仓库实现
type ReadingRepository struct {
	db *gorm.DB
}

// NewReadingRepository 创建阅读记录仓库实例
func NewReadingRepository(db *gorm.DB) *ReadingRepository {
	return &ReadingRepository{db: db}
}

// FindByUserAndBook 根据用户 ID 和绘本 ID 查找阅读记录
func (r *ReadingRepository) FindByUserAndBook(ctx context.Context, userID, bookID uint) (*db.ReadingRecord, error) {
	var record db.ReadingRecord
	err := r.db.WithContext(ctx).Where("user_id = ? AND book_id = ?", userID, bookID).First(&record).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, services.ErrReadingRecordNotFound
		}
		return nil, err
	}
	return &record, nil
}

// Create 创建阅读记录
func (r *ReadingRepository) Create(ctx context.Context, record *db.ReadingRecord) error {
	return r.db.WithContext(ctx).Create(record).Error
}

// Update 更新阅读记录
func (r *ReadingRepository) Update(ctx context.Context, record *db.ReadingRecord) error {
	return r.db.WithContext(ctx).Save(record).Error
}

// FindByUserID 查找用户的阅读记录（分页）
func (r *ReadingRepository) FindByUserID(ctx context.Context, userID uint, limit, offset int) ([]db.ReadingRecord, error) {
	var records []db.ReadingRecord
	err := r.db.WithContext(ctx).
		Where("user_id = ?", userID).
		Order("last_read_at DESC").
		Limit(limit).
		Offset(offset).
		Find(&records).Error
	return records, err
}

// CountByUserID 统计用户的阅读记录数量
func (r *ReadingRepository) CountByUserID(ctx context.Context, userID uint) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&db.ReadingRecord{}).Where("user_id = ?", userID).Count(&count).Error
	return count, err
}
