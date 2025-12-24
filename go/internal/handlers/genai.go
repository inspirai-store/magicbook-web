package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"os"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/ai"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
)

// GenAIRequest GenAI 代理请求（保留兼容旧接口）
type GenAIRequest struct {
	Model    string                 `json:"model" binding:"required"`
	Contents interface{}            `json:"contents" binding:"required"`
	Config   map[string]interface{} `json:"config"`
}

// AdminGenBookRequest 管理后台「一键生成绘本」表单请求
type AdminGenBookRequest struct {
	Age           string `json:"age"`
	Theme         string `json:"theme"`
	Interests     string `json:"interests"`
	ArtStyle      string `json:"art_style"`
	PageCount     string `json:"page_count"`
	StoryType     string `json:"story_type"`
	EmotionTone   string `json:"emotion_tone"`
	EduTheme      string `json:"edu_theme"`
	CharacterType string `json:"character_type"`
	SceneSetting  string `json:"scene_setting"`
}

// GenBookResponse 生成绘本响应
type GenBookResponse struct {
	Book struct {
		Title    string         `json:"title"`
		Theme    string         `json:"theme"`
		ArtStyle string         `json:"art_style"`
		Pages    []ai.StoryPage `json:"pages"`
	} `json:"book"`
}

// GenAIProxy GenAI 代理（鉴权、限流、真实 AI 调用）
func GenAIProxy(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		// 获取用户 ID（JWT 中）
		userID, exists := c.Get("user_id")
		if !exists {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
			return
		}

		// 限流检查（每用户每分钟 10 次）
		userIDFloat := userID.(float64)
		userIDStr := strconv.FormatInt(int64(userIDFloat), 10)
		rateLimitKey := "rate_limit:genai:" + userIDStr
		ctx := context.Background()
		count, err := db.RDB.Incr(ctx, rateLimitKey).Result()
		if err == nil {
			if count == 1 {
				db.RDB.Expire(ctx, rateLimitKey, time.Minute)
			}
			if count > 10 {
				c.JSON(http.StatusTooManyRequests, gin.H{"error": "请求过于频繁，请稍后再试"})
				return
			}
		}

		// 读取原始 body（避免 gin 绑定一次后无法再次解析）
		raw, _ := c.GetRawData()
		c.Request.Body = io.NopCloser(bytes.NewBuffer(raw))

		// 先尝试解析为"代理请求"（model/contents）
		var req GenAIRequest
		_ = json.Unmarshal(raw, &req)

		// 如果不是代理请求，则走管理后台绘本生成逻辑
		if req.Model == "" || req.Contents == nil {
			handleBookGeneration(c, raw)
			return
		}

		// 代理请求：转发到 AI Service
		handleProxyRequest(c, cfg, &req)
	}
}

// handleBookGeneration 处理绘本生成请求
func handleBookGeneration(c *gin.Context, raw []byte) {
	var form AdminGenBookRequest
	if err := json.Unmarshal(raw, &form); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求格式错误"})
		return
	}

	if form.Theme == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请填写故事主题"})
		return
	}

	// 获取 AI Service
	service := ai.GetService()

	// 构建故事生成请求
	storyReq := &ai.StoryRequest{
		Age:           form.Age,
		Theme:         form.Theme,
		Interests:     form.Interests,
		ArtStyle:      form.ArtStyle,
		PageCount:     form.PageCount,
		StoryType:     form.StoryType,
		EmotionTone:   form.EmotionTone,
		EduTheme:      form.EduTheme,
		CharacterType: form.CharacterType,
		SceneSetting:  form.SceneSetting,
	}

	// 调用 AI 生成故事
	ctx := c.Request.Context()
	story, err := service.GenerateStory(ctx, storyReq)
	if err != nil {
		log.Printf("AI 生成故事失败: %v", err)

		// 仅在 development 环境下降级为 mock 数据
		// test/uat/production 环境直接返回错误
		env := os.Getenv("ENV")
		if env != "" && env != "development" {
			c.JSON(http.StatusInternalServerError, gin.H{
				"error": "AI 生成失败: " + err.Error(),
			})
			return
		}

		// development 环境：降级为 mock 数据
		c.JSON(http.StatusOK, gin.H{
			"book": gin.H{
				"title":     form.Theme + "的奇妙故事",
				"theme":     form.Theme,
				"art_style": form.ArtStyle,
				"pages":     []any{},
			},
			"error":   err.Error(),
			"is_mock": true,
		})
		return
	}

	// 返回生成结果
	c.JSON(http.StatusOK, gin.H{
		"book": gin.H{
			"title":        story.Title,
			"summary":      story.Summary,
			"coverPrompt":  story.CoverPrompt,
			"theme":        form.Theme,
			"art_style":    form.ArtStyle,
			"pages":        story.Pages,
		},
	})
}

