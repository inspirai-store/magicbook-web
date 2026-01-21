package ai

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"time"
)

// GeminiProvider Google Gemini AI 提供商实现
type GeminiProvider struct {
	apiKey       string
	baseURL      string
	httpClient   *http.Client
	tunnelClient *TunnelClient // 隧道客户端（可选）
	useTunnel    bool          // 是否使用隧道
}

// NewGeminiProvider 创建 Gemini Provider 实例
func NewGeminiProvider(apiKey, baseURL string) *GeminiProvider {
	if baseURL == "" {
		baseURL = "https://generativelanguage.googleapis.com/v1beta"
	}
	return &GeminiProvider{
		apiKey:  apiKey,
		baseURL: baseURL,
		httpClient: &http.Client{
			Timeout: 120 * time.Second, // AI 生成可能需要较长时间
		},
	}
}

// NewGeminiProviderWithTunnel 创建带隧道的 Gemini Provider 实例
func NewGeminiProviderWithTunnel(apiKey, baseURL string, tunnelClient *TunnelClient) *GeminiProvider {
	p := NewGeminiProvider(apiKey, baseURL)
	p.tunnelClient = tunnelClient
	p.useTunnel = true
	return p
}

// Name 返回提供商名称
func (p *GeminiProvider) Name() ProviderName {
	return ProviderGemini
}

// Supports 检查是否支持某场景
func (p *GeminiProvider) Supports(scene Scene) bool {
	// Gemini 支持所有三种场景
	return scene == SceneText || scene == SceneImage || scene == SceneAudio
}

// ================== 文本生成 ==================

// GenerateText 生成文本内容
func (p *GeminiProvider) GenerateText(ctx context.Context, req *TextRequest) (*TextResponse, error) {
	if req.Model == "" {
		req.Model = "gemini-2.0-flash"
	}

	// 构建请求体
	payload := map[string]any{
		"contents": []map[string]any{
			{
				"parts": []map[string]any{
					{"text": req.Prompt},
				},
			},
		},
	}

	// 添加生成配置
	generationConfig := map[string]any{}
	if req.MaxTokens > 0 {
		generationConfig["maxOutputTokens"] = req.MaxTokens
	}
	if req.Temperature > 0 {
		generationConfig["temperature"] = req.Temperature
	}
	if req.ResponseJSON {
		generationConfig["responseMimeType"] = "application/json"
		if req.JSONSchema != nil {
			generationConfig["responseSchema"] = req.JSONSchema
		}
	}
	if len(generationConfig) > 0 {
		payload["generationConfig"] = generationConfig
	}

	// 发送请求
	url := fmt.Sprintf("%s/models/%s:generateContent?key=%s", p.baseURL, req.Model, p.apiKey)
	respBody, err := p.doRequest(ctx, url, payload)
	if err != nil {
		return nil, err
	}

	// 解析响应
	var geminiResp geminiTextResponse
	if err := json.Unmarshal(respBody, &geminiResp); err != nil {
		return nil, NewProviderError(ProviderGemini, "PARSE_ERROR", fmt.Sprintf("解析响应失败: %v", err))
	}

	// 检查错误（Google API 的 error.code 是 HTTP 状态码数字，error.status 是错误类型字符串）
	if geminiResp.Error.Message != "" {
		errorCode := geminiResp.Error.Status
		if errorCode == "" {
			errorCode = fmt.Sprintf("HTTP_%d", geminiResp.Error.Code)
		}
		return nil, NewProviderError(ProviderGemini, errorCode, geminiResp.Error.Message)
	}

	// 提取文本内容
	content := ""
	if len(geminiResp.Candidates) > 0 && len(geminiResp.Candidates[0].Content.Parts) > 0 {
		content = geminiResp.Candidates[0].Content.Parts[0].Text
	}

	finishReason := ""
	if len(geminiResp.Candidates) > 0 {
		finishReason = geminiResp.Candidates[0].FinishReason
	}

	return &TextResponse{
		Content:      content,
		FinishReason: finishReason,
		TokensUsed:   geminiResp.UsageMetadata.TotalTokenCount,
	}, nil
}

// ================== 图像生成 ==================

