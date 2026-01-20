package ai

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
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

// GenerateImage 生成图像
func (p *QwenProvider) GenerateImage(ctx context.Context, req *ImageRequest) (*ImageResponse, error) {
	model := req.Model
	if model == "" {
		model = QwenModelWanxV2
	}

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

// qwenAudioRequest 千问语音合成请求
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

// qwenAudioResponse 语音合成响应
type qwenAudioResponse struct {
	RequestID string `json:"request_id"`
	Output    struct {
		Audio string `json:"audio"` // base64 编码的音频
	} `json:"output"`
	Code    string `json:"code,omitempty"`
	Message string `json:"message,omitempty"`
}

// Qwen 语音类型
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

// GenerateAudio 生成语音
func (p *QwenProvider) GenerateAudio(ctx context.Context, req *AudioRequest) (*AudioResponse, error) {
	model := req.Model
	if model == "" {
		model = QwenModelCosyVoice
	}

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
