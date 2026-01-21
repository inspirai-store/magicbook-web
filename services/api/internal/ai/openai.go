package ai

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// OpenAIProvider OpenAI 提供商实现
type OpenAIProvider struct {
	apiKey       string
	baseURL      string
	httpClient   *http.Client
	tunnelClient *TunnelClient // 隧道客户端（可选）
	useTunnel    bool          // 是否使用隧道
}

// NewOpenAIProvider 创建 OpenAI Provider 实例
func NewOpenAIProvider(apiKey, baseURL string) *OpenAIProvider {
	if baseURL == "" {
		baseURL = "https://api.openai.com/v1"
	}
	return &OpenAIProvider{
		apiKey:  apiKey,
		baseURL: baseURL,
		httpClient: &http.Client{
			Timeout: 120 * time.Second,
		},
	}
}

// NewOpenAIProviderWithTunnel 创建带隧道的 OpenAI Provider 实例
func NewOpenAIProviderWithTunnel(apiKey, baseURL string, tunnelClient *TunnelClient) *OpenAIProvider {
	p := NewOpenAIProvider(apiKey, baseURL)
	p.tunnelClient = tunnelClient
	p.useTunnel = true
	return p
}

// Name 返回提供商名称
func (p *OpenAIProvider) Name() ProviderName {
	return ProviderOpenAI
}

// Supports 检查是否支持某场景
func (p *OpenAIProvider) Supports(scene Scene) bool {
	// OpenAI 支持所有三种场景
	return scene == SceneText || scene == SceneImage || scene == SceneAudio
}

// ================== 文本生成 ==================

// isCompletionOnlyModel 检查是否为仅支持 completions API 的模型
func isCompletionOnlyModel(model string) bool {
	// 旧版 Codex 系列和 GPT-3 基础模型只支持 /v1/completions 端点
	// 注意：GPT-5.2 系列是现代 chat 模型，使用 /v1/chat/completions
	completionOnlyPrefixes := []string{
		"code-davinci", "code-cushman", // 旧版 Codex
		"text-davinci", "text-curie", "text-babbage", "text-ada", // GPT-3 Instruct
		"davinci-002", "babbage-002", // GPT-3 基础模型
	}
	modelLower := strings.ToLower(model)
	for _, prefix := range completionOnlyPrefixes {
		if strings.Contains(modelLower, prefix) {
			return true
		}
	}
	return false
}

// GenerateText 生成文本内容
func (p *OpenAIProvider) GenerateText(ctx context.Context, req *TextRequest) (*TextResponse, error) {
	if req.Model == "" {
		req.Model = "gpt-4o-mini"
	}

	// 检查是否为 completion-only 模型
	if isCompletionOnlyModel(req.Model) {
		return p.generateTextWithCompletions(ctx, req)
	}

	// 构建请求体（Chat Completions API）
	messages := []map[string]any{}

	// 添加系统提示（如果有）
	if req.SystemPrompt != "" {
		messages = append(messages, map[string]any{
			"role":    "system",
			"content": req.SystemPrompt,
		})
	}

	// 添加用户提示
	messages = append(messages, map[string]any{
		"role":    "user",
		"content": req.Prompt,
	})

	payload := map[string]any{
		"model":    req.Model,
		"messages": messages,
	}

	// 添加可选参数
	if req.MaxTokens > 0 {
		payload["max_tokens"] = req.MaxTokens
	}
	if req.Temperature > 0 {
		payload["temperature"] = req.Temperature
	} else {
		payload["temperature"] = 0.7 // 默认值
	}

	// JSON 响应格式
	if req.ResponseJSON {
		payload["response_format"] = map[string]any{"type": "json_object"}
	}

	// 发送请求
	url := fmt.Sprintf("%s/chat/completions", p.baseURL)
	respBody, err := p.doRequest(ctx, url, payload)
	if err != nil {
		return nil, err
	}

	// 解析响应
	var openaiResp openaiChatResponse
	if err := json.Unmarshal(respBody, &openaiResp); err != nil {
		return nil, NewProviderError(ProviderOpenAI, "PARSE_ERROR", fmt.Sprintf("解析响应失败: %v", err))
	}

	// 检查错误
	if openaiResp.Error.Message != "" {
		return nil, NewProviderError(ProviderOpenAI, openaiResp.Error.Type, openaiResp.Error.Message)
	}

	// 提取内容
	content := ""
	finishReason := ""
	if len(openaiResp.Choices) > 0 {
		content = openaiResp.Choices[0].Message.Content
		finishReason = openaiResp.Choices[0].FinishReason
	}

	return &TextResponse{
		Content:      content,
		FinishReason: finishReason,
		TokensUsed:   openaiResp.Usage.TotalTokens,
	}, nil
}

