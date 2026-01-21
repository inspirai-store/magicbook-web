package handlers

import (
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/ai"
	"github.com/yuni-ai/magic-book/internal/db"
	"gorm.io/gorm"
)

// ================== AI 提供商管理 ==================

// ProviderResponse 提供商响应
type ProviderResponse struct {
	ID                uint   `json:"id"`
	Name              string `json:"name"`
	DisplayName       string `json:"display_name"`
	HasAPIKey         bool   `json:"has_api_key"`
	APIKey            string `json:"api_key,omitempty"` // 返回完整 API Key 供前端显示
	APIBaseURL        string `json:"api_base_url"`
	IsEnabled         bool   `json:"is_enabled"`
	UseTunnel         bool   `json:"use_tunnel"`
	TunnelEndpointIDs string `json:"tunnel_endpoint_ids"`
	LastTestAt        string `json:"last_test_at,omitempty"`
	LastTestStatus    string `json:"last_test_status,omitempty"`
	LastTestError     string `json:"last_test_error,omitempty"`
}

// GetAIProviders 获取所有 AI 提供商配置
func GetAIProviders() gin.HandlerFunc {
	return func(c *gin.Context) {
		service := ai.GetService()
		providers, err := service.GetAllProviders(c.Request.Context())
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "获取提供商列表失败"})
			return
		}

		// 转换为响应格式
		result := make([]ProviderResponse, len(providers))
		for i, p := range providers {
			var lastTestAt string
			if p.LastTestAt != nil {
				lastTestAt = p.LastTestAt.Format("2006-01-02 15:04:05")
			}
			result[i] = ProviderResponse{
				ID:                p.ID,
				Name:              p.Name,
				DisplayName:       p.DisplayName,
				HasAPIKey:         p.HasAPIKey(),
				APIKey:            p.APIKey, // 返回完整 API Key
				APIBaseURL:        p.APIBaseURL,
				IsEnabled:         p.IsEnabled,
				UseTunnel:         p.UseTunnel,
				TunnelEndpointIDs: p.TunnelEndpointIDs,
				LastTestAt:        lastTestAt,
				LastTestStatus:    p.LastTestStatus,
				LastTestError:     p.LastTestError,
			}
		}

		c.JSON(http.StatusOK, gin.H{"providers": result})
	}
}

// UpdateProviderRequest 更新提供商请求
type UpdateProviderRequest struct {
	APIKey            string  `json:"api_key"`
	APIBaseURL        *string `json:"api_base_url"` // 使用指针：nil=不更新，""=清空(使用默认地址)
	IsEnabled         *bool   `json:"is_enabled"`
	UseTunnel         *bool   `json:"use_tunnel"`
	TunnelEndpointIDs string  `json:"tunnel_endpoint_ids"`
}

// UpdateAIProvider 更新 AI 提供商配置
func UpdateAIProvider() gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.ParseUint(idStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的 ID"})
			return
		}

		var req UpdateProviderRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		// 更新数据库
		updates := map[string]any{}
		if req.APIKey != "" {
			updates["api_key"] = req.APIKey
		}
		if req.APIBaseURL != nil {
			updates["api_base_url"] = *req.APIBaseURL // 允许设置为空字符串（使用默认地址）
		}
		if req.IsEnabled != nil {
			updates["is_enabled"] = *req.IsEnabled
		}
		if req.UseTunnel != nil {
			updates["use_tunnel"] = *req.UseTunnel
		}
		// TunnelEndpointIDs 允许设置为空字符串（清除配置）
		if req.TunnelEndpointIDs != "" || req.UseTunnel != nil {
			updates["tunnel_endpoint_ids"] = req.TunnelEndpointIDs
		}

		if len(updates) == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "没有要更新的字段"})
			return
		}

		if err := db.DB.Model(&db.AIProvider{}).Where("id = ?", id).Updates(updates).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "更新失败"})
			return
		}

		// 刷新 AI Service
		service := ai.GetService()
		if err := service.RefreshProviders(c.Request.Context()); err != nil {
			c.JSON(http.StatusOK, gin.H{
				"message": "配置已保存，但 AI Service 刷新失败",
				"warning": err.Error(),
			})
			return
		}

		c.JSON(http.StatusOK, gin.H{"message": "更新成功"})
	}
}

