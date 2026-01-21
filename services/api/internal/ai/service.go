package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
	"github.com/yuni-ai/magic-book/internal/db"
	"gorm.io/gorm"
)

// Service AI 服务统一调度层
type Service struct {
	providers      map[ProviderName]Provider // 已注册的 provider
	mu             sync.RWMutex              // 读写锁
	rdb            *redis.Client             // Redis 客户端（用于缓存配置）
	database       *gorm.DB                  // 数据库连接
	tunnelHMACSecret string                  // 隧道 HMAC 签名密钥
}

// 配置缓存 key 前缀
const (
	cacheKeyProviders    = "ai:providers"
	cacheKeySceneConfigs = "ai:scene_configs"
	cacheTTL             = 5 * time.Minute
)

// NewService 创建 AI Service 实例
func NewService() *Service {
	return &Service{
		providers: make(map[ProviderName]Provider),
		rdb:       db.RDB,
		database:  db.DB,
	}
}

// NewServiceWithConfig 创建带配置的 AI Service 实例
func NewServiceWithConfig(tunnelHMACSecret string) *Service {
	return &Service{
		providers:        make(map[ProviderName]Provider),
		rdb:              db.RDB,
		database:         db.DB,
		tunnelHMACSecret: tunnelHMACSecret,
	}
}

// SetTunnelHMACSecret 设置隧道 HMAC 密钥
func (s *Service) SetTunnelHMACSecret(secret string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.tunnelHMACSecret = secret
}

// GetTunnelHMACSecret 获取隧道 HMAC 密钥
func (s *Service) GetTunnelHMACSecret() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.tunnelHMACSecret
}

// RegisterProvider 注册 Provider
func (s *Service) RegisterProvider(provider Provider) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.providers[provider.Name()] = provider
}

// GetProvider 获取指定名称的 Provider
func (s *Service) GetProvider(name ProviderName) (Provider, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	provider, ok := s.providers[name]
	if !ok {
		return nil, fmt.Errorf("provider %s 未注册", name)
	}
	return provider, nil
}

// GetProviderForScene 根据场景获取合适的 Provider
func (s *Service) GetProviderForScene(scene Scene) (Provider, string, error) {
	// 从数据库获取场景配置
	config, err := s.getSceneConfig(scene)
	if err != nil {
		return nil, "", err
	}

	// 获取对应的 provider
	provider, err := s.GetProvider(ProviderName(config.Provider.Name))
	if err != nil {
		return nil, "", err
	}

	return provider, config.Model, nil
}

// InitProviders 从数据库初始化所有 Provider
func (s *Service) InitProviders(ctx context.Context) error {
	// 获取所有已启用的提供商
	var providers []db.AIProvider
	if err := s.database.Where("is_enabled = ?", true).Find(&providers).Error; err != nil {
		return fmt.Errorf("获取 AI 提供商列表失败: %w", err)
	}

	for _, p := range providers {
		if p.APIKey == "" {
			continue // 跳过未配置 API Key 的提供商
		}

		// 检查是否启用隧道模式
		var tunnelClient *TunnelClient
		if p.UseTunnel && p.TunnelEndpointIDs != "" && s.tunnelHMACSecret != "" {
			var err error
			tunnelClient, err = NewTunnelClientFromDB(s.tunnelHMACSecret, p.TunnelEndpointIDs)
			if err != nil {
				// 隧道初始化失败，记录错误但继续（降级为直连模式）
				fmt.Printf("警告: 提供商 %s 隧道初始化失败，降级为直连模式: %v\n", p.Name, err)
				tunnelClient = nil
			}
		}

		switch p.Name {
		case db.AIProviderGemini:
			var provider *GeminiProvider
			if tunnelClient != nil {
				provider = NewGeminiProviderWithTunnel(p.APIKey, p.APIBaseURL, tunnelClient)
			} else {
				provider = NewGeminiProvider(p.APIKey, p.APIBaseURL)
			}
			s.RegisterProvider(provider)
		case db.AIProviderOpenAI:
			var provider *OpenAIProvider
			if tunnelClient != nil {
				provider = NewOpenAIProviderWithTunnel(p.APIKey, p.APIBaseURL, tunnelClient)
			} else {
				provider = NewOpenAIProvider(p.APIKey, p.APIBaseURL)
			}
			s.RegisterProvider(provider)
		case db.AIProviderQwen:
			provider := NewQwenProvider(p.APIKey, p.APIBaseURL, tunnelClient)
			s.RegisterProvider(provider)
		// TODO: 添加其他提供商
		// case db.AIProviderClaude:
		// case db.AIProviderDeepSeek:
		}
	}

	return nil
}

