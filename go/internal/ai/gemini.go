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

// GeminiProvider Google Gemini AI 提供商实现
type GeminiProvider struct {
	apiKey     string
	baseURL    string
	httpClient *http.Client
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

	// 检查错误
	if geminiResp.Error.Message != "" {
		return nil, NewProviderError(ProviderGemini, geminiResp.Error.Code, geminiResp.Error.Message)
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
		req.Model = "gemini-2.0-flash-preview-image-generation"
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

	// 检查错误
	if geminiResp.Error.Message != "" {
		return nil, NewProviderError(ProviderGemini, geminiResp.Error.Code, geminiResp.Error.Message)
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

	// 检查错误
	if geminiResp.Error.Message != "" {
		return nil, NewProviderError(ProviderGemini, geminiResp.Error.Code, geminiResp.Error.Message)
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

// ================== 绘本故事生成（高级功能） ==================

// GenerateStory 生成完整的绘本故事
func (p *GeminiProvider) GenerateStory(ctx context.Context, req *StoryRequest) (*StoryResponse, error) {
	// 构建故事生成提示词
	prompt := buildStoryPrompt(req)
	
	// 构建 JSON Schema
	jsonSchema := map[string]any{
		"type": "object",
		"properties": map[string]any{
			"title": map[string]any{"type": "string"},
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
		"required": []string{"title", "pages"},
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

	return &story, nil
}

// ================== 辅助方法 ==================

// doRequest 发送 HTTP 请求
func (p *GeminiProvider) doRequest(ctx context.Context, url string, payload any) ([]byte, error) {
	payloadBytes, err := json.Marshal(payload)
	if err != nil {
		return nil, NewProviderError(ProviderGemini, "MARSHAL_ERROR", fmt.Sprintf("序列化请求失败: %v", err))
	}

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
		PromptTokenCount int `json:"promptTokenCount"`
		CandidatesTokenCount int `json:"candidatesTokenCount"`
		TotalTokenCount int `json:"totalTokenCount"`
	} `json:"usageMetadata"`
	Error struct {
		Code    string `json:"code"`
		Message string `json:"message"`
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
	} `json:"candidates"`
	Error struct {
		Code    string `json:"code"`
		Message string `json:"message"`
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
	} `json:"candidates"`
	Error struct {
		Code    string `json:"code"`
		Message string `json:"message"`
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
为每一页提供：
1. textCn: 中文故事内容（2-3 句）
2. textEn: 对应的英文翻译（简单易懂）
3. imagePrompt: 该页插图的详细英文描述（用于 AI 绘画，包含角色动作、表情、场景细节）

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