// ================== AI 场景配置管理 ==================

// SceneConfigResponse 场景配置响应
type SceneConfigResponse struct {
	ID           uint   `json:"id"`
	Scene        string `json:"scene"`
	SceneName    string `json:"scene_name"`
	ProviderID   uint   `json:"provider_id"`
	ProviderName string `json:"provider_name"`
	Model        string `json:"model"`
	IsDefault    bool   `json:"is_default"`
}

// 场景名称映射
var sceneNameMap = map[string]string{
	"text":  "文本生成",
	"image": "图像生成",
	"audio": "语音生成",
}

// GetAISceneConfigs 获取所有场景配置
func GetAISceneConfigs() gin.HandlerFunc {
	return func(c *gin.Context) {
		service := ai.GetService()
		configs, err := service.GetAllSceneConfigs(c.Request.Context())
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "获取场景配置失败"})
			return
		}

		result := make([]SceneConfigResponse, len(configs))
		for i, cfg := range configs {
			providerName := ""
			if cfg.Provider != nil {
				providerName = cfg.Provider.DisplayName
			}
			result[i] = SceneConfigResponse{
				ID:           cfg.ID,
				Scene:        cfg.Scene,
				SceneName:    sceneNameMap[cfg.Scene],
				ProviderID:   cfg.ProviderID,
				ProviderName: providerName,
				Model:        cfg.Model,
				IsDefault:    cfg.IsDefault,
			}
		}

		c.JSON(http.StatusOK, gin.H{"configs": result})
	}
}

// UpdateSceneConfigRequest 更新场景配置请求
type UpdateSceneConfigRequest struct {
	ProviderID uint   `json:"provider_id" binding:"required"`
	Model      string `json:"model" binding:"required"`
}

// UpdateAISceneConfig 更新场景配置
func UpdateAISceneConfig() gin.HandlerFunc {
	return func(c *gin.Context) {
		scene := c.Param("scene")
		if scene != "text" && scene != "image" && scene != "audio" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的场景类型"})
			return
		}

		var req UpdateSceneConfigRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		service := ai.GetService()
		if err := service.UpdateSceneConfig(c.Request.Context(), scene, req.ProviderID, req.Model); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "更新失败: " + err.Error()})
			return
		}

		c.JSON(http.StatusOK, gin.H{"message": "更新成功"})
	}
}

// ================== AI 连接测试 ==================

// TestAIRequest 测试 AI 请求
type TestAIRequest struct {
	ProviderID uint   `json:"provider_id"`
	Scene      string `json:"scene"`
}