// RefreshProviders 刷新 Provider（配置变更时调用）
func (s *Service) RefreshProviders(ctx context.Context) error {
	// 清空现有 provider
	s.mu.Lock()
	s.providers = make(map[ProviderName]Provider)
	s.mu.Unlock()

	// 清除缓存
	s.clearCache(ctx)

	// 重新初始化
	return s.InitProviders(ctx)
}

// ================== 业务方法 ==================

// GenerateText 生成文本（使用场景默认配置）
func (s *Service) GenerateText(ctx context.Context, req *TextRequest) (*TextResponse, error) {
	provider, model, err := s.GetProviderForScene(SceneText)
	if err != nil {
		return nil, err
	}

	if req.Model == "" {
		req.Model = model
	}

	return provider.GenerateText(ctx, req)
}

// GenerateImage 生成图像（使用场景默认配置）
func (s *Service) GenerateImage(ctx context.Context, req *ImageRequest) (*ImageResponse, error) {
	provider, model, err := s.GetProviderForScene(SceneImage)
	if err != nil {
		return nil, err
	}

	if req.Model == "" {
		req.Model = model
	}

	return provider.GenerateImage(ctx, req)
}

// GenerateAudio 生成语音（使用场景默认配置）
func (s *Service) GenerateAudio(ctx context.Context, req *AudioRequest) (*AudioResponse, error) {
	provider, model, err := s.GetProviderForScene(SceneAudio)
	if err != nil {
		return nil, err
	}

	if req.Model == "" {
		req.Model = model
	}

	return provider.GenerateAudio(ctx, req)
}

// GenerateStory 生成绘本故事
func (s *Service) GenerateStory(ctx context.Context, req *StoryRequest) (*StoryResponse, error) {
	provider, _, err := s.GetProviderForScene(SceneText)
	if err != nil {
		return nil, err
	}

	// 优先使用 Gemini 的故事生成（原生支持）
	if gemini, ok := provider.(*GeminiProvider); ok {
		return gemini.GenerateStory(ctx, req)
	}

	// OpenAI 的故事生成（通过 Chat API）
	if openai, ok := provider.(*OpenAIProvider); ok {
		return s.generateStoryWithOpenAI(ctx, openai, req)
	}

	return nil, fmt.Errorf("当前提供商不支持故事生成")
}

// ================== 角色参考图相关方法 ==================

// GenerateCharacterImage 生成角色参考图（使用场景默认配置）
func (s *Service) GenerateCharacterImage(ctx context.Context, req *CharacterImageRequest) (*CharacterImageResponse, error) {
	provider, model, err := s.GetProviderForScene(SceneImage)
	if err != nil {
		return nil, err
	}

	if req.Model == "" {
		req.Model = model
	}

	return provider.GenerateCharacterImage(ctx, req)
}

// GenerateImageWithRef 使用参考图生成图像（使用场景默认配置）
func (s *Service) GenerateImageWithRef(ctx context.Context, req *ImageRequestWithRef) (*ImageResponse, error) {
	provider, model, err := s.GetProviderForScene(SceneImage)
	if err != nil {
		return nil, err
	}

	if req.Model == "" {
		req.Model = model
	}

	return provider.GenerateImageWithRef(ctx, req)
}

// SupportsReferenceMode 检查当前图像提供商是否支持参考图模式
func (s *Service) SupportsReferenceMode() bool {
	provider, _, err := s.GetProviderForScene(SceneImage)
	if err != nil {
		return false
	}
	return provider.SupportsReferenceMode()
}

// ================== 指定模型调用（用于模型测试） ==================

