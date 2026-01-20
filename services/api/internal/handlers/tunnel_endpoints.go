package handlers

import (
	"context"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/ai"
	"github.com/yuni-ai/magic-book/internal/db"
	"gorm.io/gorm"
)

// TunnelEndpointHandler 隧道节点管理处理器
type TunnelEndpointHandler struct {
	db               *gorm.DB
	tunnelHMACSecret string
}

// NewTunnelEndpointHandler 创建隧道节点处理器
func NewTunnelEndpointHandler(database *gorm.DB, tunnelHMACSecret string) *TunnelEndpointHandler {
	return &TunnelEndpointHandler{
		db:               database,
		tunnelHMACSecret: tunnelHMACSecret,
	}
}

// ListTunnelEndpoints 获取所有隧道节点
// GET /api/admin/tunnel-endpoints
func (h *TunnelEndpointHandler) ListTunnelEndpoints(c *gin.Context) {
	var endpoints []db.TunnelEndpoint
	if err := h.db.Order("priority DESC, id ASC").Find(&endpoints).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "获取隧道节点列表失败"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"endpoints": endpoints})
}

// GetTunnelEndpoint 获取单个隧道节点
// GET /api/admin/tunnel-endpoints/:id
func (h *TunnelEndpointHandler) GetTunnelEndpoint(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的节点 ID"})
		return
	}

	var endpoint db.TunnelEndpoint
	if err := h.db.First(&endpoint, id).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "节点不存在"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "获取节点失败"})
		return
	}
	c.JSON(http.StatusOK, endpoint)
}

// CreateTunnelEndpointRequest 创建隧道节点请求
type CreateTunnelEndpointRequest struct {
	Name      string `json:"name" binding:"required"`
	Endpoint  string `json:"endpoint" binding:"required"`
	APIKey    string `json:"api_key" binding:"required"`
	Priority  int    `json:"priority"`
	IsEnabled bool   `json:"is_enabled"`
	Region    string `json:"region"`
}

// CreateTunnelEndpoint 创建隧道节点
// POST /api/admin/tunnel-endpoints
func (h *TunnelEndpointHandler) CreateTunnelEndpoint(c *gin.Context) {
	var req CreateTunnelEndpointRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的请求参数"})
		return
	}

	endpoint := db.TunnelEndpoint{
		Name:      req.Name,
		Endpoint:  req.Endpoint,
		APIKey:    req.APIKey,
		Priority:  req.Priority,
		IsEnabled: req.IsEnabled,
		Region:    req.Region,
		IsHealthy: true, // 新创建的节点默认健康
	}

	if err := h.db.Create(&endpoint).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建节点失败"})
		return
	}

	c.JSON(http.StatusCreated, endpoint)
}

// UpdateTunnelEndpointRequest 更新隧道节点请求
type UpdateTunnelEndpointRequest struct {
	Name      string `json:"name"`
	Endpoint  string `json:"endpoint"`
	APIKey    string `json:"api_key"`
	Priority  *int   `json:"priority"`
	IsEnabled *bool  `json:"is_enabled"`
	Region    string `json:"region"`
}

// UpdateTunnelEndpoint 更新隧道节点
// PUT /api/admin/tunnel-endpoints/:id
func (h *TunnelEndpointHandler) UpdateTunnelEndpoint(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的节点 ID"})
		return
	}

	var endpoint db.TunnelEndpoint
	if err := h.db.First(&endpoint, id).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "节点不存在"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "获取节点失败"})
		return
	}

	var req UpdateTunnelEndpointRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的请求参数"})
		return
	}

	// 构建更新字段
	updates := make(map[string]interface{})
	if req.Name != "" {
		updates["name"] = req.Name
	}
	if req.Endpoint != "" {
		updates["endpoint"] = req.Endpoint
	}
	if req.APIKey != "" {
		updates["api_key"] = req.APIKey
	}
	if req.Priority != nil {
		updates["priority"] = *req.Priority
	}
	if req.IsEnabled != nil {
		updates["is_enabled"] = *req.IsEnabled
	}
	if req.Region != "" {
		updates["region"] = req.Region
	}

	if len(updates) > 0 {
		if err := h.db.Model(&endpoint).Updates(updates).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "更新节点失败"})
			return
		}
	}

	// 重新查询返回
	h.db.First(&endpoint, id)
	c.JSON(http.StatusOK, endpoint)
}

