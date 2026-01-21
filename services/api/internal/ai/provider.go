package ai

import (
	"context"
)

// Scene AI 场景类型
type Scene string

const (
	SceneText  Scene = "text"  // 文本生成
	SceneImage Scene = "image" // 图像生成
	SceneAudio Scene = "audio" // 语音生成
)

// ProviderName 提供商名称
type ProviderName string

const (
	ProviderGemini   ProviderName = "gemini"
	ProviderOpenAI   ProviderName = "openai"
	ProviderClaude   ProviderName = "claude"
	ProviderDeepSeek ProviderName = "deepseek"
	ProviderQwen     ProviderName = "qwen" // 阿里千问
)

// Provider AI 提供商接口
type Provider interface {
	// Name 返回提供商名称
	Name() ProviderName

	// GenerateText 生成文本内容
	GenerateText(ctx context.Context, req *TextRequest) (*TextResponse, error)

	// GenerateImage 生成图像
	GenerateImage(ctx context.Context, req *ImageRequest) (*ImageResponse, error)

	// GenerateAudio 生成语音
	GenerateAudio(ctx context.Context, req *AudioRequest) (*AudioResponse, error)

	// Supports 检查是否支持某场景
	Supports(scene Scene) bool

	// ListModels 获取可用模型列表
	ListModels(ctx context.Context) ([]ModelInfo, error)

	// ================== 角色参考图相关方法 ==================

	// GenerateCharacterImage 生成角色参考图
	GenerateCharacterImage(ctx context.Context, req *CharacterImageRequest) (*CharacterImageResponse, error)

	// GenerateImageWithRef 使用参考图生成图像
	GenerateImageWithRef(ctx context.Context, req *ImageRequestWithRef) (*ImageResponse, error)

	// SupportsReferenceMode 是否支持原生参考图模式
	SupportsReferenceMode() bool

	// ================== 图像编辑方法 ==================

	// EditImage 编辑图像（原始图+编辑指令）
	EditImage(ctx context.Context, req *ImageEditRequest) (*ImageResponse, error)
}

// ModelInfo 模型信息
type ModelInfo struct {
	ModelID     string `json:"model_id"`     // 模型 ID
	DisplayName string `json:"display_name"` // 显示名称
	Description string `json:"description"`  // 描述
	Scene       string `json:"scene"`        // 支持的场景：text, image, audio
	InputLimit  int    `json:"input_limit"`  // 输入 token 限制
	OutputLimit int    `json:"output_limit"` // 输出 token 限制
}

// ================== 请求/响应类型定义 ==================

// TextRequest 文本生成请求
type TextRequest struct {
	Prompt       string         `json:"prompt"`        // 提示词
	Model        string         `json:"model"`         // 模型名称
	SystemPrompt string         `json:"system_prompt"` // 系统提示（可选）
	MaxTokens    int            `json:"max_tokens"`    // 最大 token 数
	Temperature  float64        `json:"temperature"`   // 温度参数 (0.0-1.0)
	ResponseJSON bool           `json:"response_json"` // 是否返回 JSON 格式
	JSONSchema   map[string]any `json:"json_schema"`   // JSON Schema（可选）
	ExtraParams  map[string]any `json:"extra_params"`  // 额外参数
}

// TextResponse 文本生成响应
type TextResponse struct {
	Content      string `json:"content"`       // 生成的文本内容
	FinishReason string `json:"finish_reason"` // 结束原因
	TokensUsed   int    `json:"tokens_used"`   // 使用的 token 数
}

// ImageRequest 图像生成请求
type ImageRequest struct {
	Prompt      string `json:"prompt"`       // 图像描述提示词
	Model       string `json:"model"`        // 模型名称
	Style       string `json:"style"`        // 画风描述
	AspectRatio string `json:"aspect_ratio"` // 宽高比 (如 "1:1", "16:9")
	Quality     string `json:"quality"`      // 质量等级 (如 "standard", "hd")
	Size        string `json:"size"`         // 尺寸 (如 "1024x1024")
}

// ImageResponse 图像生成响应
type ImageResponse struct {
	ImageURL    string `json:"image_url"`    // 图像 URL（如果提供商返回 URL）
	ImageBase64 string `json:"image_base64"` // Base64 编码的图像数据
	MimeType    string `json:"mime_type"`    // MIME 类型 (如 "image/png")
}

