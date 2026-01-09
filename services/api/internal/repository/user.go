// Package repository 提供数据访问层实现
package repository

import (
	"context"
	"errors"

	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/interfaces"
	"gorm.io/gorm"
)

// UserRepository 用户仓库实现
type UserRepository struct {
	db *gorm.DB
}

// NewUserRepository 创建用户仓库实例
func NewUserRepository(db *gorm.DB) *UserRepository {
	return &UserRepository{db: db}
}

// FindByOpenID 根据 OpenID 查找用户
func (r *UserRepository) FindByOpenID(openID string) (*db.CUser, error) {
	var user db.CUser
	err := r.db.Where("open_id = ?", openID).First(&user).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, interfaces.ErrUserNotFound
		}
		return nil, err
	}
	return &user, nil
}

// Create 创建用户
func (r *UserRepository) Create(user *db.CUser) error {
	return r.db.Create(user).Error
}

// Update 更新用户
func (r *UserRepository) Update(user *db.CUser) error {
	return r.db.Save(user).Error
}

// FindByID 根据 ID 查找用户
func (r *UserRepository) FindByID(id uint) (*db.CUser, error) {
	var user db.CUser
	err := r.db.First(&user, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, interfaces.ErrUserNotFound
		}
		return nil, err
	}
	return &user, nil
}

// UserProfileAdapter 用户档案适配器（适配 ProfileHandler 接口）
type UserProfileAdapter struct {
	repo *UserRepository
}

// NewUserProfileAdapter 创建用户档案适配器
func NewUserProfileAdapter(repo *UserRepository) *UserProfileAdapter {
	return &UserProfileAdapter{repo: repo}
}

// FindByID 根据 ID 查找用户（带 context）
func (a *UserProfileAdapter) FindByID(ctx context.Context, userID uint) (*db.CUser, error) {
	return a.repo.FindByID(userID)
}
