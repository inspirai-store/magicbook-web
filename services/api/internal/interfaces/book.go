// Package interfaces 定义服务接口，用于依赖注入和测试
package interfaces

import (
	"context"

	"github.com/yuni-ai/magic-book/internal/db"
)

// BookListParams 绘本列表查询参数
type BookListParams struct {
	Page     int
	PageSize int
	Theme    string
	AgeRange string
	ArtStyle string
	Status   string
	Keyword  string
	SortBy   string // created_at, popularity, title
	SortDir  string // asc, desc
}

// BookListResult 绘本列表查询结果
type BookListResult struct {
	Books      []db.Book `json:"books"`
	Total      int64     `json:"total"`
	Page       int       `json:"page"`
	PageSize   int       `json:"page_size"`
	TotalPages int       `json:"total_pages"`
}

// IBookService 定义绘本服务接口
type IBookService interface {
	// GetByID 根据 ID 获取绘本
	GetByID(ctx context.Context, id uint) (*db.Book, error)

	// GetPublished 获取已发布绘本列表
	GetPublished(ctx context.Context, params *BookListParams) (*BookListResult, error)

	// GetByCreator 获取指定创建者的绘本
	GetByCreator(ctx context.Context, creatorID uint, params *BookListParams) (*BookListResult, error)

	// Create 创建绘本
	Create(ctx context.Context, book *db.Book) error

	// Update 更新绘本
	Update(ctx context.Context, book *db.Book) error

	// Delete 删除绘本
	Delete(ctx context.Context, id uint) error

	// Publish 发布绘本
	Publish(ctx context.Context, id uint) error

	// Archive 归档绘本
	Archive(ctx context.Context, id uint) error

	// GetContent 获取绘本内容（从对象存储）
	GetContent(ctx context.Context, contentKey string) ([]byte, error)

	// IncrementViewCount 增加浏览次数
	IncrementViewCount(ctx context.Context, id uint) error

	// GetPopular 获取热门绘本
	GetPopular(ctx context.Context, limit int) ([]db.Book, error)

	// GetRecommended 获取推荐绘本（基于用户偏好）
	GetRecommended(ctx context.Context, userID uint, limit int) ([]db.Book, error)
}