// GenerateImage 生成图像
func (p *GeminiProvider) GenerateImage(ctx context.Context, req *ImageRequest) (*ImageResponse, error) {
	if req.Model == "" {
		req.Model = "gemini-2.0-flash-exp-image-generation"
	}

	// 构建完整的提示词
	fullPrompt := req.Prompt
	if req.Style != "" {
		fullPrompt = fmt.Sprintf("%s. In a %s children's book illustration style. Colorful, high-quality, friendly, and expressive characters.", req.Prompt, req.Style)
	}

	// 构建请求体
	payload := map[string]any{
		"contents": []map[string]any{
			{
				"parts": []map[string]any{
					{"text": fullPrompt},
				},
			},
		},
		"generationConfig": map[string]any{
			"responseModalities": []string{"TEXT", "IMAGE"},
		},
	}

	// 发送请求
	url := fmt.Sprintf("%s/models/%s:generateContent?key=%s", p.baseURL, req.Model, p.apiKey)
	respBody, err := p.doRequest(ctx, url, payload)
	if err != nil {
		return nil, err
	}

	// 解析响应
	var geminiResp geminiImageResponse
	if err := json.Unmarshal(respBody, &geminiResp); err != nil {
		return nil, NewProviderError(ProviderGemini, "PARSE_ERROR", fmt.Sprintf("解析响应失败: %v", err))
	}

	// 检查错误（Google API 的 error.code 是 HTTP 状态码数字，error.status 是错误类型字符串）
	if geminiResp.Error.Message != "" {
		errorCode := geminiResp.Error.Status
		if errorCode == "" {
			errorCode = fmt.Sprintf("HTTP_%d", geminiResp.Error.Code)
		}
		return nil, NewProviderError(ProviderGemini, errorCode, geminiResp.Error.Message)
	}

	// 提取图像数据
	var textContent string
	var finishReason string
	for _, candidate := range geminiResp.Candidates {
		finishReason = candidate.FinishReason
		for _, part := range candidate.Content.Parts {
			if part.InlineData.MimeType != "" && part.InlineData.Data != "" {
				return &ImageResponse{
					ImageBase64: part.InlineData.Data,
					MimeType:    part.InlineData.MimeType,
				}, nil
			}
			// 记录文本内容（可能是模型不支持图像生成时返回的说明）
			if part.Text != "" {
				textContent = part.Text
			}
		}
	}

	// 构建详细错误信息
	if len(geminiResp.Candidates) == 0 {
		return nil, NewProviderError(ProviderGemini, "NO_CANDIDATES", "API 未返回任何候选内容，该模型可能不支持图像生成")
	}

	// 如果有文本内容但没有图像，说明模型可能不支持图像生成
	if textContent != "" {
		// 截取文本内容前100字符作为错误提示
		if len(textContent) > 100 {
			textContent = textContent[:100] + "..."
		}
		return nil, NewProviderError(ProviderGemini, "TEXT_ONLY", fmt.Sprintf("模型返回了文本而非图像，可能不支持图像生成。返回内容: %s", textContent))
	}

	// 检查结束原因
	if finishReason != "" && finishReason != "STOP" {
		return nil, NewProviderError(ProviderGemini, "FINISH_"+finishReason, fmt.Sprintf("生成被中止，原因: %s", finishReason))
	}

	return nil, NewProviderError(ProviderGemini, "NO_IMAGE", "未能生成图像：响应中没有图像数据")
}

// ================== 语音生成 ==================