// GenerateTextWithModel 使用指定的提供商和模型生成文本
func (s *Service) GenerateTextWithModel(ctx context.Context, providerName, modelID, prompt string) (string, error) {
	provider, err := s.GetProvider(ProviderName(providerName))
	if err != nil {
		return "", fmt.Errorf("获取提供商失败: %w", err)
	}

	req := &TextRequest{
		Prompt: prompt,
		Model:  modelID,
	}

	resp, err := provider.GenerateText(ctx, req)
	if err != nil {
		return "", err
	}

	return resp.Content, nil
}

// GenerateImageWithModel 使用指定的提供商和模型生成图像
func (s *Service) GenerateImageWithModel(ctx context.Context, providerName, modelID, prompt string) (string, error) {
	provider, err := s.GetProvider(ProviderName(providerName))
	if err != nil {
		return "", fmt.Errorf("获取提供商失败: %w", err)
	}

	req := &ImageRequest{
		Prompt: prompt,
		Model:  modelID,
	}

	resp, err := provider.GenerateImage(ctx, req)
	if err != nil {
		return "", err
	}

	// 优先返回 URL，如果没有 URL 但有 base64 数据，则转换为 data URL
	if resp.ImageURL != "" {
		return resp.ImageURL, nil
	}

	if resp.ImageBase64 != "" {
		// 转换为 data URL 格式，供前端直接使用
		mimeType := resp.MimeType
		if mimeType == "" {
			mimeType = "image/png" // 默认 MIME 类型
		}
		return fmt.Sprintf("data:%s;base64,%s", mimeType, resp.ImageBase64), nil
	}

	return "", fmt.Errorf("图像生成无结果")
}

// GenerateAudioWithModel 使用指定的提供商和模型生成语音
func (s *Service) GenerateAudioWithModel(ctx context.Context, providerName, modelID, text string) (string, error) {
	return s.GenerateAudioWithVoice(ctx, providerName, modelID, text, "")
}

// GenerateAudioWithVoice 使用指定的提供商、模型和音色生成语音
// voiceID 为空时使用默认音色，非空时使用指定的复刻音色
func (s *Service) GenerateAudioWithVoice(ctx context.Context, providerName, modelID, text, voiceID string) (string, error) {
	provider, err := s.GetProvider(ProviderName(providerName))
	if err != nil {
		return "", fmt.Errorf("获取提供商失败: %w", err)
	}

	req := &AudioRequest{
		Text:  text,
		Model: modelID,
		Voice: voiceID,
	}

	resp, err := provider.GenerateAudio(ctx, req)
	if err != nil {
		return "", err
	}

	// 优先返回 URL，如果没有 URL 但有 base64 数据，则转换为 data URL
	if resp.AudioURL != "" {
		return resp.AudioURL, nil
	}

	if resp.AudioBase64 != "" {
		// 转换为 data URL 格式，供前端直接使用
		mimeType := resp.MimeType
		if mimeType == "" {
			mimeType = "audio/mp3" // 默认 MIME 类型
		}
		return fmt.Sprintf("data:%s;base64,%s", mimeType, resp.AudioBase64), nil
	}

	return "", fmt.Errorf("语音生成无结果")
}

// EditImageWithModel 使用指定的提供商和模型编辑图像
func (s *Service) EditImageWithModel(ctx context.Context, providerName, modelID, sourceImageURL, instruction string) (string, error) {
	provider, err := s.GetProvider(ProviderName(providerName))
	if err != nil {
		return "", fmt.Errorf("获取提供商失败: %w", err)
	}

	req := &ImageEditRequest{
		SourceImageURL: sourceImageURL,
		Instruction:    instruction,
		Model:          modelID,
	}

	resp, err := provider.EditImage(ctx, req)
	if err != nil {
		return "", err
	}

	// 优先返回 URL，如果没有 URL 但有 base64 数据，则转换为 data URL
	if resp.ImageURL != "" {
		return resp.ImageURL, nil
	}

	if resp.ImageBase64 != "" {
		// 转换为 data URL 格式，供前端直接使用
		mimeType := resp.MimeType
		if mimeType == "" {
			mimeType = "image/png" // 默认 MIME 类型
		}
		return fmt.Sprintf("data:%s;base64,%s", mimeType, resp.ImageBase64), nil
	}

	return "", fmt.Errorf("图像编辑无结果")
}