// TestAIConnection 测试 AI 连接
func TestAIConnection() gin.HandlerFunc {
	return func(c *gin.Context) {
		var req TestAIRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		// 验证场景参数
		if req.Scene != "text" && req.Scene != "image" && req.Scene != "audio" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的场景类型，必须是 text、image 或 audio"})
			return
		}

		service := ai.GetService()

		// 根据场景执行不同的测试
		switch req.Scene {
		case "text":
			// 文本生成测试
			testReq := &ai.TextRequest{
				Prompt:    "Say 'Hello, I am working!' in Chinese and English.",
				MaxTokens: 100,
			}

			resp, err := service.GenerateText(c.Request.Context(), testReq)
			if err != nil {
				c.JSON(http.StatusOK, gin.H{
					"success": false,
					"scene":   "text",
					"error":   err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success":  true,
				"scene":    "text",
				"response": resp.Content,
			})

		case "image":
			// 图像生成测试
			testReq := &ai.ImageRequest{
				Prompt: "A simple red circle on white background",
				Size:   "256x256",
			}

			resp, err := service.GenerateImage(c.Request.Context(), testReq)
			if err != nil {
				c.JSON(http.StatusOK, gin.H{
					"success": false,
					"scene":   "image",
					"error":   err.Error(),
				})
				return
			}

			// 必须返回实际图像数据，不做任何 mock
			if resp.ImageBase64 == "" {
				c.JSON(http.StatusOK, gin.H{
					"success": false,
					"scene":   "image",
					"error":   "图像生成失败：API 未返回图像数据",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success":         true,
				"scene":           "image",
				"image_base64":    resp.ImageBase64,
				"image_mime_type": resp.MimeType,
			})

		case "audio":
			// 语音合成测试
			testReq := &ai.AudioRequest{
				Text:     "测试成功",
				Language: "zh-CN",
			}

			resp, err := service.GenerateAudio(c.Request.Context(), testReq)
			if err != nil {
				c.JSON(http.StatusOK, gin.H{
					"success": false,
					"scene":   "audio",
					"error":   err.Error(),
				})
				return
			}

			// 必须返回实际音频数据，不做任何 mock
			if resp.AudioBase64 == "" {
				c.JSON(http.StatusOK, gin.H{
					"success": false,
					"scene":   "audio",
					"error":   "语音合成失败：API 未返回音频数据",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success":         true,
				"scene":           "audio",
				"audio_base64":    resp.AudioBase64,
				"audio_mime_type": resp.MimeType,
				"duration":        resp.Duration,
			})

		default:
			c.JSON(http.StatusBadRequest, gin.H{"error": "不支持的场景类型"})
		}
	}
}

// ================== 可用模型列表 ==================

// ModelInfo 模型信息（前端响应格式）
type ModelInfo struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Scene       string `json:"scene"`
	ProviderID  uint   `json:"provider_id,omitempty"`
}

// GetAvailableModels 获取可用模型列表（从数据库获取，若无则返回默认列表）
func GetAvailableModels() gin.HandlerFunc {
	return func(c *gin.Context) {
		providerIDStr := c.Query("provider_id")
		scene := c.Query("scene")

		// 从数据库获取模型列表
		query := db.DB.Model(&db.AIModel{}).Where("is_available = ?", true)
		if providerIDStr != "" {
			providerID, _ := strconv.ParseUint(providerIDStr, 10, 32)
			if providerID > 0 {
				query = query.Where("provider_id = ?", providerID)
			}
		}
		if scene != "" {
			query = query.Where("scene = ?", scene)
		}

		var dbModels []db.AIModel
		if err := query.Find(&dbModels).Error; err == nil && len(dbModels) > 0 {
			// 数据库有数据，直接返回
			models := make([]ModelInfo, len(dbModels))
			for i, m := range dbModels {
				models[i] = ModelInfo{
					ID:          m.ModelID,
					Name:        m.DisplayName,
					Description: m.Description,
					Scene:       m.Scene,
					ProviderID:  m.ProviderID,
				}
			}
			c.JSON(http.StatusOK, gin.H{"models": models, "from_db": true})
			return
		}

		// 数据库无数据，返回默认列表（兼容旧逻辑）
		models := getDefaultModels(scene)
		c.JSON(http.StatusOK, gin.H{"models": models, "from_db": false})
	}
}

// getDefaultModels 获取默认模型列表（兼容旧逻辑）
func getDefaultModels(scene string) []ModelInfo {
	allModels := []ModelInfo{
		// Gemini 模型
		{ID: "gemini-2.0-flash", Name: "Gemini 2.0 Flash", Description: "快速响应，适合大多数任务", Scene: "text"},
		{ID: "gemini-1.5-pro", Name: "Gemini 1.5 Pro", Description: "最强大的模型，复杂任务", Scene: "text"},
		{ID: "gemini-2.0-flash-preview-image-generation", Name: "Gemini Image", Description: "图像生成", Scene: "image"},
		{ID: "gemini-2.5-flash-preview-tts", Name: "Gemini TTS", Description: "语音合成", Scene: "audio"},
		// OpenAI 模型
		{ID: "gpt-4o", Name: "GPT-4o", Description: "最新多模态模型", Scene: "text"},
		{ID: "gpt-4o-mini", Name: "GPT-4o Mini", Description: "快速经济的模型", Scene: "text"},
		{ID: "dall-e-3", Name: "DALL-E 3", Description: "高质量图像生成", Scene: "image"},
		{ID: "tts-1", Name: "TTS-1", Description: "语音合成", Scene: "audio"},
		// Claude 模型
		{ID: "claude-sonnet-4-20250514", Name: "Claude Sonnet 4", Description: "平衡性能与成本", Scene: "text"},
		{ID: "claude-opus-4-20250514", Name: "Claude Opus 4", Description: "最强大的 Claude 模型", Scene: "text"},
		// DeepSeek 模型
		{ID: "deepseek-chat", Name: "DeepSeek Chat", Description: "通用对话模型", Scene: "text"},
		{ID: "deepseek-coder", Name: "DeepSeek Coder", Description: "代码生成专用", Scene: "text"},
	}

	if scene == "" {
		return allModels
	}

	filtered := []ModelInfo{}
	for _, m := range allModels {
		if m.Scene == scene {
			filtered = append(filtered, m)
		}
	}
	return filtered
}

// SyncProviderModels 同步提供商模型列表（增量同步，不删除旧数据）
func SyncProviderModels() gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		providerID, err := strconv.ParseUint(idStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的提供商 ID"})
			return
		}

		// 获取提供商信息
		var provider db.AIProvider
		if err := db.DB.First(&provider, providerID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "提供商不存在"})
			return
		}

		if provider.APIKey == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请先配置 API Key"})
			return
		}

		// 检查是否使用隧道
		var tunnelClient *ai.TunnelClient
		if provider.UseTunnel && provider.TunnelEndpointIDs != "" {
			hmacSecret := ai.GetService().GetTunnelHMACSecret()
			if hmacSecret != "" {
				tunnelClient, _ = ai.NewTunnelClientFromDB(hmacSecret, provider.TunnelEndpointIDs)
			}
		}

		// 根据提供商类型调用对应的 ListModels API
		var models []ai.ModelInfo
		switch provider.Name {
		case db.AIProviderGemini:
			var geminiProvider *ai.GeminiProvider
			if tunnelClient != nil {
				geminiProvider = ai.NewGeminiProviderWithTunnel(provider.APIKey, provider.APIBaseURL, tunnelClient)
			} else {
				geminiProvider = ai.NewGeminiProvider(provider.APIKey, provider.APIBaseURL)
			}
			models, err = geminiProvider.ListModels(c.Request.Context())
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "同步失败: " + err.Error()})
				return
			}
		case db.AIProviderOpenAI:
			var openaiProvider *ai.OpenAIProvider
			if tunnelClient != nil {
				openaiProvider = ai.NewOpenAIProviderWithTunnel(provider.APIKey, provider.APIBaseURL, tunnelClient)
			} else {
				openaiProvider = ai.NewOpenAIProvider(provider.APIKey, provider.APIBaseURL)
			}
			models, err = openaiProvider.ListModels(c.Request.Context())
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "同步失败: " + err.Error()})
				return
			}
		case db.AIProviderQwen:
			var qwenProvider *ai.QwenProvider
			if tunnelClient != nil {
				qwenProvider = ai.NewQwenProvider(provider.APIKey, provider.APIBaseURL, tunnelClient)
			} else {
				qwenProvider = ai.NewQwenProvider(provider.APIKey, provider.APIBaseURL, nil)
			}
			models, err = qwenProvider.ListModels(c.Request.Context())
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "同步失败: " + err.Error()})
				return
			}
		default:
			c.JSON(http.StatusBadRequest, gin.H{"error": "暂不支持该提供商的模型同步"})
			return
		}

		// 获取已存在的模型记录（用于增量同步）
		var existingModels []db.AIModel
		db.DB.Where("provider_id = ?", providerID).Find(&existingModels)

		// 构建已存在模型的索引（key: model_id + scene）
		existingMap := make(map[string]bool)
		for _, m := range existingModels {
			key := m.ModelID + ":" + m.Scene
			existingMap[key] = true
		}

		// 增量添加新模型（同步的模型默认未激活）
		allScenes := []string{"text", "image", "audio"}
		newModels := make([]db.AIModel, 0)
		newCount := 0
		for _, m := range models {
			for _, scene := range allScenes {
				key := m.ModelID + ":" + scene
				if !existingMap[key] {
					newModels = append(newModels, db.AIModel{
						ProviderID:  uint(providerID),
						ModelID:     m.ModelID,
						DisplayName: m.DisplayName,
						Description: m.Description,
						Scene:       scene,
						InputLimit:  m.InputLimit,
						OutputLimit: m.OutputLimit,
						IsAvailable: false, // 同步的模型默认未激活
						IsSynced:    true,  // 标记为 API 同步
					})
				}
			}
			// 检查是否有任一场景是新增的
			for _, scene := range allScenes {
				key := m.ModelID + ":" + scene
				if !existingMap[key] {
					newCount++
					break
				}
			}
		}

		if len(newModels) > 0 {
			if err := db.DB.Create(&newModels).Error; err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "保存模型失败"})
				return
			}
		}

		c.JSON(http.StatusOK, gin.H{
			"message":        "同步成功",
			"total_count":    len(models),
			"new_count":      newCount,
			"existing_count": len(models) - newCount,
			"models":         models,
		})
	}
}

