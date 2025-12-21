package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
	"github.com/yuni-ai/magic-book/internal/db"
	"gorm.io/gorm"
)

// Service AI 服务统一调度层
type Service struct {
	providers map[ProviderName]Provider // 已注册的 provider
	mu        sync.RWMutex              // 读写锁
	rdb       *redis.Client             // Redis 客户端（用于缓存配置）
	database  *gorm.DB                  // 数据库连接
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

		switch p.Name {
		case db.AIProviderGemini:
			provider := NewGeminiProvider(p.APIKey, p.APIBaseURL)
			s.RegisterProvider(provider)
		// TODO: 添加其他提供商
		// case db.AIProviderOpenAI:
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

	// 检查是否支持故事生成（目前只有 Gemini 支持）
	gemini, ok := provider.(*GeminiProvider)
	if !ok {
		return nil, fmt.Errorf("当前提供商不支持故事生成")
	}

	return gemini.GenerateStory(ctx, req)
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

