package repository

import (
	"context"
	"errors"

	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/services"
	"gorm.io/gorm"
)

// FeedbackRepository 反馈仓库实现
type FeedbackRepository struct {
	db *gorm.DB
}

// NewFeedbackRepository 创建反馈仓库实例
func NewFeedbackRepository(db *gorm.DB) *FeedbackRepository {
	return &FeedbackRepository{db: db}
}

// Create 创建反馈
func (r *FeedbackRepository) Create(ctx context.Context, feedback *db.Feedback) error {
	return r.db.WithContext(ctx).Create(feedback).Error
}

// FindByUserAndBook 根据用户 ID 和绘本 ID 查找反馈
func (r *FeedbackRepository) FindByUserAndBook(ctx context.Context, userID, bookID uint) (*db.Feedback, error) {
	var feedback db.Feedback
	err := r.db.WithContext(ctx).Where("user_id = ? AND book_id = ?", userID, bookID).First(&feedback).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, services.ErrFeedbackNotFound
		}
		return nil, err
	}
	return &feedback, nil
}

// Update 更新反馈
func (r *FeedbackRepository) Update(ctx context.Context, feedback *db.Feedback) error {
	return r.db.WithContext(ctx).Save(feedback).Error
}

// Delete 删除反馈
func (r *FeedbackRepository) Delete(ctx context.Context, id uint) error {
	return r.db.WithContext(ctx).Delete(&db.Feedback{}, id).Error
}

// CountByBook 统计绘本反馈数量
func (r *FeedbackRepository) CountByBook(ctx context.Context, bookID uint) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&db.Feedback{}).Where("book_id = ?", bookID).Count(&count).Error
	return count, err
}

// GetBookStats 获取绘本反馈统计
func (r *FeedbackRepository) GetBookStats(ctx context.Context, bookID uint) (*services.FeedbackStats, error) {
	var totalCount, likeCount int64

	// 统计总数
	if err := r.db.WithContext(ctx).Model(&db.Feedback{}).Where("book_id = ?", bookID).Count(&totalCount).Error; err != nil {
		return nil, err
	}

	// 统计喜欢数
	if err := r.db.WithContext(ctx).Model(&db.Feedback{}).Where("book_id = ? AND is_liked = ?", bookID, true).Count(&likeCount).Error; err != nil {
		return nil, err
	}

	var likeRate float64
	if totalCount > 0 {
		likeRate = float64(likeCount) / float64(totalCount)
	}

	return &services.FeedbackStats{
		TotalCount: totalCount,
		LikeCount:  likeCount,
		LikeRate:   likeRate,
	}, nil
}
