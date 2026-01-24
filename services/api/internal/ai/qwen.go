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

// QwenProvider 阿里千问提供商
type QwenProvider struct {
	apiKey     string
	baseURL    string
	httpClient *http.Client
	tunnel     *TunnelClient
}

// 阿里云灵积 API 基础 URL
const (
	defaultQwenBaseURL = "https://dashscope.aliyuncs.com/api/v1"
)

// Qwen 模型常量
const (
	// 文本模型
	QwenModelTurbo     = "qwen-turbo"
	QwenModelPlus      = "qwen-plus"
	QwenModelMax       = "qwen-max"
	QwenModelLong      = "qwen-long"
	QwenModelCoderPlus = "qwen-coder-plus"

	// 图像模型
	QwenModelWanxV1 = "wanx-v1"
	QwenModelWanxV2 = "wanx2.1-t2i-turbo"

	// 语音模型
	QwenModelCosyVoice = "cosyvoice-v1"
	QwenModelSambert   = "sambert-zhichu-v1"
)

// NewQwenProvider 创建千问提供商
func NewQwenProvider(apiKey string, baseURL string, tunnel *TunnelClient) *QwenProvider {
	if baseURL == "" {
		baseURL = defaultQwenBaseURL
	}

	return &QwenProvider{
		apiKey:  apiKey,
		baseURL: baseURL,
		httpClient: &http.Client{
			Timeout: 120 * time.Second,
		},
		tunnel: tunnel,
	}
}

// Name 返回提供商名称
func (p *QwenProvider) Name() ProviderName {
	return ProviderQwen
}

// Supports 检查是否支持某场景
func (p *QwenProvider) Supports(scene Scene) bool {
	switch scene {
	case SceneText, SceneImage, SceneAudio:
		return true
	default:
		return false
	}
}

// SupportsReferenceMode 是否支持原生参考图模式（千问暂不支持）
func (p *QwenProvider) SupportsReferenceMode() bool {
	return false
}

// ListModels 获取可用模型列表
func (p *QwenProvider) ListModels(ctx context.Context) ([]ModelInfo, error) {
	// 返回预定义的模型列表
	return []ModelInfo{
		// 文本模型
		{ModelID: QwenModelMax, DisplayName: "Qwen Max (最新版)", Scene: string(SceneText), Description: "通义千问旗舰级模型，能力最强，适合复杂任务"},
		{ModelID: QwenModelPlus, DisplayName: "Qwen Plus (最新版)", Scene: string(SceneText), Description: "通义千问均衡模型，性能与速度的平衡，适合大多数任务"},
		{ModelID: QwenModelTurbo, DisplayName: "Qwen Turbo (最新版)", Scene: string(SceneText), Description: "通义千问轻量级模型，速度快，成本低"},
		{ModelID: QwenModelLong, DisplayName: "Qwen Long", Scene: string(SceneText), Description: "通义千问长文本模型，支持超长上下文 (10M Tokens)"},
		{ModelID: QwenModelCoderPlus, DisplayName: "Qwen Coder Plus", Scene: string(SceneText), Description: "通义千问代码专门模型，擅长编程与技术任务"},

		// 图像模型
		{ModelID: QwenModelWanxV2, DisplayName: "通义万相 V2 Turbo", Scene: string(SceneImage), Description: "通义万相最新版文生图模型，生成速度快，质量高"},
		{ModelID: QwenModelWanxV1, DisplayName: "通义万相 V1", Scene: string(SceneImage), Description: "通义万相经典版文生图模型"},

		// 语音模型
		{ModelID: QwenModelCosyVoice, DisplayName: "CosyVoice", Scene: string(SceneAudio), Description: "阿里云 CosyVoice 大模型语音合成，效果自然"},
		{ModelID: QwenModelSambert, DisplayName: "Sambert", Scene: string(SceneAudio), Description: "阿里云 Sambert 传统语音合成"},
	}, nil
}

// ================== 文本生成 ==================

// qwenTextRequest 千问文本生成请求结构
type qwenTextRequest struct {
	Model      string              `json:"model"`
	Input      qwenTextInput       `json:"input"`
	Parameters *qwenTextParameters `json:"parameters,omitempty"`
}

type qwenTextInput struct {
	Messages []qwenMessage `json:"messages"`
}

type qwenMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type qwenTextParameters struct {
	ResultFormat string  `json:"result_format,omitempty"`
	Temperature  float64 `json:"temperature,omitempty"`
	MaxTokens    int     `json:"max_tokens,omitempty"`
}

