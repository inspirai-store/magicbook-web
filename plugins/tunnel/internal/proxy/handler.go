package proxy

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/yuni-ai/tunnel/internal/config"
	"github.com/yuni-ai/tunnel/internal/crypto"
)

// TunnelRequest 隧道请求
type TunnelRequest struct {
	Provider  string            `json:"provider"`
	Path      string            `json:"path"`
	Method    string            `json:"method"`
	Headers   map[string]string `json:"headers,omitempty"`
	Body      string            `json:"body,omitempty"`
	Timestamp int64             `json:"timestamp"`
	RequestID string            `json:"request_id"`
}

// TunnelResponse 隧道响应
type TunnelResponse struct {
	StatusCode int               `json:"status_code"`
	Headers    map[string]string `json:"headers,omitempty"`
	Body       string            `json:"body,omitempty"`
	Error      string            `json:"error,omitempty"`
}

// TestRequest 测试请求
type TestRequest struct {
	Provider string `json:"provider"`
}

// TestResponse 测试响应
type TestResponse struct {
	Success bool   `json:"success"`
	Latency int64  `json:"latency"` // 毫秒
	Error   string `json:"error,omitempty"`
}

// Handler 代理处理器
type Handler struct {
	cfg     *config.Config
	clients map[string]*http.Client
	signer  *crypto.Signer
}

// NewHandler 创建代理处理器
func NewHandler(cfg *config.Config) http.Handler {
	h := &Handler{
		cfg:     cfg,
		clients: make(map[string]*http.Client),
		signer:  crypto.NewSigner(cfg.Auth.HMACSecret),
	}

	// 为每个提供商创建 HTTP 客户端
	for name, endpoint := range cfg.Endpoints {
		h.clients[name] = &http.Client{
			Timeout:   endpoint.Timeout,
			Transport: NewRetryTransport(endpoint.Retry),
		}
	}

	// 构建中间件链
	var handler http.Handler = h
	handler = NewAuthMiddleware(cfg).Wrap(handler)
	handler = NewLoggingMiddleware(cfg.Log.Level).Wrap(handler)
	handler = NewRecoveryMiddleware().Wrap(handler)
	handler = NewCORSMiddleware().Wrap(handler)

	return handler
}

// ServeHTTP 实现 http.Handler 接口
func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	switch r.URL.Path {
	case "/health":
		h.handleHealth(w, r)
	case "/proxy":
		h.handleProxy(w, r)
	case "/test":
		h.handleTest(w, r)
	default:
		http.NotFound(w, r)
	}
}

// handleHealth 健康检查
func (h *Handler) handleHealth(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":    "ok",
		"timestamp": time.Now().Unix(),
		"endpoints": len(h.cfg.Endpoints),
	})
}

// handleProxy 处理代理请求
func (h *Handler) handleProxy(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "方法不允许", http.StatusMethodNotAllowed)
		return
	}

	// 读取请求体
	body, err := io.ReadAll(r.Body)
	if err != nil {
		h.writeError(w, http.StatusBadRequest, "读取请求体失败")
		return
	}

	// 验证签名
	if !h.verifySignature(r, string(body)) {
		h.writeError(w, http.StatusUnauthorized, "签名验证失败")
		return
	}

	// 解析请求
	var req TunnelRequest
	if err := json.Unmarshal(body, &req); err != nil {
		h.writeError(w, http.StatusBadRequest, "请求解析失败")
		return
	}

	// 验证提供商权限
	apiKey := r.Header.Get("X-Tunnel-API-Key")
	if !h.cfg.IsProviderAllowed(apiKey, req.Provider) {
		h.writeError(w, http.StatusForbidden, "无权限访问该提供商")
		return
	}

	// 转发请求
	resp, err := h.forwardRequest(&req)
	if err != nil {
		h.writeError(w, http.StatusBadGateway, fmt.Sprintf("转发请求失败: %v", err))
		return
	}

	// 返回响应
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(resp)
}

