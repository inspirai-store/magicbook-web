// Package mocks 提供服务接口的 Mock 实现
package mocks

import (
	"context"

	"github.com/stretchr/testify/mock"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/interfaces"
)

// MockUserService 是 IUserService 的 Mock 实现
type MockUserService struct {
	mock.Mock
}

// 确保 MockUserService 实现了 IUserService 接口
var _ interfaces.IUserService = (*MockUserService)(nil)

func (m *MockUserService) GetByID(ctx context.Context, id uint) (*db.CUser, error) {
	args := m.Called(ctx, id)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.CUser), args.Error(1)
}

func (m *MockUserService) GetByOpenID(ctx context.Context, openID string) (*db.CUser, error) {
	args := m.Called(ctx, openID)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.CUser), args.Error(1)
}

func (m *MockUserService) Create(ctx context.Context, user *db.CUser) error {
	args := m.Called(ctx, user)
	return args.Error(0)
}

func (m *MockUserService) Update(ctx context.Context, user *db.CUser) error {
	args := m.Called(ctx, user)
	return args.Error(0)
}

func (m *MockUserService) UpdateProfile(ctx context.Context, id uint, nickname, avatarURL string) error {
	args := m.Called(ctx, id, nickname, avatarURL)
	return args.Error(0)
}

func (m *MockUserService) BindPhone(ctx context.Context, id uint, phone string) error {
	args := m.Called(ctx, id, phone)
	return args.Error(0)
}

func (m *MockUserService) GetUserStats(ctx context.Context, id uint) (*interfaces.UserStats, error) {
	args := m.Called(ctx, id)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*interfaces.UserStats), args.Error(1)
}
