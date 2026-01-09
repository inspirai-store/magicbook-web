package handlers

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/services"
)

// IConfigCacheService 配置缓存服务接口
type IConfigCacheService interface {
	Get(ctx context.Context, key string, dest interface{}) error
	Set(ctx context.Context, key string, value interface{}, ttl time.Duration) error
	Delete(ctx context.Context, keys ...string) error
}

// ClientConfig 客户端配置
type ClientConfig struct {
	AppVersion    string   `json:"app_version"`    // 当前应用版本
	MinVersion    string   `json:"min_version"`    // 最低支持版本
	ForceUpdate   bool     `json:"force_update"`   // 是否强制更新
	UpdateURL     string   `json:"update_url"`     // 更新地址
	Announcement  string   `json:"announcement"`   // 公告内容
	EnableComment bool     `json:"enable_comment"` // 是否启用评论
	EnableShare   bool     `json:"enable_share"`   // 是否启用分享
	FeedbackTags  []string `json:"feedback_tags"`  // 反馈标签选项
}

// ConfigHandler 配置 Handler
type ConfigHandler struct {
	cache         IConfigCacheService
	defaultConfig ClientConfig
}

// NewConfigHandler 创建 ConfigHandler 实例
func NewConfigHandler(cache IConfigCacheService, defaultConfig ClientConfig) *ConfigHandler {
	return &ConfigHandler{
		cache:         cache,
		defaultConfig: defaultConfig,
	}
}

// GetConfig 获取客户端配置
func (h *ConfigHandler) GetConfig(c *gin.Context) {
	ctx := c.Request.Context()

	// 优先从缓存获取
	var config ClientConfig
	err := h.cache.Get(ctx, services.CacheKeyClientConfig, &config)
	if err == nil {
		c.JSON(http.StatusOK, config)
		return
	}

	// 缓存未命中，使用默认配置
	if errors.Is(err, services.ErrCacheMiss) || err != nil {
		config = h.defaultConfig

		// 缓存配置（10 分钟）
		_ = h.cache.Set(ctx, services.CacheKeyClientConfig, config, 10*time.Minute)
	}

	c.JSON(http.StatusOK, config)
}