// generateTextWithCompletions 使用旧版 Completions API 生成文本
func (p *OpenAIProvider) generateTextWithCompletions(ctx context.Context, req *TextRequest) (*TextResponse, error) {
	// 构建 prompt（合并系统提示和用户提示）
	prompt := req.Prompt
	if req.SystemPrompt != "" {
		prompt = req.SystemPrompt + "\n\n" + req.Prompt
	}

	payload := map[string]any{
		"model":  req.Model,
		"prompt": prompt,
	}

	// 添加可选参数
	if req.MaxTokens > 0 {
		payload["max_tokens"] = req.MaxTokens
	} else {
		payload["max_tokens"] = 2048 // 默认值
	}
	if req.Temperature > 0 {
		payload["temperature"] = req.Temperature
	} else {
		payload["temperature"] = 0.7
	}

	// 发送请求
	url := fmt.Sprintf("%s/completions", p.baseURL)
	respBody, err := p.doRequest(ctx, url, payload)
	if err != nil {
		return nil, err
	}

	// 解析响应
	var openaiResp openaiCompletionResponse
	if err := json.Unmarshal(respBody, &openaiResp); err != nil {
		return nil, NewProviderError(ProviderOpenAI, "PARSE_ERROR", fmt.Sprintf("解析响应失败: %v", err))
	}

	// 检查错误
	if openaiResp.Error.Message != "" {
		return nil, NewProviderError(ProviderOpenAI, openaiResp.Error.Type, openaiResp.Error.Message)
	}

	// 提取内容
	content := ""
	finishReason := ""
	if len(openaiResp.Choices) > 0 {
		content = openaiResp.Choices[0].Text
		finishReason = openaiResp.Choices[0].FinishReason
	}

	return &TextResponse{
		Content:      content,
		FinishReason: finishReason,
		TokensUsed:   openaiResp.Usage.TotalTokens,
	}, nil
}

// ================== 图像生成 ==================

// GenerateImage 生成图像（使用 DALL-E 3）
func (p *OpenAIProvider) GenerateImage(ctx context.Context, req *ImageRequest) (*ImageResponse, error) {
	if req.Model == "" {
		req.Model = "dall-e-3"
	}

	// 构建完整的提示词
	fullPrompt := req.Prompt
	if req.Style != "" {
		fullPrompt = fmt.Sprintf("%s. In a %s children's book illustration style. Colorful, high-quality, friendly, and expressive characters.", req.Prompt, req.Style)
	}

	// 确定尺寸
	size := "1024x1024"
	if req.Size != "" {
		size = req.Size
	} else if req.AspectRatio != "" {
		switch req.AspectRatio {
		case "1:1":
			size = "1024x1024"
		case "16:9":
			size = "1792x1024"
		case "9:16":
			size = "1024x1792"
		}
	}

	// 构建请求体
	payload := map[string]any{
		"model":  req.Model,
		"prompt": fullPrompt,
		"n":      1,
		"size":   size,
	}

	// 根据模型类型设置不同的参数
	isGPTImageModel := req.Model == "gpt-image-1" || req.Model == "gpt-image-1.5" || req.Model == "gpt-image-1-mini"
	if isGPTImageModel {
		// GPT Image 模型使用 output_format 参数（png/jpeg/webp）
		// 不支持 response_format 参数
		payload["output_format"] = "png"
		// 质量参数
		if req.Quality == "hd" {
			payload["quality"] = "high"
		} else if req.Quality != "" {
			payload["quality"] = req.Quality
		}
	} else {
		// DALL-E 模型使用 response_format 参数
		payload["response_format"] = "b64_json"
		// 质量参数（仅 dall-e-3 支持）
		if req.Model == "dall-e-3" {
			if req.Quality == "hd" {
				payload["quality"] = "hd"
			} else {
				payload["quality"] = "standard"
			}
		}
	}

	// 发送请求
	url := fmt.Sprintf("%s/images/generations", p.baseURL)
	respBody, err := p.doRequest(ctx, url, payload)
	if err != nil {
		return nil, err
	}

	// 解析响应
	var openaiResp openaiImageResponse
	if err := json.Unmarshal(respBody, &openaiResp); err != nil {
		return nil, NewProviderError(ProviderOpenAI, "PARSE_ERROR", fmt.Sprintf("解析响应失败: %v", err))
	}

	// 检查错误
	if openaiResp.Error.Message != "" {
		return nil, NewProviderError(ProviderOpenAI, openaiResp.Error.Type, openaiResp.Error.Message)
	}

	// 提取图像数据
	if len(openaiResp.Data) == 0 {
		return nil, NewProviderError(ProviderOpenAI, "NO_IMAGE", "未生成图像")
	}

	return &ImageResponse{
		ImageBase64: openaiResp.Data[0].B64JSON,
		MimeType:    "image/png",
	}, nil
}