// GenerateAudio 生成语音
func (p *GeminiProvider) GenerateAudio(ctx context.Context, req *AudioRequest) (*AudioResponse, error) {
	if req.Model == "" {
		req.Model = "gemini-2.5-flash-preview-tts"
	}
	if req.Voice == "" {
		req.Voice = "Kore" // 默认声音
	}

	// 构建请求体
	payload := map[string]any{
		"contents": []map[string]any{
			{
				"parts": []map[string]any{
					{"text": req.Text},
				},
			},
		},
		"generationConfig": map[string]any{
			"responseModalities": []string{"AUDIO"},
			"speechConfig": map[string]any{
				"voiceConfig": map[string]any{
					"prebuiltVoiceConfig": map[string]any{
						"voiceName": req.Voice,
					},
				},
			},
		},
	}

	// 发送请求
	url := fmt.Sprintf("%s/models/%s:generateContent?key=%s", p.baseURL, req.Model, p.apiKey)
	respBody, err := p.doRequest(ctx, url, payload)
	if err != nil {
		return nil, err
	}

	// 解析响应
	var geminiResp geminiAudioResponse
	if err := json.Unmarshal(respBody, &geminiResp); err != nil {
		return nil, NewProviderError(ProviderGemini, "PARSE_ERROR", fmt.Sprintf("解析响应失败: %v", err))
	}

	// 检查错误（Google API 的 error.code 是 HTTP 状态码数字，error.status 是错误类型字符串）
	if geminiResp.Error.Message != "" {
		errorCode := geminiResp.Error.Status
		if errorCode == "" {
			errorCode = fmt.Sprintf("HTTP_%d", geminiResp.Error.Code)
		}
		return nil, NewProviderError(ProviderGemini, errorCode, geminiResp.Error.Message)
	}

	// 提取音频数据
	for _, candidate := range geminiResp.Candidates {
		for _, part := range candidate.Content.Parts {
			if part.InlineData.MimeType != "" && part.InlineData.Data != "" {
				return &AudioResponse{
					AudioBase64: part.InlineData.Data,
					MimeType:    part.InlineData.MimeType,
				}, nil
			}
		}
	}

	return nil, NewProviderError(ProviderGemini, "NO_AUDIO", "未能生成语音")
}

// ================== 角色参考图相关方法 ==================

// 支持参考图模式的模型列表
var referenceImageModels = map[string]bool{
	"gemini-2.0-flash-exp-image-generation": true,
	"gemini-2.0-flash-preview-image-generation": true,
}

// SupportsReferenceMode 检查是否支持原生参考图模式
func (p *GeminiProvider) SupportsReferenceMode() bool {
	// 目前 Gemini 的图像生成模型都支持参考图模式
	return true
}

// GenerateCharacterImage 生成角色参考图
func (p *GeminiProvider) GenerateCharacterImage(ctx context.Context, req *CharacterImageRequest) (*CharacterImageResponse, error) {
	if req.Model == "" {
		req.Model = "gemini-2.0-flash-exp-image-generation"
	}

	// 构建角色参考图生成提示词
	prompt := fmt.Sprintf(`Generate a character reference sheet for a children's book illustration.

Character Name: %s
Character Description: %s
Art Style: %s children's book illustration style

Requirements:
1. Single character portrait, front-facing or 3/4 view
2. Clear and detailed character design
3. Friendly, expressive, and age-appropriate
4. High quality, colorful, and vibrant
5. Clean background (solid color or simple gradient)
6. The character should be memorable and consistent for future illustrations

Please generate a high-quality character reference image.`, req.Name, req.Description, req.ArtStyle)

	// 构建请求体
	payload := map[string]any{
		"contents": []map[string]any{
			{
				"parts": []map[string]any{
					{"text": prompt},
				},
			},
		},
		"generationConfig": map[string]any{
			"responseModalities": []string{"TEXT", "IMAGE"},
		},
	}

	// 发送请求
	url := fmt.Sprintf("%s/models/%s:generateContent?key=%s", p.baseURL, req.Model, p.apiKey)
	respBody, err := p.doRequest(ctx, url, payload)
	if err != nil {
		return nil, err
	}

	// 解析响应
	var geminiResp geminiImageResponse
	if err := json.Unmarshal(respBody, &geminiResp); err != nil {
		return nil, NewProviderError(ProviderGemini, "PARSE_ERROR", fmt.Sprintf("解析响应失败: %v", err))
	}

	// 检查错误
	if geminiResp.Error.Message != "" {
		errorCode := geminiResp.Error.Status
		if errorCode == "" {
			errorCode = fmt.Sprintf("HTTP_%d", geminiResp.Error.Code)
		}
		return nil, NewProviderError(ProviderGemini, errorCode, geminiResp.Error.Message)
	}

	// 提取图像数据
	for _, candidate := range geminiResp.Candidates {
		for _, part := range candidate.Content.Parts {
			if part.InlineData.MimeType != "" && part.InlineData.Data != "" {
				return &CharacterImageResponse{
					ImageBase64: part.InlineData.Data,
					MimeType:    part.InlineData.MimeType,
					Traits:      req.Description, // 使用输入的描述作为特征
				}, nil
			}
		}
	}

	return nil, NewProviderError(ProviderGemini, "NO_IMAGE", "未能生成角色参考图")
}