// GetProviderModels 获取指定提供商的模型列表
// 支持参数：scene=text|image|audio, status=all|active|inactive（默认 all）
func GetProviderModels() gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		providerID, err := strconv.ParseUint(idStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的提供商 ID"})
			return
		}
		scene := c.Query("scene")
		status := c.Query("status") // all, active, inactive

		query := db.DB.Where("provider_id = ?", providerID)

		// 状态筛选
		switch status {
		case "active":
			query = query.Where("is_available = ?", true)
		case "inactive":
			query = query.Where("is_available = ?", false)
			// "all" 或空值返回所有
		}

		if scene != "" {
			query = query.Where("scene = ?", scene)
		}

		var models []db.AIModel
		if err := query.Order("is_available DESC, model_id ASC").Find(&models).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "获取模型列表失败"})
			return
		}

		c.JSON(http.StatusOK, gin.H{"models": models})
	}
}

// ================== Provider 连接测试 ==================

// TestProviderConnectionRequest 测试 Provider 连接请求
type TestProviderConnectionRequest struct {
	TestType string `json:"test_type"` // direct（直连）、tunnel（隧道）、all（全部）
}

// TestProviderConnectionResponse 测试 Provider 连接响应
type TestProviderConnectionResponse struct {
	DirectTest *ConnectionTestResult `json:"direct_test,omitempty"`
	TunnelTest *ConnectionTestResult `json:"tunnel_test,omitempty"`
}