// ================== 语音生成 ==================

// GenerateAudio 生成语音（使用 TTS）
func (p *OpenAIProvider) GenerateAudio(ctx context.Context, req *AudioRequest) (*AudioResponse, error) {
	if req.Model == "" {
		req.Model = "tts-1"
	}

	// 选择声音
	voice := "alloy"
	if req.Voice != "" {
		// OpenAI 支持的声音: alloy, echo, fable, onyx, nova, shimmer
		// 尝试映射常见的声音名称
		switch req.Voice {
		case "Kore", "female", "温柔":
			voice = "nova" // 女声
		case "Puck", "male", "友好":
			voice = "alloy" // 中性声音
		default:
			voice = req.Voice // 直接使用提供的声音名称
		}
	}

	// 构建请求体
	payload := map[string]any{
		"model":           req.Model,
		"input":           req.Text,
		"voice":           voice,
		"response_format": "mp3", // 默认使用 mp3 格式
	}

	// 语速（0.25 - 4.0）
	if req.Speed > 0 {
		payload["speed"] = req.Speed
	} else {
		payload["speed"] = 1.0
	}

	// 发送请求
	url := fmt.Sprintf("%s/audio/speech", p.baseURL)
	
	// 注意：TTS API 返回的是二进制音频数据，不是 JSON
	payloadBytes, _ := json.Marshal(payload)
	httpReq, _ := http.NewRequestWithContext(ctx, "POST", url, bytes.NewReader(payloadBytes))
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Authorization", "Bearer "+p.apiKey)

	resp, err := p.httpClient.Do(httpReq)
	if err != nil {
		return nil, NewProviderError(ProviderOpenAI, "REQUEST_ERROR", fmt.Sprintf("请求失败: %v", err))
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, NewProviderError(ProviderOpenAI, "READ_ERROR", fmt.Sprintf("读取响应失败: %v", err))
	}

	// 如果状态码不是 200，尝试解析错误信息
	if resp.StatusCode != http.StatusOK {
		var errResp openaiErrorResponse
		if json.Unmarshal(respBody, &errResp) == nil && errResp.Error.Message != "" {
			return nil, NewProviderError(ProviderOpenAI, errResp.Error.Type, errResp.Error.Message)
		}
		return nil, NewProviderError(ProviderOpenAI, fmt.Sprintf("HTTP_%d", resp.StatusCode), string(respBody))
	}

	// 转换为 Base64
	audioBase64 := base64.StdEncoding.EncodeToString(respBody)

	return &AudioResponse{
		AudioBase64: audioBase64,
		MimeType:    "audio/mpeg",
	}, nil
}

// ================== 辅助方法 ==================

