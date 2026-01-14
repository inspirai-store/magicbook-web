package ai

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/yuni-ai/magic-book/internal/db"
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

// TunnelTestResponse 隧道测试响应
type TunnelTestResponse struct {
	Success bool   `json:"success"`
	Latency int64  `json:"latency"` // 毫秒
	Error   string `json:"error,omitempty"`
}

// TunnelEndpointInfo 隧道节点信息
type TunnelEndpointInfo struct {
	ID        uint
	Name      string
	Endpoint  string
	APIKey    string
	Priority  int
	IsHealthy bool
	FailCount int
}

// TunnelClient 隧道客户端（支持多节点故障转移）
type TunnelClient struct {
	endpoints   []TunnelEndpointInfo
	hmacSecret  string
	httpClient  *http.Client
	mu          sync.RWMutex
	maxFailures int // 连续失败多少次后标记为不健康
}

// NewTunnelClient 创建隧道客户端
func NewTunnelClient(hmacSecret string, endpoints []TunnelEndpointInfo) *TunnelClient {
	// 按优先级排序（优先级高的在前）
	sort.Slice(endpoints, func(i, j int) bool {
		return endpoints[i].Priority > endpoints[j].Priority
	})

	return &TunnelClient{
		endpoints:  endpoints,
		hmacSecret: hmacSecret,
		httpClient: &http.Client{
			Timeout: 180 * time.Second,
		},
		maxFailures: 3,
	}
}

// NewTunnelClientFromDB 从数据库加载隧道节点创建客户端
func NewTunnelClientFromDB(hmacSecret string, endpointIDs string) (*TunnelClient, error) {
	if endpointIDs == "" {
		return nil, fmt.Errorf("隧道节点 ID 列表为空")
	}

	// 解析 ID 列表
	ids := parseEndpointIDs(endpointIDs)
	if len(ids) == 0 {
		return nil, fmt.Errorf("无效的隧道节点 ID 列表")
	}

	// 从数据库查询节点
	var dbEndpoints []db.TunnelEndpoint
	if err := db.DB.Where("id IN ? AND is_enabled = ?", ids, true).Find(&dbEndpoints).Error; err != nil {
		return nil, fmt.Errorf("查询隧道节点失败: %w", err)
	}

	if len(dbEndpoints) == 0 {
		return nil, fmt.Errorf("未找到可用的隧道节点")
	}

	// 转换为 TunnelEndpointInfo
	endpoints := make([]TunnelEndpointInfo, len(dbEndpoints))
	for i, ep := range dbEndpoints {
		endpoints[i] = TunnelEndpointInfo{
			ID:        ep.ID,
			Name:      ep.Name,
			Endpoint:  ep.Endpoint,
			APIKey:    ep.APIKey,
			Priority:  ep.Priority,
			IsHealthy: ep.IsHealthy,
			FailCount: ep.FailCount,
		}
	}

	return NewTunnelClient(hmacSecret, endpoints), nil
}

// parseEndpointIDs 解析逗号分隔的 ID 列表
func parseEndpointIDs(s string) []uint {
	var ids []uint
	for _, part := range strings.Split(s, ",") {
		part = strings.TrimSpace(part)
		if id, err := strconv.ParseUint(part, 10, 32); err == nil {
			ids = append(ids, uint(id))
		}
	}
	return ids
}

// Forward 转发请求（带故障转移）
func (c *TunnelClient) Forward(ctx context.Context, provider, method, path string, headers map[string]string, body []byte) ([]byte, int, error) {
	c.mu.RLock()
	endpoints := make([]TunnelEndpointInfo, len(c.endpoints))
	copy(endpoints, c.endpoints)
	c.mu.RUnlock()

	var lastErr error

	// 按优先级尝试每个节点
	for _, ep := range endpoints {
		// 跳过不健康的节点（除非没有其他选择）
		if !ep.IsHealthy && c.hasHealthyEndpoint(endpoints) {
			continue
		}

		respBody, statusCode, err := c.forwardToEndpoint(ctx, ep, provider, method, path, headers, body)
		if err == nil {
			// 成功，重置失败计数
			c.markEndpointHealthy(ep.ID)
			return respBody, statusCode, nil
		}

		lastErr = err
		// 记录失败
		c.markEndpointFailed(ep.ID)
	}

	return nil, 0, fmt.Errorf("所有隧道节点均不可用: %w", lastErr)
}

