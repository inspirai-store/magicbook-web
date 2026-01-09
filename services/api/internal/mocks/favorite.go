// Package mocks 提供服务接口的 Mock 实现
package mocks

import (
	"context"

	"github.com/stretchr/testify/mock"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/interfaces"
)

// MockFavoriteService 是 IFavoriteService 的 Mock 实现
type MockFavoriteService struct {
	mock.Mock
}

// 确保 MockFavoriteService 实现了 IFavoriteService 接口
var _ interfaces.IFavoriteService = (*MockFavoriteService)(nil)

func (m *MockFavoriteService) GetByUserID(ctx context.Context, userID uint, page, pageSize int) ([]db.Favorite, int64, error) {
	args := m.Called(ctx, userID, page, pageSize)
	if args.Get(0) == nil {
		return nil, args.Get(1).(int64), args.Error(2)
	}
	return args.Get(0).([]db.Favorite), args.Get(1).(int64), args.Error(2)
}

func (m *MockFavoriteService) Add(ctx context.Context, userID, bookID uint) error {
	args := m.Called(ctx, userID, bookID)
	return args.Error(0)
}

func (m *MockFavoriteService) Remove(ctx context.Context, userID, bookID uint) error {
	args := m.Called(ctx, userID, bookID)
	return args.Error(0)
}

func (m *MockFavoriteService) IsFavorited(ctx context.Context, userID, bookID uint) (bool, error) {
	args := m.Called(ctx, userID, bookID)
	return args.Bool(0), args.Error(1)
}

func (m *MockFavoriteService) BatchCheck(ctx context.Context, userID uint, bookIDs []uint) ([]interfaces.FavoriteStatus, error) {
	args := m.Called(ctx, userID, bookIDs)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).([]interfaces.FavoriteStatus), args.Error(1)
}

func (m *MockFavoriteService) Sync(ctx context.Context, userID uint, localFavorites []uint) error {
	args := m.Called(ctx, userID, localFavorites)
	return args.Error(0)
}

func (m *MockFavoriteService) Count(ctx context.Context, userID uint) (int64, error) {
	args := m.Called(ctx, userID)
	return args.Get(0).(int64), args.Error(1)
}