// GenerateImageWithRef 使用参考图生成图像
func (p *GeminiProvider) GenerateImageWithRef(ctx context.Context, req *ImageRequestWithRef) (*ImageResponse, error) {
	if req.Model == "" {
		req.Model = "gemini-2.0-flash-exp-image-generation"
	}

	// 构建完整的提示词
	fullPrompt := req.Prompt
	if req.Style != "" {
		fullPrompt = fmt.Sprintf("%s. In a %s children's book illustration style. Colorful, high-quality, friendly, and expressive characters.", req.Prompt, req.Style)
	}

	// 添加参考图说明
	if len(req.ReferenceImages) > 0 {
		fullPrompt += "\n\nIMPORTANT: Use the provided reference images to maintain character consistency. The characters in the generated image should look exactly like the ones in the reference images."
	}

	// 构建 multipart 请求内容
	parts := []map[string]any{
		{"text": fullPrompt},
	}

	// 添加参考图到请求
	for _, ref := range req.ReferenceImages {
		parts = append(parts, map[string]any{
			"inlineData": map[string]any{
				"mimeType": ref.MimeType,
				"data":     base64.StdEncoding.EncodeToString(ref.Data),
			},
		})
	}

	// 构建请求体
	payload := map[string]any{
		"contents": []map[string]any{
			{
				"parts": parts,
			},
		},
		"generationConfig": map[string]any{
			"responseModalities": []string{"TEXT", "IMAGE"},
		},
	}

	// 发送请求
	url := fmt.Sprintf("%s/models/%s:generateContent?key=%s", p.baseURL, req.Model, p.apiKey)
	respBody, err := p.doRequest(ctx, url, payload)
	if err != nil {
		return nil, err
	}

	// 解析响应
	var geminiResp geminiImageResponse
	if err := json.Unmarshal(respBody, &geminiResp); err != nil {
		return nil, NewProviderError(ProviderGemini, "PARSE_ERROR", fmt.Sprintf("解析响应失败: %v", err))
	}

	// 检查错误
	if geminiResp.Error.Message != "" {
		errorCode := geminiResp.Error.Status
		if errorCode == "" {
			errorCode = fmt.Sprintf("HTTP_%d", geminiResp.Error.Code)
		}
		return nil, NewProviderError(ProviderGemini, errorCode, geminiResp.Error.Message)
	}

	// 提取图像数据
	for _, candidate := range geminiResp.Candidates {
		for _, part := range candidate.Content.Parts {
			if part.InlineData.MimeType != "" && part.InlineData.Data != "" {
				return &ImageResponse{
					ImageBase64: part.InlineData.Data,
					MimeType:    part.InlineData.MimeType,
				}, nil
			}
		}
	}

	return nil, NewProviderError(ProviderGemini, "NO_IMAGE", "未能生成图像")
}

// ================== 图像编辑 ==================

// EditImage 编辑图像（复用 GenerateImageWithRef）
func (p *GeminiProvider) EditImage(ctx context.Context, req *ImageEditRequest) (*ImageResponse, error) {
	if req.Model == "" {
		req.Model = "gemini-2.0-flash-exp-image-generation"
	}

	// 下载原始图像
	imageData, err := p.downloadImageFromURL(ctx, req.SourceImageURL)
	if err != nil {
		return nil, NewProviderError(ProviderGemini, "DOWNLOAD_ERROR", fmt.Sprintf("下载原始图像失败: %v", err))
	}

	// 检测 MIME 类型
	mimeType := "image/png"
	if len(imageData) > 0 {
		// 简单检测 MIME 类型
		if len(imageData) > 3 && imageData[0] == 0xFF && imageData[1] == 0xD8 {
			mimeType = "image/jpeg"
		} else if len(imageData) > 4 && string(imageData[:4]) == "\x89PNG" {
			mimeType = "image/png"
		} else if len(imageData) > 4 && string(imageData[:4]) == "RIFF" {
			mimeType = "image/webp"
		}
	}

	// 构建带参考图的请求
	refReq := &ImageRequestWithRef{
		ImageRequest: ImageRequest{
			Prompt: req.Instruction,
			Model:  req.Model,
		},
		ReferenceImages: []ReferenceImage{
			{
				Data:     imageData,
				MimeType: mimeType,
			},
		},
	}

	return p.GenerateImageWithRef(ctx, refReq)
}