// forwardToEndpoint 转发请求到指定节点
func (c *TunnelClient) forwardToEndpoint(ctx context.Context, ep TunnelEndpointInfo, provider, method, path string, headers map[string]string, body []byte) ([]byte, int, error) {
	timestamp := time.Now().Unix()
	requestID := uuid.New().String()

	// 构建隧道请求
	tunnelReq := &TunnelRequest{
		Provider:  provider,
		Path:      path,
		Method:    method,
		Headers:   headers,
		Body:      string(body),
		Timestamp: timestamp,
		RequestID: requestID,
	}

	reqBody, err := json.Marshal(tunnelReq)
	if err != nil {
		return nil, 0, fmt.Errorf("序列化隧道请求失败: %w", err)
	}

	// 创建 HTTP 请求
	req, err := http.NewRequestWithContext(ctx, "POST", ep.Endpoint+"/proxy", bytes.NewReader(reqBody))
	if err != nil {
		return nil, 0, fmt.Errorf("创建隧道请求失败: %w", err)
	}

	// 设置请求头
	signature := c.sign(method, path, string(body), timestamp, requestID)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Tunnel-API-Key", ep.APIKey)
	req.Header.Set("X-Tunnel-Signature", signature)
	req.Header.Set("X-Tunnel-Timestamp", fmt.Sprintf("%d", timestamp))
	req.Header.Set("X-Tunnel-Request-ID", requestID)

	// 发送请求
	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, 0, fmt.Errorf("隧道请求失败: %w", err)
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, 0, fmt.Errorf("读取隧道响应失败: %w", err)
	}

	// 检查 HTTP 状态码
	if resp.StatusCode != http.StatusOK {
		return nil, resp.StatusCode, fmt.Errorf("隧道返回错误: %d - %s", resp.StatusCode, string(respBody))
	}

	// 解析隧道响应
	var tunnelResp TunnelResponse
	if err := json.Unmarshal(respBody, &tunnelResp); err != nil {
		return nil, 0, fmt.Errorf("解析隧道响应失败: %w", err)
	}

	if tunnelResp.Error != "" {
		return nil, tunnelResp.StatusCode, fmt.Errorf("隧道错误: %s", tunnelResp.Error)
	}

	return []byte(tunnelResp.Body), tunnelResp.StatusCode, nil
}

// TestConnection 测试隧道连接
func (c *TunnelClient) TestConnection(ctx context.Context, provider string) (*TunnelTestResponse, error) {
	c.mu.RLock()
	endpoints := make([]TunnelEndpointInfo, len(c.endpoints))
	copy(endpoints, c.endpoints)
	c.mu.RUnlock()

	if len(endpoints) == 0 {
		return nil, fmt.Errorf("没有可用的隧道节点")
	}

	// 使用第一个节点测试
	ep := endpoints[0]
	return c.testEndpoint(ctx, ep, provider)
}

// TestAllEndpoints 测试所有隧道节点
func (c *TunnelClient) TestAllEndpoints(ctx context.Context, provider string) map[uint]*TunnelTestResponse {
	c.mu.RLock()
	endpoints := make([]TunnelEndpointInfo, len(c.endpoints))
	copy(endpoints, c.endpoints)
	c.mu.RUnlock()

	results := make(map[uint]*TunnelTestResponse)
	var wg sync.WaitGroup

	for _, ep := range endpoints {
		wg.Add(1)
		go func(endpoint TunnelEndpointInfo) {
			defer wg.Done()
			result, _ := c.testEndpoint(ctx, endpoint, provider)
			c.mu.Lock()
			results[endpoint.ID] = result
			c.mu.Unlock()
		}(ep)
	}

	wg.Wait()
	return results
}

