// Package mocks 提供服务接口的 Mock 实现
package mocks

import (
	"context"

	"github.com/stretchr/testify/mock"
	"github.com/yuni-ai/magic-book/internal/interfaces"
)

// MockAuthService 是 IAuthService 的 Mock 实现
type MockAuthService struct {
	mock.Mock
}

// 确保 MockAuthService 实现了 IAuthService 接口
var _ interfaces.IAuthService = (*MockAuthService)(nil)

func (m *MockAuthService) GenerateTokenPair(ctx context.Context, claims *interfaces.TokenClaims) (*interfaces.TokenPair, error) {
	args := m.Called(ctx, claims)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*interfaces.TokenPair), args.Error(1)
}

func (m *MockAuthService) ValidateAccessToken(ctx context.Context, token string) (*interfaces.TokenClaims, error) {
	args := m.Called(ctx, token)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*interfaces.TokenClaims), args.Error(1)
}

func (m *MockAuthService) RefreshTokens(ctx context.Context, refreshToken string) (*interfaces.TokenPair, error) {
	args := m.Called(ctx, refreshToken)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*interfaces.TokenPair), args.Error(1)
}

func (m *MockAuthService) RevokeToken(ctx context.Context, token string) error {
	args := m.Called(ctx, token)
	return args.Error(0)
}

func (m *MockAuthService) RevokeAllTokens(ctx context.Context, userID uint) error {
	args := m.Called(ctx, userID)
	return args.Error(0)
}