// downloadImageFromURL 下载图像
func (p *GeminiProvider) downloadImageFromURL(ctx context.Context, imageURL string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", imageURL, nil)
	if err != nil {
		return nil, err
	}

	resp, err := p.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP %d", resp.StatusCode)
	}

	return io.ReadAll(resp.Body)
}

// ================== 绘本故事生成（高级功能） ==================

// GenerateStory 生成完整的绘本故事
func (p *GeminiProvider) GenerateStory(ctx context.Context, req *StoryRequest) (*StoryResponse, error) {
	// 构建故事生成提示词
	prompt := buildStoryPrompt(req)

	// 构建 JSON Schema
	jsonSchema := map[string]any{
		"type": "object",
		"properties": map[string]any{
			"title":       map[string]any{"type": "string"},
			"summary":     map[string]any{"type": "string"},
			"coverPrompt": map[string]any{"type": "string"},
			"pages": map[string]any{
				"type": "array",
				"items": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"textCn":      map[string]any{"type": "string"},
						"textEn":      map[string]any{"type": "string"},
						"imagePrompt": map[string]any{"type": "string"},
					},
					"required": []string{"textCn", "textEn", "imagePrompt"},
				},
			},
		},
		"required": []string{"title", "summary", "coverPrompt", "pages"},
	}

	// 调用文本生成
	textReq := &TextRequest{
		Prompt:       prompt,
		Model:        "gemini-2.0-flash",
		ResponseJSON: true,
		JSONSchema:   jsonSchema,
	}

	textResp, err := p.GenerateText(ctx, textReq)
	if err != nil {
		return nil, err
	}

	// 解析故事响应
	var story StoryResponse
	if err := json.Unmarshal([]byte(textResp.Content), &story); err != nil {
		return nil, NewProviderError(ProviderGemini, "PARSE_ERROR", fmt.Sprintf("解析故事 JSON 失败: %v", err))
	}

	// 强制执行页数限制：AI 可能不严格遵循，需要手动截断
	requestedPageCount := 8 // 默认
	if req.PageCount != "" {
		if n, err := strconv.Atoi(req.PageCount); err == nil && n > 0 {
			requestedPageCount = n
		}
	}
	if len(story.Pages) > requestedPageCount {
		story.Pages = story.Pages[:requestedPageCount]
	}

	return &story, nil
}

// ================== 模型列表 ==================

