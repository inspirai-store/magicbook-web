// Package mocks 提供服务接口的 Mock 实现
package mocks

import (
	"context"

	"github.com/stretchr/testify/mock"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/interfaces"
)

// MockBookService 是 IBookService 的 Mock 实现
type MockBookService struct {
	mock.Mock
}

// 确保 MockBookService 实现了 IBookService 接口
var _ interfaces.IBookService = (*MockBookService)(nil)

func (m *MockBookService) GetByID(ctx context.Context, id uint) (*db.Book, error) {
	args := m.Called(ctx, id)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*db.Book), args.Error(1)
}

func (m *MockBookService) GetPublished(ctx context.Context, params *interfaces.BookListParams) (*interfaces.BookListResult, error) {
	args := m.Called(ctx, params)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*interfaces.BookListResult), args.Error(1)
}

func (m *MockBookService) GetByCreator(ctx context.Context, creatorID uint, params *interfaces.BookListParams) (*interfaces.BookListResult, error) {
	args := m.Called(ctx, creatorID, params)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*interfaces.BookListResult), args.Error(1)
}

func (m *MockBookService) Create(ctx context.Context, book *db.Book) error {
	args := m.Called(ctx, book)
	return args.Error(0)
}

func (m *MockBookService) Update(ctx context.Context, book *db.Book) error {
	args := m.Called(ctx, book)
	return args.Error(0)
}

func (m *MockBookService) Delete(ctx context.Context, id uint) error {
	args := m.Called(ctx, id)
	return args.Error(0)
}

func (m *MockBookService) Publish(ctx context.Context, id uint) error {
	args := m.Called(ctx, id)
	return args.Error(0)
}

func (m *MockBookService) Archive(ctx context.Context, id uint) error {
	args := m.Called(ctx, id)
	return args.Error(0)
}

func (m *MockBookService) GetContent(ctx context.Context, contentKey string) ([]byte, error) {
	args := m.Called(ctx, contentKey)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).([]byte), args.Error(1)
}

func (m *MockBookService) IncrementViewCount(ctx context.Context, id uint) error {
	args := m.Called(ctx, id)
	return args.Error(0)
}

func (m *MockBookService) GetPopular(ctx context.Context, limit int) ([]db.Book, error) {
	args := m.Called(ctx, limit)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).([]db.Book), args.Error(1)
}

func (m *MockBookService) GetRecommended(ctx context.Context, userID uint, limit int) ([]db.Book, error) {
	args := m.Called(ctx, userID, limit)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).([]db.Book), args.Error(1)
}
