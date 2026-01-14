package proxy

import (
	"math"
	"net/http"
	"time"

	"github.com/yuni-ai/tunnel/internal/config"
)

// RetryTransport 带重试的 HTTP Transport
type RetryTransport struct {
	base   http.RoundTripper
	config config.RetryConfig
}

// NewRetryTransport 创建重试 Transport
func NewRetryTransport(cfg config.RetryConfig) *RetryTransport {
	return &RetryTransport{
		base:   http.DefaultTransport,
		config: cfg,
	}
}

// RoundTrip 实现 http.RoundTripper 接口
func (t *RetryTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	var lastErr error
	var lastResp *http.Response

	for attempt := 0; attempt < t.config.MaxAttempts; attempt++ {
		// 克隆请求（防止 body 被消费后无法重试）
		clonedReq := req.Clone(req.Context())

		resp, err := t.base.RoundTrip(clonedReq)
		if err == nil {
			// 检查是否需要重试（5xx 错误）
			if resp.StatusCode < 500 {
				return resp, nil
			}
			// 保存响应，继续重试
			lastResp = resp
			lastErr = nil
		} else {
			lastErr = err
		}

		// 最后一次尝试不等待
		if attempt < t.config.MaxAttempts-1 {
			delay := t.calculateDelay(attempt)
			select {
			case <-time.After(delay):
			case <-req.Context().Done():
				return nil, req.Context().Err()
			}
		}
	}

	if lastResp != nil {
		return lastResp, nil
	}
	return nil, lastErr
}

// calculateDelay 计算退避延迟（指数退避）
func (t *RetryTransport) calculateDelay(attempt int) time.Duration {
	delay := t.config.InitialDelay * time.Duration(math.Pow(2, float64(attempt)))
	if delay > t.config.MaxDelay {
		delay = t.config.MaxDelay
	}
	return delay
}