// ListModels 获取 Gemini 可用模型列表
func (p *GeminiProvider) ListModels(ctx context.Context) ([]ModelInfo, error) {
	path := fmt.Sprintf("/models?key=%s", p.apiKey)
	url := fmt.Sprintf("%s%s", p.baseURL, path)

	var body []byte
	var err error

	// 使用隧道
	if p.useTunnel && p.tunnelClient != nil {
		// 隧道 path 需要包含 /v1beta 前缀
		tunnelPath := fmt.Sprintf("/v1beta/models?key=%s", p.apiKey)
		body, _, err = p.tunnelClient.Forward(ctx, "gemini", "GET", tunnelPath, nil, nil)
		if err != nil {
			return nil, NewProviderError(ProviderGemini, "TUNNEL_ERROR", fmt.Sprintf("隧道请求失败: %v", err))
		}
	} else {
		// 直接请求
		req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
		if err != nil {
			return nil, NewProviderError(ProviderGemini, "REQUEST_ERROR", fmt.Sprintf("创建请求失败: %v", err))
		}

		resp, err := p.httpClient.Do(req)
		if err != nil {
			return nil, NewProviderError(ProviderGemini, "NETWORK_ERROR", fmt.Sprintf("网络请求失败: %v", err))
		}
		defer resp.Body.Close()

		body, err = io.ReadAll(resp.Body)
		if err != nil {
			return nil, NewProviderError(ProviderGemini, "READ_ERROR", fmt.Sprintf("读取响应失败: %v", err))
		}
	}

	// 解析响应
	var listResp geminiListModelsResponse
	if err := json.Unmarshal(body, &listResp); err != nil {
		return nil, NewProviderError(ProviderGemini, "PARSE_ERROR", fmt.Sprintf("解析响应失败: %v", err))
	}

	// 检查错误
	if listResp.Error.Message != "" {
		errorCode := listResp.Error.Status
		if errorCode == "" {
			errorCode = fmt.Sprintf("HTTP_%d", listResp.Error.Code)
		}
		return nil, NewProviderError(ProviderGemini, errorCode, listResp.Error.Message)
	}

	// 转换为通用格式
	models := make([]ModelInfo, 0, len(listResp.Models))
	for _, m := range listResp.Models {
		// 根据模型名称和支持的方法判断场景
		scene := detectModelScene(m.Name, m.SupportedGenerationMethods)
		if scene == "" {
			continue // 跳过不支持的模型
		}

		// 提取模型 ID（去掉 "models/" 前缀）
		modelID := m.Name
		if len(modelID) > 7 && modelID[:7] == "models/" {
			modelID = modelID[7:]
		}

		models = append(models, ModelInfo{
			ModelID:     modelID,
			DisplayName: m.DisplayName,
			Description: m.Description,
			Scene:       scene,
			InputLimit:  m.InputTokenLimit,
			OutputLimit: m.OutputTokenLimit,
		})
	}

	return models, nil
}

// detectModelScene 根据模型名称猜测场景（仅用于提示，不做过滤）
func detectModelScene(name string, methods []string) string {
	// 根据模型名称猜测最可能的场景，仅作为提示
	switch {
	case contains(name, "imagen") || contains(name, "image-generation"):
		return string(SceneImage)
	case contains(name, "tts") || contains(name, "audio"):
		return string(SceneAudio)
	default:
		return string(SceneText)
	}
}

// GetAllScenes 返回所有可用场景（用于为每个模型创建多场景记录）
func GetAllScenes() []string {
	return []string{string(SceneText), string(SceneImage), string(SceneAudio)}
}

// contains 检查字符串是否包含子串（忽略大小写）
func contains(s, substr string) bool {
	return len(s) >= len(substr) && (s == substr || len(substr) == 0 ||
		(len(s) > 0 && len(substr) > 0 && containsLower(s, substr)))
}

func containsLower(s, substr string) bool {
	for i := 0; i <= len(s)-len(substr); i++ {
		match := true
		for j := 0; j < len(substr); j++ {
			sc := s[i+j]
			pc := substr[j]
			if sc >= 'A' && sc <= 'Z' {
				sc += 32
			}
			if pc >= 'A' && pc <= 'Z' {
				pc += 32
			}
			if sc != pc {
				match = false
				break
			}
		}
		if match {
			return true
		}
	}
	return false
}

// ================== 辅助方法 ==================

