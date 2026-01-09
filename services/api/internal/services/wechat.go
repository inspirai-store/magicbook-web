package services

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"
)

// 微信 API 错误码
const (
	WechatErrCodeSuccess       = 0     // 成功
	WechatErrCodeSystemError   = -1    // 系统繁忙
	WechatErrCodeInvalidCode   = 40029 // code 无效
	WechatErrCodeCodeUsed      = 40163 // code 已被使用
	WechatErrCodeFrequencyLimit = 45011 // 频率限制
)

// 微信 API 默认 URL
const (
	WechatDefaultBaseURL = "https://api.weixin.qq.com"
	WechatCode2SessionPath = "/sns/jscode2session"
)

// WechatError 微信 API 错误
type WechatError struct {
	ErrCode int    `json:"errcode"`
	ErrMsg  string `json:"errmsg"`
}

func (e *WechatError) Error() string {
	return fmt.Sprintf("wechat api error: code=%d, msg=%s", e.ErrCode, e.ErrMsg)
}

// Code2SessionResult 微信 code2session 接口返回结果
type Code2SessionResult struct {
	OpenID     string `json:"openid"`
	SessionKey string `json:"session_key"`
	UnionID    string `json:"unionid,omitempty"`
}

// WechatService 微信服务
type WechatService struct {
	appID     string
	appSecret string
	baseURL   string
	client    *http.Client
}

// NewWechatService 创建微信服务实例
func NewWechatService(appID, appSecret string) *WechatService {
	return &WechatService{
		appID:     appID,
		appSecret: appSecret,
		baseURL:   WechatDefaultBaseURL,
		client: &http.Client{
			Timeout: 10 * time.Second,
		},
	}
}

// SetBaseURL 设置 API 基础 URL（用于测试）
func (s *WechatService) SetBaseURL(baseURL string) {
	s.baseURL = baseURL
}

// Code2Session 调用微信 jscode2session 接口
// 用于通过小程序登录 code 换取用户 openid 和 session_key
func (s *WechatService) Code2Session(code string) (*Code2SessionResult, error) {
	// 构建请求 URL
	params := url.Values{}
	params.Set("appid", s.appID)
	params.Set("secret", s.appSecret)
	params.Set("js_code", code)
	params.Set("grant_type", "authorization_code")

	reqURL := fmt.Sprintf("%s%s?%s", s.baseURL, WechatCode2SessionPath, params.Encode())

	// 发送 HTTP 请求
	resp, err := s.client.Get(reqURL)
	if err != nil {
		return nil, fmt.Errorf("wechat api request failed: %w", err)
	}
	defer resp.Body.Close()

	// 读取响应体
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("read response body failed: %w", err)
	}

	// 先尝试解析错误响应
	var errResp struct {
		ErrCode int    `json:"errcode"`
		ErrMsg  string `json:"errmsg"`
	}
	if err := json.Unmarshal(body, &errResp); err != nil {
		return nil, fmt.Errorf("parse response failed: %w", err)
	}

	// 检查是否有错误码
	if errResp.ErrCode != 0 {
		return nil, &WechatError{
			ErrCode: errResp.ErrCode,
			ErrMsg:  errResp.ErrMsg,
		}
	}

	// 解析成功响应
	var result Code2SessionResult
	if err := json.Unmarshal(body, &result); err != nil {
		return nil, fmt.Errorf("parse success response failed: %w", err)
	}

	// 验证 openid 不为空
	if result.OpenID == "" {
		return nil, errors.New("wechat api error: empty openid in response")
	}

	return &result, nil
}