// doRequest 发送 HTTP 请求（通用）
func (p *OpenAIProvider) doRequest(ctx context.Context, url string, payload map[string]any) ([]byte, error) {
	payloadBytes, _ := json.Marshal(payload)

	// 使用隧道
	if p.useTunnel && p.tunnelClient != nil {
		return p.doRequestViaTunnel(ctx, url, payloadBytes)
	}

	// 直接请求
	req, err := http.NewRequestWithContext(ctx, "POST", url, bytes.NewReader(payloadBytes))
	if err != nil {
		return nil, NewProviderError(ProviderOpenAI, "REQUEST_BUILD_ERROR", fmt.Sprintf("构建请求失败: %v", err))
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+p.apiKey)

	resp, err := p.httpClient.Do(req)
	if err != nil {
		return nil, NewProviderError(ProviderOpenAI, "REQUEST_ERROR", fmt.Sprintf("请求失败: %v", err))
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, NewProviderError(ProviderOpenAI, "READ_ERROR", fmt.Sprintf("读取响应失败: %v", err))
	}

	return respBody, nil
}

// doRequestViaTunnel 通过隧道发送请求
func (p *OpenAIProvider) doRequestViaTunnel(ctx context.Context, url string, payload []byte) ([]byte, error) {
	// 从完整 URL 提取路径（移除 baseURL 前缀）
	path := url
	if len(p.baseURL) > 0 && len(url) > len(p.baseURL) {
		path = url[len(p.baseURL):]
	}

	headers := map[string]string{
		"Content-Type":  "application/json",
		"Authorization": "Bearer " + p.apiKey,
	}

	body, statusCode, err := p.tunnelClient.Forward(ctx, "openai", "POST", path, headers, payload)
	if err != nil {
		return nil, NewProviderError(ProviderOpenAI, "TUNNEL_ERROR", fmt.Sprintf("隧道请求失败: %v", err))
	}

	if statusCode >= 400 {
		return nil, NewProviderError(ProviderOpenAI, fmt.Sprintf("HTTP_%d", statusCode), string(body))
	}

	return body, nil
}

// ================== 角色参考图相关方法 ==================

// SupportsReferenceMode 检查是否支持原生参考图模式
// OpenAI DALL-E 不支持原生参考图模式
func (p *OpenAIProvider) SupportsReferenceMode() bool {
	return false
}

// GenerateCharacterImage 生成角色参考图
func (p *OpenAIProvider) GenerateCharacterImage(ctx context.Context, req *CharacterImageRequest) (*CharacterImageResponse, error) {
	if req.Model == "" {
		req.Model = "dall-e-3"
	}

	// 构建角色参考图生成提示词
	prompt := fmt.Sprintf(`A character reference sheet for a children's book illustration.
Character Name: %s
Character Description: %s
Art Style: %s children's book illustration style

Single character portrait, front-facing or 3/4 view. Clear and detailed character design. Friendly, expressive, and age-appropriate. High quality, colorful, and vibrant. Clean background. The character should be memorable and consistent.`, req.Name, req.Description, req.ArtStyle)

	// 使用常规图像生成
	imageResp, err := p.GenerateImage(ctx, &ImageRequest{
		Prompt: prompt,
		Model:  req.Model,
		Style:  req.ArtStyle,
		Size:   "1024x1024",
	})
	if err != nil {
		return nil, err
	}

	return &CharacterImageResponse{
		ImageBase64: imageResp.ImageBase64,
		MimeType:    imageResp.MimeType,
		Traits:      req.Description,
	}, nil
}

// GenerateImageWithRef 使用参考图生成图像
// OpenAI DALL-E 不支持原生参考图，会将角色描述嵌入提示词
func (p *OpenAIProvider) GenerateImageWithRef(ctx context.Context, req *ImageRequestWithRef) (*ImageResponse, error) {
	// 由于 DALL-E 不支持原生参考图，直接使用普通图像生成
	// 调用者应该在提示词中已经包含了角色描述
	return p.GenerateImage(ctx, &req.ImageRequest)
}

// ================== 图像编辑 ==================