// doRequest 发送 HTTP 请求（支持隧道）
func (p *GeminiProvider) doRequest(ctx context.Context, url string, payload any) ([]byte, error) {
	payloadBytes, err := json.Marshal(payload)
	if err != nil {
		return nil, NewProviderError(ProviderGemini, "MARSHAL_ERROR", fmt.Sprintf("序列化请求失败: %v", err))
	}

	// 使用隧道
	if p.useTunnel && p.tunnelClient != nil {
		return p.doRequestViaTunnel(ctx, url, payloadBytes)
	}

	// 直接请求
	req, err := http.NewRequestWithContext(ctx, "POST", url, bytes.NewReader(payloadBytes))
	if err != nil {
		return nil, NewProviderError(ProviderGemini, "REQUEST_ERROR", fmt.Sprintf("创建请求失败: %v", err))
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := p.httpClient.Do(req)
	if err != nil {
		return nil, NewProviderError(ProviderGemini, "NETWORK_ERROR", fmt.Sprintf("网络请求失败: %v", err))
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, NewProviderError(ProviderGemini, "READ_ERROR", fmt.Sprintf("读取响应失败: %v", err))
	}

	return body, nil
}

// doRequestViaTunnel 通过隧道发送请求
func (p *GeminiProvider) doRequestViaTunnel(ctx context.Context, url string, payload []byte) ([]byte, error) {
	// 从完整 URL 提取路径（移除 baseURL 前缀）
	// 注意：baseURL 包含 /v1beta，但隧道服务的 base_url 不包含
	// 所以需要保留 /v1beta 前缀
	path := url
	baseWithoutVersion := "https://generativelanguage.googleapis.com"
	if len(baseWithoutVersion) > 0 && len(url) > len(baseWithoutVersion) {
		path = url[len(baseWithoutVersion):]
	}

	headers := map[string]string{
		"Content-Type": "application/json",
	}

	body, statusCode, err := p.tunnelClient.Forward(ctx, "gemini", "POST", path, headers, payload)
	if err != nil {
		return nil, NewProviderError(ProviderGemini, "TUNNEL_ERROR", fmt.Sprintf("隧道请求失败: %v", err))
	}

	if statusCode >= 400 {
		return nil, NewProviderError(ProviderGemini, fmt.Sprintf("HTTP_%d", statusCode), string(body))
	}

	return body, nil
}

// ================== Gemini API 响应结构 ==================

type geminiTextResponse struct {
	Candidates []struct {
		Content struct {
			Parts []struct {
				Text string `json:"text"`
			} `json:"parts"`
		} `json:"content"`
		FinishReason string `json:"finishReason"`
	} `json:"candidates"`
	UsageMetadata struct {
		PromptTokenCount     int `json:"promptTokenCount"`
		CandidatesTokenCount int `json:"candidatesTokenCount"`
		TotalTokenCount      int `json:"totalTokenCount"`
	} `json:"usageMetadata"`
	Error struct {
		Code    int    `json:"code"` // Google API 返回数字类型的错误码
		Message string `json:"message"`
		Status  string `json:"status"` // 如 "INVALID_ARGUMENT"
	} `json:"error"`
}

type geminiImageResponse struct {
	Candidates []struct {
		Content struct {
			Parts []struct {
				Text       string `json:"text,omitempty"`
				InlineData struct {
					MimeType string `json:"mimeType"`
					Data     string `json:"data"`
				} `json:"inlineData,omitempty"`
			} `json:"parts"`
		} `json:"content"`
		FinishReason string `json:"finishReason"`
	} `json:"candidates"`
	Error struct {
		Code    int    `json:"code"` // Google API 返回数字类型的错误码
		Message string `json:"message"`
		Status  string `json:"status"`
	} `json:"error"`
}

type geminiAudioResponse struct {
	Candidates []struct {
		Content struct {
			Parts []struct {
				InlineData struct {
					MimeType string `json:"mimeType"`
					Data     string `json:"data"`
				} `json:"inlineData"`
			} `json:"parts"`
		} `json:"content"`
		FinishReason string `json:"finishReason"`
	} `json:"candidates"`
	Error struct {
		Code    int    `json:"code"` // Google API 返回数字类型的错误码
		Message string `json:"message"`
		Status  string `json:"status"`
	} `json:"error"`
}

// geminiListModelsResponse ListModels API 响应
type geminiListModelsResponse struct {
	Models []struct {
		Name                       string   `json:"name"`
		DisplayName                string   `json:"displayName"`
		Description                string   `json:"description"`
		Version                    string   `json:"version"`
		InputTokenLimit            int      `json:"inputTokenLimit"`
		OutputTokenLimit           int      `json:"outputTokenLimit"`
		SupportedGenerationMethods []string `json:"supportedGenerationMethods"`
	} `json:"models"`
	Error struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
		Status  string `json:"status"`
	} `json:"error"`
}

// ================== 故事提示词构建 ==================

// 故事类型映射
var storyTypeMap = map[string]string{
	"adventure": "冒险故事，充满探索与发现",
	"education": "教育故事，传递知识与道理",
	"bedtime":   "睡前故事，温馨舒缓助眠",
	"fable":     "寓言故事，蕴含深刻寓意",
}