// AudioRequest 语音生成请求
type AudioRequest struct {
	Text     string  `json:"text"`     // 要转换的文本
	Model    string  `json:"model"`    // 模型名称
	Voice    string  `json:"voice"`    // 声音类型
	Language string  `json:"language"` // 语言代码 (如 "zh-CN", "en-US")
	Speed    float64 `json:"speed"`    // 语速 (0.5-2.0)
}

// AudioResponse 语音生成响应
type AudioResponse struct {
	AudioURL    string  `json:"audio_url"`    // 音频 URL（如果提供商返回 URL）
	AudioBase64 string  `json:"audio_base64"` // Base64 编码的音频数据
	MimeType    string  `json:"mime_type"`    // MIME 类型 (如 "audio/mp3")
	Duration    float64 `json:"duration"`     // 音频时长（秒）
}

// ================== 图像编辑类型 ==================

// ImageEditRequest 图像编辑请求
type ImageEditRequest struct {
	SourceImageURL string `json:"source_image_url"` // 原始图像 URL
	Instruction    string `json:"instruction"`      // 编辑指令
	Model          string `json:"model"`            // 模型名称
}

// ================== 参考图相关类型 ==================

// ReferenceImage 参考图
type ReferenceImage struct {
	Data     []byte `json:"data"`      // 图片二进制数据
	MimeType string `json:"mime_type"` // MIME 类型
	Role     string `json:"role"`      // 角色名称（可选，用于标识）
}

// ImageRequestWithRef 带参考图的图像生成请求
type ImageRequestWithRef struct {
	ImageRequest
	ReferenceImages []ReferenceImage `json:"reference_images"` // 参考图列表
}

// CharacterImageRequest 角色参考图生成请求
type CharacterImageRequest struct {
	Name        string `json:"name"`        // 角色名称
	Description string `json:"description"` // 角色描述（外貌、性格、特征）
	ArtStyle    string `json:"art_style"`   // 画风
	Model       string `json:"model"`       // 模型名称
}

// CharacterImageResponse 角色参考图生成响应
type CharacterImageResponse struct {
	ImageBase64 string `json:"image_base64"` // Base64 编码的图像数据
	MimeType    string `json:"mime_type"`    // MIME 类型
	Traits      string `json:"traits"`       // AI 提取/生成的特征描述（可选）
}

// ================== 绘本生成专用类型 ==================

// StoryRequest 故事生成请求（绘本专用）
type StoryRequest struct {
	Age           string `json:"age"`            // 目标年龄
	Theme         string `json:"theme"`          // 故事主题
	Interests     string `json:"interests"`      // 兴趣爱好
	ArtStyle      string `json:"art_style"`      // 画风
	PageCount     string `json:"page_count"`     // 页数
	StoryType     string `json:"story_type"`     // 故事类型
	EmotionTone   string `json:"emotion_tone"`   // 情感色调
	EduTheme      string `json:"edu_theme"`      // 教育主题
	CharacterType string `json:"character_type"` // 角色类型
	SceneSetting  string `json:"scene_setting"`  // 场景设定
}

// StoryPage 故事页面
type StoryPage struct {
	TextCn      string `json:"textCn"`      // 中文文本
	TextEn      string `json:"textEn"`      // 英文文本
	ImagePrompt string `json:"imagePrompt"` // 图像生成提示词
}

// StoryResponse 故事生成响应
type StoryResponse struct {
	Title       string      `json:"title"`        // 故事标题
	Summary     string      `json:"summary"`      // 故事梗概（简短描述）
	CoverPrompt string      `json:"coverPrompt"`  // 封面图生成提示词
	Pages       []StoryPage `json:"pages"`        // 故事页面列表
}

// ================== 错误类型 ==================

// ProviderError 提供商错误
type ProviderError struct {
	Provider ProviderName `json:"provider"`
	Code     string       `json:"code"`
	Message  string       `json:"message"`
}

func (e *ProviderError) Error() string {
	return e.Message
}

// NewProviderError 创建提供商错误
func NewProviderError(provider ProviderName, code, message string) *ProviderError {
	return &ProviderError{
		Provider: provider,
		Code:     code,
		Message:  message,
	}
}