// ConnectionTestResult 连接测试结果
type ConnectionTestResult struct {
	Success bool   `json:"success"`
	Latency int64  `json:"latency"` // 毫秒
	Error   string `json:"error,omitempty"`
}

// TestProviderConnectionHandler 测试 Provider 连接处理器
type TestProviderConnectionHandler struct {
	db               *gorm.DB
	tunnelHMACSecret string
}

// NewTestProviderConnectionHandler 创建测试 Provider 连接处理器
func NewTestProviderConnectionHandler(database *gorm.DB, tunnelHMACSecret string) *TestProviderConnectionHandler {
	return &TestProviderConnectionHandler{
		db:               database,
		tunnelHMACSecret: tunnelHMACSecret,
	}
}

// TestProviderConnection 测试 Provider 连接
// POST /api/admin/ai/providers/:id/test-connection
func (h *TestProviderConnectionHandler) TestProviderConnection(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的 ID"})
		return
	}

	var provider db.AIProvider
	if err := h.db.First(&provider, id).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "提供商不存在"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "获取提供商失败"})
		return
	}

	if provider.APIKey == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请先配置 API Key"})
		return
	}

	var req TestProviderConnectionRequest
	c.ShouldBindJSON(&req) // 可选参数

	testType := req.TestType
	if testType == "" {
		testType = "all" // 默认测试全部
	}

	response := TestProviderConnectionResponse{}
	now := time.Now()

	// 测试直连
	if testType == "direct" || testType == "all" {
		result := h.testDirectConnection(c, &provider)
		response.DirectTest = result
	}

	// 测试隧道
	if (testType == "tunnel" || testType == "all") && provider.UseTunnel && provider.TunnelEndpointIDs != "" {
		result := h.testTunnelConnection(c, &provider)
		response.TunnelTest = result
	}

	// 更新测试状态
	testStatus := "success"
	testError := ""
	if response.DirectTest != nil && !response.DirectTest.Success {
		testStatus = "failed"
		testError = response.DirectTest.Error
	}
	if response.TunnelTest != nil && !response.TunnelTest.Success {
		testStatus = "failed"
		if testError != "" {
			testError += "; "
		}
		testError += "隧道: " + response.TunnelTest.Error
	}

	h.db.Model(&provider).Updates(map[string]any{
		"last_test_at":     &now,
		"last_test_status": testStatus,
		"last_test_error":  testError,
	})

	c.JSON(http.StatusOK, response)
}