// 情感色调映射
var emotionToneMap = map[string]string{
	"warm":      "温馨治愈，充满温暖与关爱",
	"brave":     "勇敢坚强，激励面对挑战",
	"funny":     "搞笑欢乐，轻松愉快的氛围",
	"inspiring": "励志成长，激发向上的力量",
}

// 教育主题映射
var eduThemeMap = map[string]string{
	"kindness": "友善待人，学会关心和帮助他人",
	"honesty":  "诚实守信，做一个有信用的人",
	"courage":  "勇于挑战，不惧困难敢于尝试",
	"sharing":  "乐于分享，体会分享的快乐",
}

// 角色类型映射
var characterTypeMap = map[string]string{
	"animal":  "可爱的小动物（如兔子、小熊、小猫等）",
	"human":   "活泼的小朋友",
	"fantasy": "奇幻生物（如独角兽、小精灵、小龙等）",
	"robot":   "友善的机器人或AI伙伴",
}

// 场景设定映射
var sceneSettingMap = map[string]string{
	"forest": "神秘的森林，有参天大树和可爱的林间动物",
	"city":   "繁华的都市，有高楼大厦和热闹的街道",
	"space":  "浩瀚的太空，有璀璨星河和神奇星球",
	"ocean":  "蔚蓝的海洋，有美丽珊瑚和海洋生物",
	"magic":  "奇幻的魔法世界，有魔法城堡和神奇法术",
}

// getMapValue 安全获取 map 值
func getMapValue(m map[string]string, key, defaultVal string) string {
	if v, ok := m[key]; ok {
		return v
	}
	return defaultVal
}

// buildStoryPrompt 构建故事生成提示词
func buildStoryPrompt(req *StoryRequest) string {
	pageCount := req.PageCount
	if pageCount == "" {
		pageCount = "8"
	}

	storyType := getMapValue(storyTypeMap, req.StoryType, "冒险故事")
	emotionTone := getMapValue(emotionToneMap, req.EmotionTone, "温馨治愈")
	eduTheme := getMapValue(eduThemeMap, req.EduTheme, "友善待人")
	characterType := getMapValue(characterTypeMap, req.CharacterType, "可爱的小动物")
	sceneSetting := getMapValue(sceneSettingMap, req.SceneSetting, "神秘的森林")

	prompt := fmt.Sprintf(`请为 %s 岁的儿童创作一个 %s 页的中英双语绘本故事。

【故事设定】
- 核心主题：%s
- 故事类型：%s
- 情感基调：%s
- 教育价值：%s

【角色与场景】
- 主角类型：%s
- 场景环境：%s`, req.Age, pageCount, req.Theme, storyType, emotionTone, eduTheme, characterType, sceneSetting)

	if req.Interests != "" {
		prompt += fmt.Sprintf("\n- 额外元素：%s", req.Interests)
	}

	prompt += `

【创作要求】
1. 故事结构完整，有清晰的开头、发展、高潮和结尾
2. 语言简洁生动，适合儿童理解和阅读
3. 每页 2-3 句话，富有节奏感和画面感
4. 自然融入教育主题，不要说教
5. 角色形象鲜明可爱，场景描写生动

【输出要求】
1. title: 故事标题（简短有趣）
2. summary: 故事梗概（2-3 句话，适合 H5 展示和搜索）
3. coverPrompt: 封面图生成提示词（英文，详细描述封面场景、主角形象、画风）
4. pages: 为每一页提供：
   - textCn: 中文故事内容（2-3 句）
   - textEn: 对应的英文翻译（简单易懂）
   - imagePrompt: 该页插图的详细英文描述（用于 AI 绘画，包含角色动作、表情、场景细节）

请按指定的 JSON 格式输出。`

	return prompt
}

// ================== 工具函数 ==================

// DecodeBase64Image 解码 Base64 图像数据
func DecodeBase64Image(data string) ([]byte, error) {
	return base64.StdEncoding.DecodeString(data)
}

// DecodeBase64Audio 解码 Base64 音频数据
func DecodeBase64Audio(data string) ([]byte, error) {
	return base64.StdEncoding.DecodeString(data)
}