// testEndpoint 测试单个节点
func (c *TunnelClient) testEndpoint(ctx context.Context, ep TunnelEndpointInfo, provider string) (*TunnelTestResponse, error) {
	start := time.Now()

	// 构建测试请求
	testReq := map[string]string{"provider": provider}
	reqBody, _ := json.Marshal(testReq)

	req, err := http.NewRequestWithContext(ctx, "POST", ep.Endpoint+"/test", bytes.NewReader(reqBody))
	if err != nil {
		return &TunnelTestResponse{
			Success: false,
			Latency: time.Since(start).Milliseconds(),
			Error:   err.Error(),
		}, err
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Tunnel-API-Key", ep.APIKey)

	resp, err := c.httpClient.Do(req)
	latency := time.Since(start).Milliseconds()

	if err != nil {
		return &TunnelTestResponse{
			Success: false,
			Latency: latency,
			Error:   err.Error(),
		}, err
	}
	defer resp.Body.Close()

	respBody, _ := io.ReadAll(resp.Body)

	var testResp TunnelTestResponse
	if err := json.Unmarshal(respBody, &testResp); err != nil {
		return &TunnelTestResponse{
			Success: false,
			Latency: latency,
			Error:   "解析响应失败",
		}, err
	}

	testResp.Latency = latency
	return &testResp, nil
}

// sign 生成 HMAC-SHA256 签名
func (c *TunnelClient) sign(method, path, body string, timestamp int64, requestID string) string {
	bodyHash := sha256.Sum256([]byte(body))
	content := fmt.Sprintf("%s|%s|%d|%s|%x", method, path, timestamp, requestID, bodyHash)
	mac := hmac.New(sha256.New, []byte(c.hmacSecret))
	mac.Write([]byte(content))
	return hex.EncodeToString(mac.Sum(nil))
}

// hasHealthyEndpoint 检查是否有健康的节点
func (c *TunnelClient) hasHealthyEndpoint(endpoints []TunnelEndpointInfo) bool {
	for _, ep := range endpoints {
		if ep.IsHealthy {
			return true
		}
	}
	return false
}

// markEndpointHealthy 标记节点为健康
func (c *TunnelClient) markEndpointHealthy(id uint) {
	c.mu.Lock()
	defer c.mu.Unlock()

	for i := range c.endpoints {
		if c.endpoints[i].ID == id {
			c.endpoints[i].IsHealthy = true
			c.endpoints[i].FailCount = 0
			break
		}
	}

	// 更新数据库
	db.DB.Model(&db.TunnelEndpoint{}).Where("id = ?", id).Updates(map[string]interface{}{
		"is_healthy":       true,
		"fail_count":       0,
		"last_check_at":    time.Now(),
		"last_check_error": "",
	})
}

// markEndpointFailed 标记节点失败
func (c *TunnelClient) markEndpointFailed(id uint) {
	c.mu.Lock()
	defer c.mu.Unlock()

	for i := range c.endpoints {
		if c.endpoints[i].ID == id {
			c.endpoints[i].FailCount++
			if c.endpoints[i].FailCount >= c.maxFailures {
				c.endpoints[i].IsHealthy = false
			}
			break
		}
	}

	// 更新数据库
	db.DB.Model(&db.TunnelEndpoint{}).Where("id = ?", id).Updates(map[string]interface{}{
		"fail_count":    db.DB.Raw("fail_count + 1"),
		"last_check_at": time.Now(),
	})

	// 检查是否需要标记为不健康
	var ep db.TunnelEndpoint
	db.DB.First(&ep, id)
	if ep.FailCount >= c.maxFailures {
		db.DB.Model(&db.TunnelEndpoint{}).Where("id = ?", id).Update("is_healthy", false)
	}
}

// GetEndpoints 获取当前节点列表
func (c *TunnelClient) GetEndpoints() []TunnelEndpointInfo {
	c.mu.RLock()
	defer c.mu.RUnlock()

	endpoints := make([]TunnelEndpointInfo, len(c.endpoints))
	copy(endpoints, c.endpoints)
	return endpoints
}

// RefreshEndpoints 刷新节点列表（从数据库重新加载）
func (c *TunnelClient) RefreshEndpoints(endpointIDs string) error {
	ids := parseEndpointIDs(endpointIDs)
	if len(ids) == 0 {
		return fmt.Errorf("无效的隧道节点 ID 列表")
	}

	var dbEndpoints []db.TunnelEndpoint
	if err := db.DB.Where("id IN ? AND is_enabled = ?", ids, true).Find(&dbEndpoints).Error; err != nil {
		return fmt.Errorf("查询隧道节点失败: %w", err)
	}

	endpoints := make([]TunnelEndpointInfo, len(dbEndpoints))
	for i, ep := range dbEndpoints {
		endpoints[i] = TunnelEndpointInfo{
			ID:        ep.ID,
			Name:      ep.Name,
			Endpoint:  ep.Endpoint,
			APIKey:    ep.APIKey,
			Priority:  ep.Priority,
			IsHealthy: ep.IsHealthy,
			FailCount: ep.FailCount,
		}
	}

	// 按优先级排序
	sort.Slice(endpoints, func(i, j int) bool {
		return endpoints[i].Priority > endpoints[j].Priority
	})

	c.mu.Lock()
	c.endpoints = endpoints
	c.mu.Unlock()

	return nil
}