// GenerateImageWithRefByModel 使用指定的提供商和模型生成图像（带参考图）
func (s *Service) GenerateImageWithRefByModel(ctx context.Context, providerName, modelID, prompt string, referenceImages []ReferenceImage) (string, error) {
	provider, err := s.GetProvider(ProviderName(providerName))
	if err != nil {
		return "", fmt.Errorf("获取提供商失败: %w", err)
	}

	req := &ImageRequestWithRef{
		ImageRequest: ImageRequest{
			Prompt: prompt,
			Model:  modelID,
		},
		ReferenceImages: referenceImages,
	}

	resp, err := provider.GenerateImageWithRef(ctx, req)
	if err != nil {
		return "", err
	}

	// 优先返回 URL，如果没有 URL 但有 base64 数据，则转换为 data URL
	if resp.ImageURL != "" {
		return resp.ImageURL, nil
	}

	if resp.ImageBase64 != "" {
		// 转换为 data URL 格式，供前端直接使用
		mimeType := resp.MimeType
		if mimeType == "" {
			mimeType = "image/png" // 默认 MIME 类型
		}
		return fmt.Sprintf("data:%s;base64,%s", mimeType, resp.ImageBase64), nil
	}

	return "", fmt.Errorf("图像生成无结果")
}

// ================== 配置管理 ==================

// SceneConfigWithProvider 场景配置（包含提供商信息）
type SceneConfigWithProvider struct {
	Scene    Scene        `json:"scene"`
	Model    string       `json:"model"`
	Provider *db.AIProvider `json:"provider"`
}

// getSceneConfig 获取场景配置
func (s *Service) getSceneConfig(scene Scene) (*SceneConfigWithProvider, error) {
	ctx := context.Background()

	// 尝试从缓存获取
	cacheKey := fmt.Sprintf("%s:%s", cacheKeySceneConfigs, scene)
	cached, err := s.rdb.Get(ctx, cacheKey).Result()
	if err == nil {
		var config SceneConfigWithProvider
		if json.Unmarshal([]byte(cached), &config) == nil {
			return &config, nil
		}
	}

	// 从数据库获取
	var sceneConfig db.AISceneConfig
	if err := s.database.Preload("Provider").
		Where("scene = ? AND is_default = ?", string(scene), true).
		First(&sceneConfig).Error; err != nil {
		return nil, fmt.Errorf("获取场景配置失败: %w", err)
	}

	config := &SceneConfigWithProvider{
		Scene:    scene,
		Model:    sceneConfig.Model,
		Provider: sceneConfig.Provider,
	}

	// 写入缓存
	if data, err := json.Marshal(config); err == nil {
		s.rdb.Set(ctx, cacheKey, data, cacheTTL)
	}

	return config, nil
}

// GetAllProviders 获取所有提供商配置
func (s *Service) GetAllProviders(ctx context.Context) ([]db.AIProvider, error) {
	var providers []db.AIProvider
	if err := s.database.Find(&providers).Error; err != nil {
		return nil, err
	}
	return providers, nil
}

// GetAllSceneConfigs 获取所有场景配置
func (s *Service) GetAllSceneConfigs(ctx context.Context) ([]db.AISceneConfig, error) {
	var configs []db.AISceneConfig
	if err := s.database.Preload("Provider").Find(&configs).Error; err != nil {
		return nil, err
	}
	return configs, nil
}

// UpdateProvider 更新提供商配置
func (s *Service) UpdateProvider(ctx context.Context, id uint, apiKey, apiBaseURL string, isEnabled bool) error {
	updates := map[string]any{
		"is_enabled": isEnabled,
	}
	if apiKey != "" {
		updates["api_key"] = apiKey
	}
	if apiBaseURL != "" {
		updates["api_base_url"] = apiBaseURL
	}

	if err := s.database.Model(&db.AIProvider{}).Where("id = ?", id).Updates(updates).Error; err != nil {
		return err
	}

	// 刷新 provider
	return s.RefreshProviders(ctx)
}

