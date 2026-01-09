package repository

import (
	"errors"

	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/handlers"
	"gorm.io/gorm"
)

// FavoriteRepository 收藏仓库实现
type FavoriteRepository struct {
	db *gorm.DB
}

// NewFavoriteRepository 创建收藏仓库实例
func NewFavoriteRepository(db *gorm.DB) *FavoriteRepository {
	return &FavoriteRepository{db: db}
}

// FindByUserID 查找用户的所有收藏
func (r *FavoriteRepository) FindByUserID(userID uint) ([]db.Favorite, error) {
	var favorites []db.Favorite
	err := r.db.Where("user_id = ?", userID).Order("created_at DESC").Find(&favorites).Error
	return favorites, err
}

// FindByUserAndBookIDs 查找用户对指定绘本的收藏
func (r *FavoriteRepository) FindByUserAndBookIDs(userID uint, bookIDs []uint) ([]db.Favorite, error) {
	var favorites []db.Favorite
	err := r.db.Where("user_id = ? AND book_id IN ?", userID, bookIDs).Find(&favorites).Error
	return favorites, err
}

// Create 创建收藏
func (r *FavoriteRepository) Create(favorite *db.Favorite) error {
	return r.db.Create(favorite).Error
}

// Delete 删除收藏
func (r *FavoriteRepository) Delete(userID, bookID uint) error {
	result := r.db.Where("user_id = ? AND book_id = ?", userID, bookID).Delete(&db.Favorite{})
	if result.RowsAffected == 0 {
		return errors.New("favorite not found")
	}
	return result.Error
}

// BookRepository 绘本仓库实现
type BookRepository struct {
	db *gorm.DB
}

// NewBookRepository 创建绘本仓库实例
func NewBookRepository(db *gorm.DB) *BookRepository {
	return &BookRepository{db: db}
}

// FindPublishedByID 查找已发布的绘本
func (r *BookRepository) FindPublishedByID(bookID uint) (*db.Book, error) {
	var book db.Book
	err := r.db.Where("id = ? AND status = ?", bookID, "published").First(&book).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, handlers.ErrBookNotFound
		}
		return nil, err
	}
	return &book, nil
}

// FindByID 根据 ID 查找绘本（不限状态）
func (r *BookRepository) FindByID(bookID uint) (*db.Book, error) {
	var book db.Book
	err := r.db.First(&book, bookID).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, handlers.ErrBookNotFound
		}
		return nil, err
	}
	return &book, nil
}
