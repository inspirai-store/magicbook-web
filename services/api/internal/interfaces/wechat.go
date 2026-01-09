// Package interfaces 定义服务接口，用于依赖注入和测试
package interfaces

import "context"

// WechatSessionResponse 微信 code2Session 响应
type WechatSessionResponse struct {
	OpenID     string `json:"openid"`
	UnionID    string `json:"unionid"`
	SessionKey string `json:"session_key"`
	ErrCode    int    `json:"errcode"`
	ErrMsg     string `json:"errmsg"`
}

// IWechatService 定义微信服务接口
type IWechatService interface {
	// Code2Session 通过 code 换取 session 信息
	Code2Session(ctx context.Context, code string) (*WechatSessionResponse, error)

	// DecryptPhoneNumber 解密手机号
	DecryptPhoneNumber(ctx context.Context, sessionKey, encryptedData, iv string) (string, error)

	// ValidateSessionKey 验证 session_key 是否有效
	ValidateSessionKey(ctx context.Context, openID, sessionKey string) (bool, error)
}