// UpdateSceneConfig 更新场景配置
func (s *Service) UpdateSceneConfig(ctx context.Context, scene string, providerID uint, model string) error {
	// 先将该场景的所有配置设为非默认
	if err := s.database.Model(&db.AISceneConfig{}).
		Where("scene = ?", scene).
		Update("is_default", false).Error; err != nil {
		return err
	}

	// 查找或创建配置
	var config db.AISceneConfig
	result := s.database.Where("scene = ? AND provider_id = ?", scene, providerID).First(&config)
	
	if result.Error == gorm.ErrRecordNotFound {
		// 创建新配置
		config = db.AISceneConfig{
			Scene:      scene,
			ProviderID: providerID,
			Model:      model,
			IsDefault:  true,
		}
		if err := s.database.Create(&config).Error; err != nil {
			return err
		}
	} else if result.Error != nil {
		return result.Error
	} else {
		// 更新现有配置
		if err := s.database.Model(&config).Updates(map[string]any{
			"model":      model,
			"is_default": true,
		}).Error; err != nil {
			return err
		}
	}

	// 清除缓存
	s.clearCache(ctx)
	return nil
}

// clearCache 清除配置缓存
func (s *Service) clearCache(ctx context.Context) {
	keys, _ := s.rdb.Keys(ctx, "ai:*").Result()
	if len(keys) > 0 {
		s.rdb.Del(ctx, keys...)
	}
}

// generateStoryWithOpenAI 使用 OpenAI 生成故事（通过 Chat API）
func (s *Service) generateStoryWithOpenAI(ctx context.Context, provider *OpenAIProvider, req *StoryRequest) (*StoryResponse, error) {
	// 构建提示词
	systemPrompt := "你是一位专业的儿童绘本作家。请根据用户的需求生成一个完整的绘本故事。"
	
	prompt := fmt.Sprintf(`请创作一个儿童绘本故事，要求如下：
- 目标年龄：%s
- 故事主题：%s
- 页数：%s
- 故事类型：%s
- 情感色调：%s
- 教育主题：%s
- 角色类型：%s
- 场景设定：%s

请返回 JSON 格式，包含：
{
  "title": "故事标题",
  "pages": [
    {
      "textCn": "中文文本（适合儿童阅读，生动有趣）",
      "textEn": "英文翻译",
      "imagePrompt": "图像生成提示词（英文，详细描述场景、角色、动作、情绪等）"
    }
  ]
}`, req.Age, req.Theme, req.PageCount, req.StoryType, req.EmotionTone, req.EduTheme, req.CharacterType, req.SceneSetting)

	// 调用 OpenAI
	textResp, err := provider.GenerateText(ctx, &TextRequest{
		Prompt:       prompt,
		SystemPrompt: systemPrompt,
		Model:        "gpt-4o-mini",
		Temperature:  0.8,
		ResponseJSON: true,
		MaxTokens:    4000,
	})
	if err != nil {
		return nil, err
	}

	// 解析 JSON
	var story StoryResponse
	if err := json.Unmarshal([]byte(textResp.Content), &story); err != nil {
		return nil, fmt.Errorf("解析故事 JSON 失败: %w", err)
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

// ================== 全局 Service 实例 ==================

var (
	globalService *Service
	serviceOnce   sync.Once
)

// GetService 获取全局 AI Service 实例
func GetService() *Service {
	serviceOnce.Do(func() {
		globalService = NewService()
	})
	return globalService
}

// InitGlobalService 初始化全局 AI Service
func InitGlobalService(ctx context.Context) error {
	service := GetService()
	return service.InitProviders(ctx)
}

// InitGlobalServiceWithConfig 使用配置初始化全局 AI Service
func InitGlobalServiceWithConfig(ctx context.Context, tunnelHMACSecret string) error {
	service := GetService()
	if tunnelHMACSecret != "" {
		service.SetTunnelHMACSecret(tunnelHMACSecret)
	}
	return service.InitProviders(ctx)
}