// qwenTextResponse 千问文本生成响应结构
type qwenTextResponse struct {
	RequestID string `json:"request_id"`
	Output    struct {
		Text         string `json:"text"`
		FinishReason string `json:"finish_reason"`
		Choices      []struct {
			FinishReason string `json:"finish_reason"`
			Message      struct {
				Role    string `json:"role"`
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	} `json:"output"`
	Usage struct {
		InputTokens  int `json:"input_tokens"`
		OutputTokens int `json:"output_tokens"`
		TotalTokens  int `json:"total_tokens"`
	} `json:"usage"`
	Code    string `json:"code,omitempty"`
	Message string `json:"message,omitempty"`
}

// GenerateText 生成文本内容
func (p *QwenProvider) GenerateText(ctx context.Context, req *TextRequest) (*TextResponse, error) {
	model := req.Model
	if model == "" {
		model = QwenModelTurbo
	}

	messages := []qwenMessage{}
	if req.SystemPrompt != "" {
		messages = append(messages, qwenMessage{Role: "system", Content: req.SystemPrompt})
	}
	messages = append(messages, qwenMessage{Role: "user", Content: req.Prompt})

	qwenReq := qwenTextRequest{
		Model: model,
		Input: qwenTextInput{Messages: messages},
		Parameters: &qwenTextParameters{
			ResultFormat: "message",
		},
	}

	if req.Temperature > 0 {
		qwenReq.Parameters.Temperature = req.Temperature
	}
	if req.MaxTokens > 0 {
		qwenReq.Parameters.MaxTokens = req.MaxTokens
	}

	body, err := json.Marshal(qwenReq)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %w", err)
	}

	url := p.baseURL + "/services/aigc/text-generation/generation"
	respBody, err := p.doRequest(ctx, "POST", url, body)
	if err != nil {
		return nil, err
	}

	var qwenResp qwenTextResponse
	if err := json.Unmarshal(respBody, &qwenResp); err != nil {
		return nil, fmt.Errorf("解析响应失败: %w", err)
	}

	if qwenResp.Code != "" {
		return nil, NewProviderError(ProviderQwen, qwenResp.Code, qwenResp.Message)
	}

	content := ""
	finishReason := ""
	if len(qwenResp.Output.Choices) > 0 {
		content = qwenResp.Output.Choices[0].Message.Content
		finishReason = qwenResp.Output.Choices[0].FinishReason
	} else if qwenResp.Output.Text != "" {
		content = qwenResp.Output.Text
		finishReason = qwenResp.Output.FinishReason
	}

	return &TextResponse{
		Content:      content,
		FinishReason: finishReason,
		TokensUsed:   qwenResp.Usage.TotalTokens,
	}, nil
}

// ================== 图像生成 ==================

// qwenImageRequest 千问图像生成请求
type qwenImageRequest struct {
	Model      string               `json:"model"`
	Input      qwenImageInput       `json:"input"`
	Parameters *qwenImageParameters `json:"parameters,omitempty"`
}

type qwenImageInput struct {
	Prompt         string `json:"prompt"`
	NegativePrompt string `json:"negative_prompt,omitempty"`
}

type qwenImageParameters struct {
	Style string `json:"style,omitempty"`
	Size  string `json:"size,omitempty"`
	N     int    `json:"n,omitempty"`
}

// qwenImageTaskResponse 图像生成任务响应
type qwenImageTaskResponse struct {
	RequestID string `json:"request_id"`
	Output    struct {
		TaskID     string `json:"task_id"`
		TaskStatus string `json:"task_status"`
		Results    []struct {
			URL string `json:"url"`
		} `json:"results"`
	} `json:"output"`
	Code    string `json:"code,omitempty"`
	Message string `json:"message,omitempty"`
}

// isQwenImageModel 判断是否为 qwen-image 系列模型
func isQwenImageModel(model string) bool {
	return model == "qwen-image" || model == "qwen-image-plus" ||
		model == "qwen-image-max" || model == "qwen-image-plus-2026-01-09" ||
		model == "qwen-image-max-2025-12-30"
}

// qwenImageSyncRequest qwen-image 同步请求结构
type qwenImageSyncRequest struct {
	Model string             `json:"model"`
	Input qwenImageSyncInput `json:"input"`
}

type qwenImageSyncInput struct {
	Messages []qwenImageMessage `json:"messages"`
}

type qwenImageMessage struct {
	Role    string                 `json:"role"`
	Content []qwenImageContentItem `json:"content"`
}

type qwenImageContentItem struct {
	Type string `json:"type"`
	Text string `json:"text,omitempty"`
}

// qwenImageSyncResponse qwen-image 同步响应结构
type qwenImageSyncResponse struct {
	RequestID string `json:"request_id"`
	Output    struct {
		Choices []struct {
			FinishReason string `json:"finish_reason"`
			Message      struct {
				Role    string `json:"role"`
				Content []struct {
					Image string `json:"image,omitempty"` // 图像 URL
				} `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	} `json:"output"`
	Code    string `json:"code,omitempty"`
	Message string `json:"message,omitempty"`
}

// GenerateImage 生成图像
func (p *QwenProvider) GenerateImage(ctx context.Context, req *ImageRequest) (*ImageResponse, error) {
	model := req.Model
	if model == "" {
		model = QwenModelWanxV2
	}

	// 根据模型类型选择不同的 API
	if isQwenImageModel(model) {
		return p.generateImageWithQwenImage(ctx, req, model)
	}
	return p.generateImageWithWanx(ctx, req, model)
}

// generateImageWithQwenImage 使用 qwen-image 模型生成图像（同步）
func (p *QwenProvider) generateImageWithQwenImage(ctx context.Context, req *ImageRequest, model string) (*ImageResponse, error) {
	// 构建请求
	qwenReq := qwenImageSyncRequest{
		Model: model,
		Input: qwenImageSyncInput{
			Messages: []qwenImageMessage{
				{
					Role: "user",
					Content: []qwenImageContentItem{
						{Type: "text", Text: req.Prompt},
					},
				},
			},
		},
	}

	body, err := json.Marshal(qwenReq)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %w", err)
	}

	// qwen-image 使用同步接口
	url := p.baseURL + "/services/aigc/multimodal-generation/generation"
	respBody, err := p.doRequest(ctx, "POST", url, body)
	if err != nil {
		return nil, err
	}

	var syncResp qwenImageSyncResponse
	if err := json.Unmarshal(respBody, &syncResp); err != nil {
		return nil, fmt.Errorf("解析响应失败: %w, body: %s", err, string(respBody))
	}

	if syncResp.Code != "" {
		return nil, NewProviderError(ProviderQwen, syncResp.Code, syncResp.Message)
	}

	// 提取图像 URL
	if len(syncResp.Output.Choices) > 0 {
		for _, content := range syncResp.Output.Choices[0].Message.Content {
			if content.Image != "" {
				imageURL := content.Image
				imageData, err := p.downloadImage(ctx, imageURL)
				if err != nil {
					return &ImageResponse{
						ImageURL: imageURL,
						MimeType: "image/png",
					}, nil
				}

				return &ImageResponse{
					ImageURL:    imageURL,
					ImageBase64: base64.StdEncoding.EncodeToString(imageData),
					MimeType:    "image/png",
				}, nil
			}
		}
	}

	return nil, NewProviderError(ProviderQwen, "NO_RESULT", fmt.Sprintf("图像生成无结果, 响应: %s", string(respBody)))
}

// generateImageWithWanx 使用万相模型生成图像（异步）
func (p *QwenProvider) generateImageWithWanx(ctx context.Context, req *ImageRequest, model string) (*ImageResponse, error) {
	size := req.Size
	if size == "" {
		size = "1024*1024"
	}

	qwenReq := qwenImageRequest{
		Model: model,
		Input: qwenImageInput{
			Prompt: req.Prompt,
		},
		Parameters: &qwenImageParameters{
			Size: size,
			N:    1,
		},
	}

	if req.Style != "" {
		qwenReq.Parameters.Style = req.Style
	}

	body, err := json.Marshal(qwenReq)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %w", err)
	}

	// 提交异步任务
	url := p.baseURL + "/services/aigc/text2image/image-synthesis"
	respBody, err := p.doRequestAsync(ctx, "POST", url, body)
	if err != nil {
		return nil, err
	}

	var taskResp qwenImageTaskResponse
	if err := json.Unmarshal(respBody, &taskResp); err != nil {
		return nil, fmt.Errorf("解析响应失败: %w", err)
	}

	if taskResp.Code != "" {
		return nil, NewProviderError(ProviderQwen, taskResp.Code, taskResp.Message)
	}

	// 轮询任务状态
	taskID := taskResp.Output.TaskID
	result, err := p.pollImageTask(ctx, taskID)
	if err != nil {
		return nil, err
	}

	// 下载图片并转为 base64
	if len(result.Output.Results) > 0 && result.Output.Results[0].URL != "" {
		imageURL := result.Output.Results[0].URL
		imageData, err := p.downloadImage(ctx, imageURL)
		if err != nil {
			// 如果下载失败，直接返回 URL
			return &ImageResponse{
				ImageURL: imageURL,
				MimeType: "image/png",
			}, nil
		}

		return &ImageResponse{
			ImageURL:    imageURL,
			ImageBase64: base64.StdEncoding.EncodeToString(imageData),
			MimeType:    "image/png",
		}, nil
	}

	return nil, NewProviderError(ProviderQwen, "NO_RESULT", "图像生成无结果")
}

// pollImageTask 轮询图像生成任务
func (p *QwenProvider) pollImageTask(ctx context.Context, taskID string) (*qwenImageTaskResponse, error) {
	url := p.baseURL + "/tasks/" + taskID

	maxAttempts := 60 // 最多等待 60 秒
	for i := 0; i < maxAttempts; i++ {
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(1 * time.Second):
		}

		respBody, err := p.doRequest(ctx, "GET", url, nil)
		if err != nil {
			continue
		}

		var taskResp qwenImageTaskResponse
		if err := json.Unmarshal(respBody, &taskResp); err != nil {
			continue
		}

		if taskResp.Code != "" {
			return nil, NewProviderError(ProviderQwen, taskResp.Code, taskResp.Message)
		}

		switch taskResp.Output.TaskStatus {
		case "SUCCEEDED":
			return &taskResp, nil
		case "FAILED":
			return nil, NewProviderError(ProviderQwen, "TASK_FAILED", "图像生成任务失败")
		case "PENDING", "RUNNING":
			continue
		}
	}

	return nil, NewProviderError(ProviderQwen, "TIMEOUT", "图像生成任务超时")
}

// downloadImage 下载图片
func (p *QwenProvider) downloadImage(ctx context.Context, imageURL string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", imageURL, nil)
	if err != nil {
		return nil, err
	}

	resp, err := p.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	return io.ReadAll(resp.Body)
}

// ================== 语音生成 ==================

// qwenAudioRequest 千问语音合成请求（旧版 Sambert/CosyVoice）
type qwenAudioRequest struct {
	Model      string               `json:"model"`
	Input      qwenAudioInput       `json:"input"`
	Parameters *qwenAudioParameters `json:"parameters,omitempty"`
}

type qwenAudioInput struct {
	Text  string `json:"text"`
	Voice string `json:"voice,omitempty"`
}

type qwenAudioParameters struct {
	SampleRate int     `json:"sample_rate,omitempty"`
	Format     string  `json:"format,omitempty"`
	Rate       float64 `json:"rate,omitempty"`
}

// qwen3TTSRequest Qwen3 TTS 请求结构（新版 API）
type qwen3TTSRequest struct {
	Model string          `json:"model"`
	Input qwen3TTSInput   `json:"input"`
}

type qwen3TTSInput struct {
	Text         string `json:"text"`
	Voice        string `json:"voice,omitempty"`
	LanguageType string `json:"language_type,omitempty"`
}

// qwen3TTSResponse Qwen3 TTS 响应结构
type qwen3TTSResponse struct {
	RequestID string `json:"request_id"`
	Output    struct {
		Audio struct {
			URL       string `json:"url"`       // 音频文件 URL
			Data      string `json:"data"`      // base64 编码的音频（可能为空）
			ID        string `json:"id"`        // 音频 ID
			ExpiresAt int64  `json:"expires_at"` // 过期时间戳
		} `json:"audio"`
		FinishReason string `json:"finish_reason"`
	} `json:"output"`
	Usage struct {
		Characters int `json:"characters"`
	} `json:"usage"`
	Code    string `json:"code,omitempty"`
	Message string `json:"message,omitempty"`
}

// qwenAudioResponse 语音合成响应（旧版）
type qwenAudioResponse struct {
	RequestID string `json:"request_id"`
	Output    struct {
		Audio string `json:"audio"` // base64 编码的音频
	} `json:"output"`
	Code    string `json:"code,omitempty"`
	Message string `json:"message,omitempty"`
}

// Qwen 语音类型（旧版 CosyVoice/Sambert）
var qwenVoiceMap = map[string]string{
	"female":       "longxiaochun",
	"male":         "longxiaoxia",
	"child":        "longtong",
	"longxiaochun": "longxiaochun",
	"longxiaoxia":  "longxiaoxia",
	"longtong":     "longtong",
	"longlaotou":   "longlaotou",
	"longshu":      "longshu",
}

// Qwen3 TTS 可用音色
var qwen3VoiceMap = map[string]string{
	"female":  "Cherry",
	"male":    "Ethan",
	"child":   "Li",
	"Cherry":  "Cherry",
	"Serena":  "Serena",
	"Ethan":   "Ethan",
	"Dylan":   "Dylan",
	"Jada":    "Jada",
	"Li":      "Li",
	"Marcus":  "Marcus",
	"Roy":     "Roy",
	"Peter":   "Peter",
}

// isQwen3TTSModel 判断是否为 Qwen3 TTS 系列模型
func isQwen3TTSModel(model string) bool {
	return len(model) >= 9 && model[:9] == "qwen3-tts"
}

// isRealtimeTTSModel 判断是否为实时 TTS 模型（需要 WebSocket）
// 例如: qwen3-tts-vc-realtime-2025-11-27
func isRealtimeTTSModel(model string) bool {
	return strings.Contains(model, "realtime")
}

// isVoiceCloningModel 判断是否为声音复刻模型
func isVoiceCloningModel(model string) bool {
	return len(model) >= 12 && model[:12] == "qwen3-tts-vc"
}

// GenerateAudio 生成语音
func (p *QwenProvider) GenerateAudio(ctx context.Context, req *AudioRequest) (*AudioResponse, error) {
	model := req.Model
	if model == "" {
		model = QwenModelCosyVoice
	}

	// 检查是否为声音复刻模型（包含 realtime）
	// 如果是复刻模型且提供了自定义 voice_id，则使用复刻音色 TTS
	if isVoiceCloningModel(model) || isRealtimeTTSModel(model) {
		// 复刻音色需要提供 voice_id
		if req.Voice == "" {
			return nil, NewProviderError(ProviderQwen, "MISSING_VOICE_ID",
				"使用声音复刻模型需要提供复刻音色的 voice_id")
		}
		return p.generateAudioWithVoiceCloning(ctx, req, model)
	}

	// 根据模型类型选择不同的 API
	if isQwen3TTSModel(model) {
		return p.generateAudioWithQwen3TTS(ctx, req, model)
	}
	return p.generateAudioWithLegacyTTS(ctx, req, model)
}

// generateAudioWithQwen3TTS 使用 Qwen3 TTS API 生成语音（新版）
func (p *QwenProvider) generateAudioWithQwen3TTS(ctx context.Context, req *AudioRequest, model string) (*AudioResponse, error) {
	voice := req.Voice
	if mapped, ok := qwen3VoiceMap[voice]; ok {
		voice = mapped
	}
	if voice == "" {
		voice = "Cherry" // 默认音色
	}

	qwenReq := qwen3TTSRequest{
		Model: model,
		Input: qwen3TTSInput{
			Text:         req.Text,
			Voice:        voice,
			LanguageType: "Auto", // 自动检测语言
		},
	}

	body, err := json.Marshal(qwenReq)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %w", err)
	}

	// Qwen3 TTS 使用多模态生成接口
	url := p.baseURL + "/services/aigc/multimodal-generation/generation"
	respBody, err := p.doRequest(ctx, "POST", url, body)
	if err != nil {
		return nil, err
	}

	var qwenResp qwen3TTSResponse
	if err := json.Unmarshal(respBody, &qwenResp); err != nil {
		return nil, fmt.Errorf("解析响应失败: %w, body: %s", err, string(respBody))
	}

	if qwenResp.Code != "" {
		return nil, NewProviderError(ProviderQwen, qwenResp.Code, qwenResp.Message)
	}

	// 提取音频数据 - 优先使用 URL，如果有 base64 数据则使用 base64
	if qwenResp.Output.Audio.URL != "" {
		// 下载音频文件并转为 base64
		audioData, err := p.downloadImage(ctx, qwenResp.Output.Audio.URL)
		if err != nil {
			// 下载失败，返回 URL
			return &AudioResponse{
				AudioURL: qwenResp.Output.Audio.URL,
				MimeType: "audio/wav",
			}, nil
		}
		return &AudioResponse{
			AudioBase64: base64.StdEncoding.EncodeToString(audioData),
			AudioURL:    qwenResp.Output.Audio.URL,
			MimeType:    "audio/wav",
		}, nil
	}

	if qwenResp.Output.Audio.Data != "" {
		return &AudioResponse{
			AudioBase64: qwenResp.Output.Audio.Data,
			MimeType:    "audio/wav",
		}, nil
	}

	return nil, NewProviderError(ProviderQwen, "NO_RESULT", fmt.Sprintf("语音合成无结果, 响应: %s", string(respBody)))
}

// generateAudioWithLegacyTTS 使用旧版 TTS API 生成语音（Sambert/CosyVoice）
func (p *QwenProvider) generateAudioWithLegacyTTS(ctx context.Context, req *AudioRequest, model string) (*AudioResponse, error) {
	voice := req.Voice
	if mapped, ok := qwenVoiceMap[voice]; ok {
		voice = mapped
	}
	if voice == "" {
		voice = "longxiaochun"
	}

	qwenReq := qwenAudioRequest{
		Model: model,
		Input: qwenAudioInput{
			Text:  req.Text,
			Voice: voice,
		},
		Parameters: &qwenAudioParameters{
			SampleRate: 16000,
			Format:     "mp3",
		},
	}

	if req.Speed > 0 {
		qwenReq.Parameters.Rate = req.Speed
	}

	body, err := json.Marshal(qwenReq)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %w", err)
	}

	url := p.baseURL + "/services/aigc/speech-synthesis/synthesis"
	respBody, err := p.doRequest(ctx, "POST", url, body)
	if err != nil {
		return nil, err
	}

	var qwenResp qwenAudioResponse
	if err := json.Unmarshal(respBody, &qwenResp); err != nil {
		return nil, fmt.Errorf("解析响应失败: %w", err)
	}

	if qwenResp.Code != "" {
		return nil, NewProviderError(ProviderQwen, qwenResp.Code, qwenResp.Message)
	}

	return &AudioResponse{
		AudioBase64: qwenResp.Output.Audio,
		MimeType:    "audio/mp3",
	}, nil
}

// ================== 图像编辑 ==================

// isQwenImageEditModel 判断是否为 qwen-image-edit 系列模型
func isQwenImageEditModel(model string) bool {
	return model == "qwen-image-edit" ||
		model == "qwen-image-edit-plus" ||
		model == "qwen-image-edit-max"
}

// qwenImageEditContentItem 图像编辑内容项
type qwenImageEditContentItem struct {
	Image string `json:"image,omitempty"` // 图像 URL
	Text  string `json:"text,omitempty"`  // 文本指令
}

// qwenImageEditMessage 图像编辑消息
type qwenImageEditMessage struct {
	Role    string                     `json:"role"`
	Content []qwenImageEditContentItem `json:"content"`
}

// qwenImageEditInput 图像编辑输入
type qwenImageEditInput struct {
	Messages []qwenImageEditMessage `json:"messages"`
}

// qwenImageEditRequest 图像编辑请求
type qwenImageEditRequest struct {
	Model string             `json:"model"`
	Input qwenImageEditInput `json:"input"`
}

// EditImage 编辑图像（使用 qwen-image-edit 模型）
func (p *QwenProvider) EditImage(ctx context.Context, req *ImageEditRequest) (*ImageResponse, error) {
	model := req.Model
	if model == "" {
		model = "qwen-image-edit-plus" // 默认使用 plus 模型
	}

	// 构建请求
	qwenReq := qwenImageEditRequest{
		Model: model,
		Input: qwenImageEditInput{
			Messages: []qwenImageEditMessage{
				{
					Role: "user",
					Content: []qwenImageEditContentItem{
						{Image: req.SourceImageURL},
						{Text: req.Instruction},
					},
				},
			},
		},
	}

	body, err := json.Marshal(qwenReq)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %w", err)
	}

	// 使用多模态生成接口
	url := p.baseURL + "/services/aigc/multimodal-generation/generation"
	respBody, err := p.doRequest(ctx, "POST", url, body)
	if err != nil {
		return nil, err
	}

	// 复用 qwen-image 的响应解析
	var syncResp qwenImageSyncResponse
	if err := json.Unmarshal(respBody, &syncResp); err != nil {
		return nil, fmt.Errorf("解析响应失败: %w, body: %s", err, string(respBody))
	}

	if syncResp.Code != "" {
		return nil, NewProviderError(ProviderQwen, syncResp.Code, syncResp.Message)
	}

	// 提取图像 URL
	if len(syncResp.Output.Choices) > 0 {
		for _, content := range syncResp.Output.Choices[0].Message.Content {
			if content.Image != "" {
				imageURL := content.Image
				imageData, err := p.downloadImage(ctx, imageURL)
				if err != nil {
					return &ImageResponse{
						ImageURL: imageURL,
						MimeType: "image/png",
					}, nil
				}

				return &ImageResponse{
					ImageURL:    imageURL,
					ImageBase64: base64.StdEncoding.EncodeToString(imageData),
					MimeType:    "image/png",
				}, nil
			}
		}
	}

	return nil, NewProviderError(ProviderQwen, "NO_RESULT", fmt.Sprintf("图像编辑无结果, 响应: %s", string(respBody)))
}

// ================== 参考图相关（不支持） ==================

// GenerateCharacterImage 生成角色参考图（千问暂不支持，使用通用图像生成）
func (p *QwenProvider) GenerateCharacterImage(ctx context.Context, req *CharacterImageRequest) (*CharacterImageResponse, error) {
	// 构建提示词
	prompt := fmt.Sprintf("Character reference sheet, %s, %s style, full body, multiple angles, white background, high quality",
		req.Description, req.ArtStyle)

	imageReq := &ImageRequest{
		Prompt: prompt,
		Model:  req.Model,
		Style:  req.ArtStyle,
	}

	imageResp, err := p.GenerateImage(ctx, imageReq)
	if err != nil {
		return nil, err
	}

	return &CharacterImageResponse{
		ImageBase64: imageResp.ImageBase64,
		MimeType:    imageResp.MimeType,
		Traits:      req.Description,
	}, nil
}

// GenerateImageWithRef 使用参考图生成图像（千问暂不支持原生参考图）
func (p *QwenProvider) GenerateImageWithRef(ctx context.Context, req *ImageRequestWithRef) (*ImageResponse, error) {
	// 千问不支持原生参考图模式，直接使用普通图像生成
	// 可以在提示词中描述角色特征
	return p.GenerateImage(ctx, &req.ImageRequest)
}

// ================== HTTP 请求工具 ==================

// doRequest 发送 HTTP 请求
func (p *QwenProvider) doRequest(ctx context.Context, method, url string, body []byte) ([]byte, error) {
	var req *http.Request
	var err error

	if body != nil {
		req, err = http.NewRequestWithContext(ctx, method, url, bytes.NewReader(body))
	} else {
		req, err = http.NewRequestWithContext(ctx, method, url, nil)
	}
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %w", err)
	}

	req.Header.Set("Authorization", "Bearer "+p.apiKey)
	req.Header.Set("Content-Type", "application/json")

	// 使用隧道或直连
	client := p.httpClient
	if p.tunnel != nil {
		// TODO: 通过隧道发送请求
	}

	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("请求失败: %w", err)
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("读取响应失败: %w", err)
	}

	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("API 错误 (HTTP %d): %s", resp.StatusCode, string(respBody))
	}

	return respBody, nil
}

// doRequestAsync 发送异步请求（用于图像生成）
func (p *QwenProvider) doRequestAsync(ctx context.Context, method, url string, body []byte) ([]byte, error) {
	var req *http.Request
	var err error

	if body != nil {
		req, err = http.NewRequestWithContext(ctx, method, url, bytes.NewReader(body))
	} else {
		req, err = http.NewRequestWithContext(ctx, method, url, nil)
	}
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %w", err)
	}

	req.Header.Set("Authorization", "Bearer "+p.apiKey)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-DashScope-Async", "enable") // 启用异步模式

	client := p.httpClient
	if p.tunnel != nil {
		// TODO: 通过隧道发送请求
	}

	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("请求失败: %w", err)
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("读取响应失败: %w", err)
	}

	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("API 错误 (HTTP %d): %s", resp.StatusCode, string(respBody))
	}

	return respBody, nil
}

// ================== 声音复刻 ==================

// VoiceEnrollmentRequest 音色注册请求
type VoiceEnrollmentRequest struct {
	AudioData     string `json:"audio_data"`     // 音频数据：URL 或 Data URL 格式 (data:audio/wav;base64,xxx)
	PreferredName string `json:"preferred_name"` // 自定义音色名称
	TargetModel   string `json:"target_model"`   // 目标 TTS 模型，默认 qwen3-tts-vc-realtime-2025-11-27
	Text          string `json:"text"`           // 可选，音频对应文本
	Language      string `json:"language"`       // 可选，语种（zh/en）
}

// VoiceEnrollmentResponse 音色注册响应
type VoiceEnrollmentResponse struct {
	VoiceID     string `json:"voice_id"`     // 生成的音色 ID
	TargetModel string `json:"target_model"` // 目标模型
	RequestID   string `json:"request_id"`
}

// qwenVoiceEnrollmentRequest 千问音色注册 API 请求结构
type qwenVoiceEnrollmentRequest struct {
	Model string                   `json:"model"`
	Input qwenVoiceEnrollmentInput `json:"input"`
}

// qwenVoiceAudioInput 音频输入（URL 格式）
type qwenVoiceAudioInput struct {
	Data string `json:"data"` // 音频 URL
}

type qwenVoiceEnrollmentInput struct {
	Action        string               `json:"action"`                   // create / delete
	Audio         *qwenVoiceAudioInput `json:"audio,omitempty"`          // 音频 URL 对象
	PreferredName string               `json:"preferred_name,omitempty"` // 自定义音色名称
	TargetModel   string               `json:"target_model,omitempty"`   // 目标 TTS 模型
	Text          string               `json:"text,omitempty"`           // 音频对应文本（可选）
	Language      string               `json:"language,omitempty"`       // 语种（可选）
	Voice         string               `json:"voice,omitempty"`          // 删除时使用的音色 ID
}

// qwenVoiceEnrollmentResponse 千问音色注册响应结构
type qwenVoiceEnrollmentResponse struct {
	RequestID string `json:"request_id"`
	Output    struct {
		Voice       string `json:"voice"`        // 生成的音色 ID
		TargetModel string `json:"target_model"` // 目标模型
	} `json:"output"`
	Usage struct {
		Count int `json:"count"`
	} `json:"usage"`
	Code    string `json:"code,omitempty"`
	Message string `json:"message,omitempty"`
}

// EnrollVoice 注册复刻音色
func (p *QwenProvider) EnrollVoice(ctx context.Context, req *VoiceEnrollmentRequest) (*VoiceEnrollmentResponse, error) {
	targetModel := req.TargetModel
	if targetModel == "" {
		targetModel = "qwen3-tts-vc-realtime-2025-11-27"
	}

	qwenReq := qwenVoiceEnrollmentRequest{
		Model: "qwen-voice-enrollment",
		Input: qwenVoiceEnrollmentInput{
			Action: "create",
			Audio: &qwenVoiceAudioInput{
				Data: req.AudioData, // 支持 URL 或 Data URL 格式 (data:audio/wav;base64,xxx)
			},
			PreferredName: req.PreferredName,
			TargetModel:   targetModel,
			Text:          req.Text,
			Language:      req.Language,
		},
	}

	body, err := json.Marshal(qwenReq)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %w", err)
	}

	// 调试日志：打印请求内容（移除 audio data）
	debugReq := qwenReq
	if debugReq.Input.Audio != nil {
		audioData := debugReq.Input.Audio.Data
		if len(audioData) > 100 {
			debugReq.Input.Audio.Data = audioData[:50] + "... (truncated)"
		}
	}
	debugBody, _ := json.MarshalIndent(debugReq, "", "  ")
	fmt.Printf("🔍 [Qwen Voice Enrollment] 请求内容:\n%s\n", string(debugBody))

	// 使用声音复刻接口 (正确的 endpoint)
	url := p.baseURL + "/services/audio/tts/customization"
	respBody, err := p.doRequest(ctx, "POST", url, body)
	if err != nil {
		return nil, err
	}

	var qwenResp qwenVoiceEnrollmentResponse
	if err := json.Unmarshal(respBody, &qwenResp); err != nil {
		return nil, fmt.Errorf("解析响应失败: %w, body: %s", err, string(respBody))
	}

	if qwenResp.Code != "" {
		return nil, NewProviderError(ProviderQwen, qwenResp.Code, qwenResp.Message)
	}

	// 成功时返回生成的音色 ID
	return &VoiceEnrollmentResponse{
		VoiceID:     qwenResp.Output.Voice,
		TargetModel: qwenResp.Output.TargetModel,
		RequestID:   qwenResp.RequestID,
	}, nil
}

// DeleteVoice 删除复刻音色
func (p *QwenProvider) DeleteVoice(ctx context.Context, voiceID string) error {
	qwenReq := qwenVoiceEnrollmentRequest{
		Model: "qwen-voice-enrollment",
		Input: qwenVoiceEnrollmentInput{
			Action: "delete",
			Voice:  voiceID,
		},
	}

	body, err := json.Marshal(qwenReq)
	if err != nil {
		return fmt.Errorf("序列化请求失败: %w", err)
	}

	url := p.baseURL + "/services/audio/tts/customization"
	respBody, err := p.doRequest(ctx, "POST", url, body)
	if err != nil {
		return err
	}

	var qwenResp qwenVoiceEnrollmentResponse
	if err := json.Unmarshal(respBody, &qwenResp); err != nil {
		return fmt.Errorf("解析响应失败: %w, body: %s", err, string(respBody))
	}

	if qwenResp.Code != "" {
		return NewProviderError(ProviderQwen, qwenResp.Code, qwenResp.Message)
	}

	return nil
}

// ================== 复刻音色 TTS ==================

// qwenVoiceCloningTTSRequest 复刻音色 TTS 请求结构
type qwenVoiceCloningTTSRequest struct {
	Model string                      `json:"model"`
	Input qwenVoiceCloningTTSInput    `json:"input"`
}

type qwenVoiceCloningTTSInput struct {
	Text         string `json:"text"`                    // 要合成的文本
	Voice        string `json:"voice"`                   // 复刻音色 ID
	LanguageType string `json:"language_type,omitempty"` // 语言类型
}

// qwenVoiceCloningTTSResponse 复刻音色 TTS 响应结构
type qwenVoiceCloningTTSResponse struct {
	RequestID string `json:"request_id"`
	Output    struct {
		Audio struct {
			Data string `json:"data"` // Base64 编码的音频数据
			URL  string `json:"url"`  // 音频 URL（如果有）
		} `json:"audio"`
	} `json:"output"`
	Usage struct {
		Characters int `json:"characters"`
	} `json:"usage"`
	Code    string `json:"code,omitempty"`
	Message string `json:"message,omitempty"`
}

// generateAudioWithVoiceCloning 使用复刻音色生成语音
// 注意：qwen3-tts-vc-realtime 模型需要使用 WebSocket 流式 API，
// 当前实现使用 HTTP API，仅支持 qwen3-tts-flash 等非实时模型。
// 复刻音色合成目前通过将 voice_id 传递给标准 TTS API 来实现。
func (p *QwenProvider) generateAudioWithVoiceCloning(ctx context.Context, req *AudioRequest, model string) (*AudioResponse, error) {
	// 检查是否为实时模型（仅支持 WebSocket）
	if isRealtimeTTSModel(model) {
		return nil, NewProviderError(ProviderQwen, "UNSUPPORTED_MODEL",
			fmt.Sprintf("模型 %s 是实时流式模型，需要 WebSocket API 支持。当前系统仅支持 HTTP API。建议：请使用 qwen3-tts-flash 模型配合预设音色进行测试。", model))
	}

	qwenReq := qwenVoiceCloningTTSRequest{
		Model: model,
		Input: qwenVoiceCloningTTSInput{
			Text:         req.Text,
			Voice:        req.Voice, // 复刻音色 ID
			LanguageType: "Auto",    // 自动检测语言
		},
	}

	body, err := json.Marshal(qwenReq)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %w", err)
	}

	// 复刻音色 TTS 使用多模态生成接口（与 qwen3-tts 相同）
	url := p.baseURL + "/services/aigc/multimodal-generation/generation"
	respBody, err := p.doRequest(ctx, "POST", url, body)
	if err != nil {
		return nil, err
	}

	var qwenResp qwenVoiceCloningTTSResponse
	if err := json.Unmarshal(respBody, &qwenResp); err != nil {
		return nil, fmt.Errorf("解析响应失败: %w, body: %s", err, string(respBody))
	}

	if qwenResp.Code != "" {
		return nil, NewProviderError(ProviderQwen, qwenResp.Code, qwenResp.Message)
	}

	// 提取音频数据
	if qwenResp.Output.Audio.URL != "" {
		audioData, err := p.downloadImage(ctx, qwenResp.Output.Audio.URL)
		if err != nil {
			return &AudioResponse{
				AudioURL: qwenResp.Output.Audio.URL,
				MimeType: "audio/wav",
			}, nil
		}
		return &AudioResponse{
			AudioBase64: base64.StdEncoding.EncodeToString(audioData),
			AudioURL:    qwenResp.Output.Audio.URL,
			MimeType:    "audio/wav",
		}, nil
	}

	if qwenResp.Output.Audio.Data != "" {
		return &AudioResponse{
			AudioBase64: qwenResp.Output.Audio.Data,
			MimeType:    "audio/wav",
		}, nil
	}

	return nil, NewProviderError(ProviderQwen, "NO_RESULT", fmt.Sprintf("语音合成无结果, 响应: %s", string(respBody)))
}