// testDirectConnection 测试直连
func (h *TestProviderConnectionHandler) testDirectConnection(c *gin.Context, provider *db.AIProvider) *ConnectionTestResult {
	start := time.Now()

	var err error
	switch provider.Name {
	case db.AIProviderGemini:
		p := ai.NewGeminiProvider(provider.APIKey, provider.APIBaseURL)
		_, err = p.ListModels(c.Request.Context())
	case db.AIProviderOpenAI:
		p := ai.NewOpenAIProvider(provider.APIKey, provider.APIBaseURL)
		_, err = p.ListModels(c.Request.Context())
	default:
		return &ConnectionTestResult{
			Success: false,
			Latency: time.Since(start).Milliseconds(),
			Error:   "暂不支持该提供商的连接测试",
		}
	}

	latency := time.Since(start).Milliseconds()
	if err != nil {
		return &ConnectionTestResult{
			Success: false,
			Latency: latency,
			Error:   err.Error(),
		}
	}

	return &ConnectionTestResult{
		Success: true,
		Latency: latency,
	}
}

// testTunnelConnection 测试隧道连接
func (h *TestProviderConnectionHandler) testTunnelConnection(c *gin.Context, provider *db.AIProvider) *ConnectionTestResult {
	start := time.Now()

	if h.tunnelHMACSecret == "" {
		return &ConnectionTestResult{
			Success: false,
			Latency: time.Since(start).Milliseconds(),
			Error:   "隧道 HMAC 密钥未配置",
		}
	}

	tunnelClient, err := ai.NewTunnelClientFromDB(h.tunnelHMACSecret, provider.TunnelEndpointIDs)
	if err != nil {
		return &ConnectionTestResult{
			Success: false,
			Latency: time.Since(start).Milliseconds(),
			Error:   "创建隧道客户端失败: " + err.Error(),
		}
	}

	result, err := tunnelClient.TestConnection(c.Request.Context(), provider.Name)
	latency := time.Since(start).Milliseconds()
	if err != nil {
		return &ConnectionTestResult{
			Success: false,
			Latency: latency,
			Error:   err.Error(),
		}
	}

	return &ConnectionTestResult{
		Success: result.Success,
		Latency: result.Latency,
		Error:   result.Error,
	}
}

// ================== 模型管理接口 ==================

// AddModelRequest 手动添加模型请求
type AddModelRequest struct {
	ModelID     string `json:"model_id" binding:"required"`
	DisplayName string `json:"display_name"`
	Description string `json:"description"`
	Scene       string `json:"scene"` // text, image, audio；不传则添加到所有场景
}