// DeleteTunnelEndpoint 删除隧道节点
// DELETE /api/admin/tunnel-endpoints/:id
func (h *TunnelEndpointHandler) DeleteTunnelEndpoint(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的节点 ID"})
		return
	}

	result := h.db.Delete(&db.TunnelEndpoint{}, id)
	if result.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "删除节点失败"})
		return
	}
	if result.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "节点不存在"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "删除成功"})
}

// TestTunnelEndpointRequest 测试隧道节点请求
type TestTunnelEndpointRequest struct {
	Provider string `json:"provider"` // 可选，测试时使用的提供商
}

// TestTunnelEndpointResponse 测试隧道节点响应
type TestTunnelEndpointResponse struct {
	Success bool   `json:"success"`
	Latency int64  `json:"latency"` // 毫秒
	Error   string `json:"error,omitempty"`
}

// TestTunnelEndpoint 测试隧道节点连接
// POST /api/admin/tunnel-endpoints/:id/test
func (h *TunnelEndpointHandler) TestTunnelEndpoint(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的节点 ID"})
		return
	}

	var endpoint db.TunnelEndpoint
	if err := h.db.First(&endpoint, id).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "节点不存在"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "获取节点失败"})
		return
	}

	var req TestTunnelEndpointRequest
	c.ShouldBindJSON(&req) // 可选参数，不强制绑定

	provider := req.Provider
	if provider == "" {
		provider = "gemini" // 默认测试 gemini
	}

	// 创建单节点隧道客户端进行测试
	tunnelEndpoint := ai.TunnelEndpointInfo{
		ID:        endpoint.ID,
		Name:      endpoint.Name,
		Endpoint:  endpoint.Endpoint,
		APIKey:    endpoint.APIKey,
		Priority:  endpoint.Priority,
		IsHealthy: endpoint.IsHealthy,
		FailCount: endpoint.FailCount,
	}
	client := ai.NewTunnelClient(h.tunnelHMACSecret, []ai.TunnelEndpointInfo{tunnelEndpoint})

	ctx, cancel := context.WithTimeout(c.Request.Context(), 30*time.Second)
	defer cancel()

	result, err := client.TestConnection(ctx, provider)
	if err != nil {
		c.JSON(http.StatusOK, TestTunnelEndpointResponse{
			Success: false,
			Latency: 0,
			Error:   err.Error(),
		})
		return
	}

	// 更新数据库中的检查状态
	now := time.Now()
	checkError := ""
	if result.Error != "" {
		checkError = result.Error
	}
	h.db.Model(&endpoint).Updates(map[string]interface{}{
		"is_healthy":       result.Success,
		"last_check_at":    &now,
		"last_check_error": checkError,
		"fail_count":       0, // 手动测试成功后重置失败计数
	})

	c.JSON(http.StatusOK, TestTunnelEndpointResponse{
		Success: result.Success,
		Latency: result.Latency,
		Error:   result.Error,
	})
}

// BatchUpdateTunnelEndpointsRequest 批量更新隧道节点请求
type BatchUpdateTunnelEndpointsRequest struct {
	IDs       []uint `json:"ids" binding:"required"`
	IsEnabled *bool  `json:"is_enabled"`
}

// BatchUpdateTunnelEndpoints 批量更新隧道节点
// PUT /api/admin/tunnel-endpoints/batch
func (h *TunnelEndpointHandler) BatchUpdateTunnelEndpoints(c *gin.Context) {
	var req BatchUpdateTunnelEndpointsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的请求参数"})
		return
	}

	if len(req.IDs) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请选择要更新的节点"})
		return
	}

	updates := make(map[string]interface{})
	if req.IsEnabled != nil {
		updates["is_enabled"] = *req.IsEnabled
	}

	if len(updates) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "没有可更新的字段"})
		return
	}

	if err := h.db.Model(&db.TunnelEndpoint{}).Where("id IN ?", req.IDs).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "批量更新失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "批量更新成功", "updated_count": len(req.IDs)})
}
