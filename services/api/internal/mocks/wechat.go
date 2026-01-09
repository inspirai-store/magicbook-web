// Package mocks 提供服务接口的 Mock 实现
package mocks

import (
	"context"

	"github.com/stretchr/testify/mock"
	"github.com/yuni-ai/magic-book/internal/interfaces"
)

// MockWechatService 是 IWechatService 的 Mock 实现
type MockWechatService struct {
	mock.Mock
}

// 确保 MockWechatService 实现了 IWechatService 接口
var _ interfaces.IWechatService = (*MockWechatService)(nil)

func (m *MockWechatService) Code2Session(ctx context.Context, code string) (*interfaces.WechatSessionResponse, error) {
	args := m.Called(ctx, code)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*interfaces.WechatSessionResponse), args.Error(1)
}

func (m *MockWechatService) DecryptPhoneNumber(ctx context.Context, sessionKey, encryptedData, iv string) (string, error) {
	args := m.Called(ctx, sessionKey, encryptedData, iv)
	return args.String(0), args.Error(1)
}

func (m *MockWechatService) ValidateSessionKey(ctx context.Context, openID, sessionKey string) (bool, error) {
	args := m.Called(ctx, openID, sessionKey)
	return args.Bool(0), args.Error(1)
}