// AddProviderModel 手动添加模型
// POST /api/admin/ai/providers/:id/models
func AddProviderModel() gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		providerID, err := strconv.ParseUint(idStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的提供商 ID"})
			return
		}

		// 检查提供商是否存在
		var provider db.AIProvider
		if err := db.DB.First(&provider, providerID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "提供商不存在"})
			return
		}

		var req AddModelRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		displayName := req.DisplayName
		if displayName == "" {
			displayName = req.ModelID
		}

		// 确定要添加的场景
		scenes := []string{}
		if req.Scene != "" {
			if req.Scene != "text" && req.Scene != "image" && req.Scene != "audio" {
				c.JSON(http.StatusBadRequest, gin.H{"error": "无效的场景类型"})
				return
			}
			scenes = []string{req.Scene}
		} else {
			// 不指定场景则添加到所有场景
			scenes = []string{"text", "image", "audio"}
		}

		// 检查模型是否已存在（按 provider_id + model_id + scene 判断）
		var existingCount int64
		db.DB.Model(&db.AIModel{}).Where("provider_id = ? AND model_id = ? AND scene IN ?", providerID, req.ModelID, scenes).Count(&existingCount)
		if existingCount > 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "模型已存在"})
			return
		}

		// 创建模型记录（手动添加的模型默认激活）
		models := make([]db.AIModel, 0, len(scenes))
		for _, scene := range scenes {
			models = append(models, db.AIModel{
				ProviderID:  uint(providerID),
				ModelID:     req.ModelID,
				DisplayName: displayName,
				Description: req.Description,
				Scene:       scene,
				IsAvailable: true,  // 手动添加默认激活
				IsSynced:    false, // 手动添加
			})
		}

		if err := db.DB.Create(&models).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "创建失败"})
			return
		}

		c.JSON(http.StatusOK, gin.H{
			"message": "添加成功",
			"models":  models,
		})
	}
}

// ToggleModelRequest 切换模型激活状态请求
type ToggleModelRequest struct {
	IsAvailable bool   `json:"is_available"`
	Scene       string `json:"scene"` // 可选，指定场景；不传则切换所有场景
}

// ToggleProviderModel 切换模型激活状态
// PUT /api/admin/ai/providers/:id/models/:model_id/toggle
func ToggleProviderModel() gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		providerID, err := strconv.ParseUint(idStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的提供商 ID"})
			return
		}

		modelID := c.Param("model_id")
		if modelID == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "模型 ID 不能为空"})
			return
		}

		var req ToggleModelRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		// 构建查询条件
		query := db.DB.Model(&db.AIModel{}).Where("provider_id = ? AND model_id = ?", providerID, modelID)
		if req.Scene != "" {
			if req.Scene != "text" && req.Scene != "image" && req.Scene != "audio" {
				c.JSON(http.StatusBadRequest, gin.H{"error": "无效的场景类型"})
				return
			}
			query = query.Where("scene = ?", req.Scene)
		}

		// 更新激活状态
		result := query.Update("is_available", req.IsAvailable)
		if result.Error != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "更新失败"})
			return
		}

		if result.RowsAffected == 0 {
			c.JSON(http.StatusNotFound, gin.H{"error": "模型不存在"})
			return
		}

		c.JSON(http.StatusOK, gin.H{
			"message":       "更新成功",
			"rows_affected": result.RowsAffected,
		})
	}
}

// DeleteProviderModel 删除模型
// DELETE /api/admin/ai/providers/:id/models/:model_id
func DeleteProviderModel() gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		providerID, err := strconv.ParseUint(idStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的提供商 ID"})
			return
		}

		modelID := c.Param("model_id")
		if modelID == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "模型 ID 不能为空"})
			return
		}

		scene := c.Query("scene") // 可选，指定场景；不传则删除所有场景

		// 构建查询条件
		query := db.DB.Where("provider_id = ? AND model_id = ?", providerID, modelID)
		if scene != "" {
			if scene != "text" && scene != "image" && scene != "audio" {
				c.JSON(http.StatusBadRequest, gin.H{"error": "无效的场景类型"})
				return
			}
			query = query.Where("scene = ?", scene)
		}

		// 删除模型
		result := query.Delete(&db.AIModel{})
		if result.Error != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "删除失败"})
			return
		}

		if result.RowsAffected == 0 {
			c.JSON(http.StatusNotFound, gin.H{"error": "模型不存在"})
			return
		}

		c.JSON(http.StatusOK, gin.H{
			"message":       "删除成功",
			"rows_affected": result.RowsAffected,
		})
	}
}
