package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/ai"
	"github.com/yuni-ai/magic-book/internal/db"
)

// ================== AI 提供商管理 ==================

// ProviderResponse 提供商响应（隐藏 API Key 具体值）
type ProviderResponse struct {
	ID          uint   `json:"id"`
	Name        string `json:"name"`
	DisplayName string `json:"display_name"`
	HasAPIKey   bool   `json:"has_api_key"`
	APIBaseURL  string `json:"api_base_url"`
	IsEnabled   bool   `json:"is_enabled"`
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

		// 转换为响应格式（隐藏 API Key）
		result := make([]ProviderResponse, len(providers))
		for i, p := range providers {
			result[i] = ProviderResponse{
				ID:          p.ID,
				Name:        p.Name,
				DisplayName: p.DisplayName,
				HasAPIKey:   p.HasAPIKey(),
				APIBaseURL:  p.APIBaseURL,
				IsEnabled:   p.IsEnabled,
			}
		}

		c.JSON(http.StatusOK, gin.H{"providers": result})
	}
}

// UpdateProviderRequest 更新提供商请求
type UpdateProviderRequest struct {
	APIKey     string `json:"api_key"`
	APIBaseURL string `json:"api_base_url"`
	IsEnabled  *bool  `json:"is_enabled"`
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
		updates := map[string]interface{}{}
		if req.APIKey != "" {
			updates["api_key"] = req.APIKey
		}
		if req.APIBaseURL != "" {
			updates["api_base_url"] = req.APIBaseURL
		}
		if req.IsEnabled != nil {
			updates["is_enabled"] = *req.IsEnabled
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

		service := ai.GetService()

		// 简单的文本生成测试
		testReq := &ai.TextRequest{
			Prompt:    "Say 'Hello, I am working!' in Chinese and English.",
			MaxTokens: 100,
		}

		resp, err := service.GenerateText(c.Request.Context(), testReq)
		if err != nil {
			c.JSON(http.StatusOK, gin.H{
				"success": false,
				"error":   err.Error(),
			})
			return
		}

		c.JSON(http.StatusOK, gin.H{
			"success":  true,
			"response": resp.Content,
		})
	}
}

// ================== 可用模型列表 ==================

// ModelInfo 模型信息
type ModelInfo struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Scene       string `json:"scene"`
}

// GetAvailableModels 获取可用模型列表
func GetAvailableModels() gin.HandlerFunc {
	return func(c *gin.Context) {
		providerName := c.Query("provider")
		scene := c.Query("scene")

		models := []ModelInfo{}

		// Gemini 模型
		if providerName == "" || providerName == "gemini" {
			geminiModels := []ModelInfo{
				{ID: "gemini-2.0-flash", Name: "Gemini 2.0 Flash", Description: "快速响应，适合大多数任务", Scene: "text"},
				{ID: "gemini-2.5-pro-preview-06-05", Name: "Gemini 2.5 Pro", Description: "最强大的模型，复杂任务", Scene: "text"},
				{ID: "gemini-2.0-flash-preview-image-generation", Name: "Gemini Image", Description: "图像生成", Scene: "image"},
				{ID: "gemini-2.5-flash-preview-tts", Name: "Gemini TTS", Description: "语音合成", Scene: "audio"},
			}
			
			for _, m := range geminiModels {
				if scene == "" || m.Scene == scene {
					models = append(models, m)
				}
			}
		}

		// OpenAI 模型（预留）
		if providerName == "" || providerName == "openai" {
			openaiModels := []ModelInfo{
				{ID: "gpt-4o", Name: "GPT-4o", Description: "最新多模态模型", Scene: "text"},
				{ID: "gpt-4o-mini", Name: "GPT-4o Mini", Description: "快速经济的模型", Scene: "text"},
				{ID: "dall-e-3", Name: "DALL-E 3", Description: "高质量图像生成", Scene: "image"},
				{ID: "tts-1", Name: "TTS-1", Description: "语音合成", Scene: "audio"},
			}
			
			for _, m := range openaiModels {
				if scene == "" || m.Scene == scene {
					models = append(models, m)
				}
			}
		}

		// Claude 模型（预留）
		if providerName == "" || providerName == "claude" {
			claudeModels := []ModelInfo{
				{ID: "claude-sonnet-4-20250514", Name: "Claude Sonnet 4", Description: "平衡性能与成本", Scene: "text"},
				{ID: "claude-opus-4-20250514", Name: "Claude Opus 4", Description: "最强大的 Claude 模型", Scene: "text"},
			}
			
			for _, m := range claudeModels {
				if scene == "" || m.Scene == scene {
					models = append(models, m)
				}
			}
		}

		// DeepSeek 模型（预留）
		if providerName == "" || providerName == "deepseek" {
			deepseekModels := []ModelInfo{
				{ID: "deepseek-chat", Name: "DeepSeek Chat", Description: "通用对话模型", Scene: "text"},
				{ID: "deepseek-coder", Name: "DeepSeek Coder", Description: "代码生成专用", Scene: "text"},
			}
			
			for _, m := range deepseekModels {
				if scene == "" || m.Scene == scene {
					models = append(models, m)
				}
			}
		}

		c.JSON(http.StatusOK, gin.H{"models": models})
	}
}