// EditImage 编辑图像（OpenAI DALL-E 不支持原生图像编辑）
func (p *OpenAIProvider) EditImage(ctx context.Context, req *ImageEditRequest) (*ImageResponse, error) {
	return nil, NewProviderError(ProviderOpenAI, "NOT_SUPPORTED", "OpenAI DALL-E 不支持图像编辑功能，请使用 Qwen 或 Gemini 模型")
}

// ListModels 获取可用模型列表
func (p *OpenAIProvider) ListModels(ctx context.Context) ([]ModelInfo, error) {
	// 返回预定义的模型列表
	return []ModelInfo{
		{
			ModelID:     "gpt-4o",
			DisplayName: "GPT-4o",
			Description: "最强大的 GPT-4 模型，支持图像理解",
			Scene:       "text",
			InputLimit:  128000,
			OutputLimit: 4096,
		},
		{
			ModelID:     "gpt-4o-mini",
			DisplayName: "GPT-4o Mini",
			Description: "快速且经济的模型",
			Scene:       "text",
			InputLimit:  128000,
			OutputLimit: 16384,
		},
		{
			ModelID:     "gpt-4-turbo",
			DisplayName: "GPT-4 Turbo",
			Description: "优化的 GPT-4 模型",
			Scene:       "text",
			InputLimit:  128000,
			OutputLimit: 4096,
		},
		{
			ModelID:     "dall-e-3",
			DisplayName: "DALL-E 3",
			Description: "最新的图像生成模型",
			Scene:       "image",
		},
		{
			ModelID:     "dall-e-2",
			DisplayName: "DALL-E 2",
			Description: "稳定的图像生成模型",
			Scene:       "image",
		},
		{
			ModelID:     "tts-1",
			DisplayName: "TTS Standard",
			Description: "标准语音合成",
			Scene:       "audio",
		},
		{
			ModelID:     "tts-1-hd",
			DisplayName: "TTS HD",
			Description: "高清语音合成",
			Scene:       "audio",
		},
	}, nil
}

// ================== 响应类型定义 ==================

// openaiChatResponse OpenAI Chat Completion 响应
type openaiChatResponse struct {
	ID      string `json:"id"`
	Object  string `json:"object"`
	Created int64  `json:"created"`
	Model   string `json:"model"`
	Choices []struct {
		Index   int `json:"index"`
		Message struct {
			Role    string `json:"role"`
			Content string `json:"content"`
		} `json:"message"`
		FinishReason string `json:"finish_reason"`
	} `json:"choices"`
	Usage struct {
		PromptTokens     int `json:"prompt_tokens"`
		CompletionTokens int `json:"completion_tokens"`
		TotalTokens      int `json:"total_tokens"`
	} `json:"usage"`
	Error openaiError `json:"error"`
}

// openaiCompletionResponse OpenAI Completion 响应（旧版 API）
type openaiCompletionResponse struct {
	ID      string `json:"id"`
	Object  string `json:"object"`
	Created int64  `json:"created"`
	Model   string `json:"model"`
	Choices []struct {
		Text         string `json:"text"`
		Index        int    `json:"index"`
		FinishReason string `json:"finish_reason"`
	} `json:"choices"`
	Usage struct {
		PromptTokens     int `json:"prompt_tokens"`
		CompletionTokens int `json:"completion_tokens"`
		TotalTokens      int `json:"total_tokens"`
	} `json:"usage"`
	Error openaiError `json:"error"`
}

// openaiImageResponse OpenAI Image Generation 响应
type openaiImageResponse struct {
	Created int64 `json:"created"`
	Data    []struct {
		URL     string `json:"url"`
		B64JSON string `json:"b64_json"`
	} `json:"data"`
	Error openaiError `json:"error"`
}

// openaiErrorResponse OpenAI 错误响应
type openaiErrorResponse struct {
	Error openaiError `json:"error"`
}

// openaiError OpenAI 错误信息
type openaiError struct {
	Message string `json:"message"`
	Type    string `json:"type"`
	Param   string `json:"param"`
	Code    string `json:"code"`
}