// handleTest 处理测试请求
func (h *Handler) handleTest(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "方法不允许", http.StatusMethodNotAllowed)
		return
	}

	// 解析请求
	var req TestRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		h.writeError(w, http.StatusBadRequest, "请求解析失败")
		return
	}

	// 验证提供商存在
	endpoint, ok := h.cfg.Endpoints[req.Provider]
	if !ok {
		h.writeError(w, http.StatusBadRequest, "未知的提供商")
		return
	}

	// 测试连接（发送 HEAD 请求到 base URL）
	start := time.Now()
	client := h.clients[req.Provider]

	testReq, err := http.NewRequest(http.MethodHead, endpoint.BaseURL, nil)
	if err != nil {
		h.writeTestResponse(w, false, 0, err.Error())
		return
	}

	resp, err := client.Do(testReq)
	latency := time.Since(start).Milliseconds()

	if err != nil {
		h.writeTestResponse(w, false, latency, err.Error())
		return
	}
	defer resp.Body.Close()

	// 只要能连接就算成功（不管状态码）
	h.writeTestResponse(w, true, latency, "")
}

// verifySignature 验证请求签名
func (h *Handler) verifySignature(r *http.Request, body string) bool {
	signature := r.Header.Get("X-Tunnel-Signature")
	timestampStr := r.Header.Get("X-Tunnel-Timestamp")
	requestID := r.Header.Get("X-Tunnel-Request-ID")

	if signature == "" || timestampStr == "" || requestID == "" {
		return false
	}

	timestamp, err := strconv.ParseInt(timestampStr, 10, 64)
	if err != nil {
		return false
	}

	// 检查时间戳是否在容忍范围内
	now := time.Now().Unix()
	if now-timestamp > h.cfg.Auth.TimestampTolerance || timestamp-now > h.cfg.Auth.TimestampTolerance {
		return false
	}

	// 从请求体中解析 method 和 path
	var req TunnelRequest
	if err := json.Unmarshal([]byte(body), &req); err != nil {
		return false
	}

	return h.signer.Verify(req.Method, req.Path, req.Body, timestamp, requestID, signature)
}

// forwardRequest 转发请求到 AI 提供商
func (h *Handler) forwardRequest(req *TunnelRequest) (*TunnelResponse, error) {
	endpoint, ok := h.cfg.Endpoints[req.Provider]
	if !ok {
		return nil, fmt.Errorf("未知提供商: %s", req.Provider)
	}

	// 构建目标 URL
	url := endpoint.BaseURL + req.Path

	// 创建 HTTP 请求
	httpReq, err := http.NewRequest(req.Method, url, bytes.NewReader([]byte(req.Body)))
	if err != nil {
		return nil, err
	}

	// 设置请求头
	for k, v := range req.Headers {
		httpReq.Header.Set(k, v)
	}

	// 发送请求
	client := h.clients[req.Provider]
	resp, err := client.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	// 读取响应
	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	// 构建响应
	tunnelResp := &TunnelResponse{
		StatusCode: resp.StatusCode,
		Headers:    make(map[string]string),
		Body:       string(respBody),
	}

	// 复制响应头
	for k := range resp.Header {
		tunnelResp.Headers[k] = resp.Header.Get(k)
	}

	return tunnelResp, nil
}

// writeError 写入错误响应
func (h *Handler) writeError(w http.ResponseWriter, statusCode int, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)
	json.NewEncoder(w).Encode(TunnelResponse{
		StatusCode: statusCode,
		Error:      message,
	})
}

// writeTestResponse 写入测试响应
func (h *Handler) writeTestResponse(w http.ResponseWriter, success bool, latency int64, errMsg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(TestResponse{
		Success: success,
		Latency: latency,
		Error:   errMsg,
	})
}

// GenerateRequestID 生成请求 ID
func GenerateRequestID() string {
	return uuid.New().String()
}