// handleProxyRequest 处理代理请求（保留兼容旧接口）
func handleProxyRequest(c *gin.Context, cfg *config.Config, req *GenAIRequest) {
	// 优先使用数据库中的 API Key
	service := ai.GetService()
	providers, err := service.GetAllProviders(c.Request.Context())

	apiKey := ""
	for _, p := range providers {
		if p.Name == db.AIProviderGemini && p.APIKey != "" {
			apiKey = p.APIKey
			break
		}
	}

	// 回退到环境变量配置
	if apiKey == "" {
		apiKey = cfg.GenAIKey
	}

	if apiKey == "" {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "GenAI API Key 未配置，请在管理后台设置"})
		return
	}

	// 构建代理请求（调用 Google GenAI API）
	genaiURL := "https://generativelanguage.googleapis.com/v1beta/models/" + req.Model + ":generateContent"

	payload := map[string]interface{}{
		"contents": req.Contents,
	}
	if req.Config != nil {
		for k, v := range req.Config {
			payload[k] = v
		}
	}

	payloadBytes, _ := json.Marshal(payload)
	proxyReq, _ := http.NewRequest("POST", genaiURL+"?key="+apiKey, bytes.NewReader(payloadBytes))
	proxyReq.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 120 * time.Second}
	resp, err := client.Do(proxyReq)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "调用 GenAI 失败: " + err.Error()})
		return
	}
	defer resp.Body.Close()

	// 转发响应
	body, _ := io.ReadAll(resp.Body)
	c.Data(resp.StatusCode, "application/json", body)
}

// ================== 图像生成接口 ==================

// GenImageRequest 图像生成请求
type GenImageRequest struct {
	Prompt      string `json:"prompt" binding:"required"`
	Style       string `json:"style"`
	AspectRatio string `json:"aspect_ratio"`
}

// GenerateImage 生成图像
func GenerateImage(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req GenImageRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		service := ai.GetService()
		imageReq := &ai.ImageRequest{
			Prompt: req.Prompt,
			Style:  req.Style,
		}
		if req.AspectRatio != "" {
			imageReq.AspectRatio = req.AspectRatio
		}

		resp, err := service.GenerateImage(c.Request.Context(), imageReq)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		c.JSON(http.StatusOK, gin.H{
			"image_base64": resp.ImageBase64,
			"mime_type":    resp.MimeType,
		})
	}
}

// ================== 语音生成接口 ==================

// GenAudioRequest 语音生成请求
type GenAudioRequest struct {
	Text     string `json:"text" binding:"required"`
	Voice    string `json:"voice"`
	Language string `json:"language"`
}

// GenerateAudio 生成语音
func GenerateAudio(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req GenAudioRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		service := ai.GetService()
		audioReq := &ai.AudioRequest{
			Text:     req.Text,
			Voice:    req.Voice,
			Language: req.Language,
		}

		resp, err := service.GenerateAudio(c.Request.Context(), audioReq)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		c.JSON(http.StatusOK, gin.H{
			"audio_base64": resp.AudioBase64,
			"mime_type":    resp.MimeType,
		})
	}
}
