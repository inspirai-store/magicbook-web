package services

import (
	"context"
	"errors"

	"github.com/yuni-ai/magic-book/internal/db"
)

// 反馈服务错误
var (
	ErrFeedbackNotFound = errors.New("feedback not found")
	ErrFeedbackExists   = errors.New("feedback already exists")
)

// FeedbackStats 反馈统计
type FeedbackStats struct {
	TotalCount int64   `json:"total_count"`
	LikeCount  int64   `json:"like_count"`
	LikeRate   float64 `json:"like_rate"`
}

// IFeedbackRepository 反馈仓库接口
type IFeedbackRepository interface {
	Create(ctx context.Context, feedback *db.Feedback) error
	FindByUserAndBook(ctx context.Context, userID, bookID uint) (*db.Feedback, error)
	Update(ctx context.Context, feedback *db.Feedback) error
	Delete(ctx context.Context, id uint) error
	CountByBook(ctx context.Context, bookID uint) (int64, error)
	GetBookStats(ctx context.Context, bookID uint) (*FeedbackStats, error)
}

// FeedbackService 反馈服务
type FeedbackService struct {
	repo IFeedbackRepository
}

// NewFeedbackService 创建反馈服务实例
func NewFeedbackService(repo IFeedbackRepository) *FeedbackService {
	return &FeedbackService{repo: repo}
}

// Create 创建反馈（一个用户对一本绘本只能有一条反馈）
func (s *FeedbackService) Create(ctx context.Context, userID, bookID uint, isLiked bool, tags, comment string) (*db.Feedback, error) {
	// 检查是否已存在反馈
	existing, err := s.repo.FindByUserAndBook(ctx, userID, bookID)
	if err != nil && !errors.Is(err, ErrFeedbackNotFound) {
		return nil, err
	}
	if existing != nil {
		return nil, ErrFeedbackExists
	}

	// 创建新反馈
	feedback := &db.Feedback{
		UserID:  userID,
		BookID:  bookID,
		IsLiked: isLiked,
		Tags:    tags,
		Comment: comment,
	}

	if err := s.repo.Create(ctx, feedback); err != nil {
		return nil, err
	}

	return feedback, nil
}

// FindByUserAndBook 查询用户对绘本的反馈
func (s *FeedbackService) FindByUserAndBook(ctx context.Context, userID, bookID uint) (*db.Feedback, error) {
	return s.repo.FindByUserAndBook(ctx, userID, bookID)
}

// HasFeedback 检查用户是否已对绘本反馈
func (s *FeedbackService) HasFeedback(ctx context.Context, userID, bookID uint) (bool, error) {
	_, err := s.repo.FindByUserAndBook(ctx, userID, bookID)
	if err != nil {
		if errors.Is(err, ErrFeedbackNotFound) {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

// Update 更新反馈
func (s *FeedbackService) Update(ctx context.Context, userID, bookID uint, isLiked bool, tags, comment string) (*db.Feedback, error) {
	// 查找现有反馈
	feedback, err := s.repo.FindByUserAndBook(ctx, userID, bookID)
	if err != nil {
		return nil, err
	}

	// 更新字段
	feedback.IsLiked = isLiked
	feedback.Tags = tags
	feedback.Comment = comment

	if err := s.repo.Update(ctx, feedback); err != nil {
		return nil, err
	}

	return feedback, nil
}

// Delete 删除反馈
func (s *FeedbackService) Delete(ctx context.Context, id uint) error {
	return s.repo.Delete(ctx, id)
}

// GetBookStats 获取绘本反馈统计
func (s *FeedbackService) GetBookStats(ctx context.Context, bookID uint) (*FeedbackStats, error) {
	return s.repo.GetBookStats(ctx, bookID)
}
