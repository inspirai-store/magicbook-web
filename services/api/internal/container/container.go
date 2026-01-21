// Package container 提供依赖注入容器，用于初始化和管理所有服务和 Handler
package container

import (
	"os"
	"time"

	"github.com/redis/go-redis/v9"
	"github.com/yuni-ai/magic-book/internal/ai"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/handlers"
	"github.com/yuni-ai/magic-book/internal/middleware"
	"github.com/yuni-ai/magic-book/internal/repository"
	"github.com/yuni-ai/magic-book/internal/services"
	"github.com/yuni-ai/magic-book/internal/storage"
	"gorm.io/gorm"
)

// Container 依赖注入容器
// 管理所有服务、仓库和 Handler 的初始化和生命周期
type Container struct {
	// 配置
	Config *config.Config

	// 基础设施
	DB          *gorm.DB
	Redis       *redis.Client
	ObjectStore storage.ObjectStore // 对象存储

	// 服务
	CacheService    *services.CacheService
	WechatService   *services.WechatService
	FeedbackService *services.FeedbackService
	ReadingService  *services.ReadingService
	StatsService    *services.StatsService

	// Handlers
	CAuthHandler                  *handlers.CAuthHandler
	FavoriteHandler               *handlers.FavoriteHandler
	FeedbackHandler               *handlers.FeedbackHandler
	ReadingHandler                *handlers.ReadingHandler
	SearchHandler                 *handlers.SearchHandler
	ConfigHandler                 *handlers.ConfigHandler
	BookAudioHandler              *handlers.BookAudioHandler
	BookListHandler               *handlers.BookListHandler
	ProfileHandler                *handlers.ProfileHandler
	TunnelEndpointHandler         *handlers.TunnelEndpointHandler
	TestProviderConnectionHandler *handlers.TestProviderConnectionHandler
	ModelTestHandler              *handlers.ModelTestHandler
	VoiceCloneHandler             *handlers.VoiceCloneHandler  // 声音复刻
	TTSStreamHandler              *handlers.TTSStreamHandler   // 流式 TTS

	// 中间件
	LoginRateLimiter    *middleware.RateLimiter
	FavoriteRateLimiter *middleware.RateLimiter
	FeedbackRateLimiter *middleware.RateLimiter
	SearchRateLimiter   *middleware.RateLimiter
}

// New 创建新的依赖注入容器
func New(cfg *config.Config, db *gorm.DB, redisClient *redis.Client) *Container {
	c := &Container{
		Config: cfg,
		DB:     db,
		Redis:  redisClient,
	}

	// 初始化服务
	c.initServices()

	// 初始化 Handlers
	c.initHandlers()

	// 初始化限流中间件
	c.initRateLimiters()

	return c
}

// NewWithObjectStore 创建带对象存储的依赖注入容器
func NewWithObjectStore(cfg *config.Config, db *gorm.DB, redisClient *redis.Client, objectStore storage.ObjectStore) *Container {
	c := &Container{
		Config:      cfg,
		DB:          db,
		Redis:       redisClient,
		ObjectStore: objectStore,
	}

	// 初始化服务
	c.initServices()

	// 初始化 Handlers
	c.initHandlers()

	// 初始化限流中间件
	c.initRateLimiters()

	return c
}

// initServices 初始化所有服务
func (c *Container) initServices() {
	// 缓存服务
	c.CacheService = services.NewCacheService(c.Redis)

	// 微信服务（从环境变量获取 appID 和 appSecret）
	// 注：生产环境需要配置 WECHAT_MINI_APP_ID 和 WECHAT_MINI_APP_SECRET
	wechatAppID := getEnv("WECHAT_MINI_APP_ID", "")
	wechatAppSecret := getEnv("WECHAT_MINI_APP_SECRET", "")
	c.WechatService = services.NewWechatService(wechatAppID, wechatAppSecret)

	// 反馈服务
	feedbackRepo := repository.NewFeedbackRepository(c.DB)
	c.FeedbackService = services.NewFeedbackService(feedbackRepo)

	// 阅读服务
	readingRepo := repository.NewReadingRepository(c.DB)
	c.ReadingService = services.NewReadingService(readingRepo)

	// 统计服务
	statsRepo := repository.NewStatsRepository(c.DB)
	statsCache := repository.NewStatsCacheAdapter(c.CacheService)
	c.StatsService = services.NewStatsService(statsRepo, statsCache)
}

// initHandlers 初始化所有 Handler
func (c *Container) initHandlers() {
	// 用户仓库
	userRepo := repository.NewUserRepository(c.DB)

	// 缓存适配器
	cacheAdapter := repository.NewCacheAdapter(c.CacheService)

	// C 端认证 Handler
	c.CAuthHandler = handlers.NewCAuthHandler(
		c.WechatService,
		userRepo,
		cacheAdapter,
		c.Config.JWTSecret,
	)

	// 收藏 Handler
	favoriteRepo := repository.NewFavoriteRepository(c.DB)
	bookRepo := repository.NewBookRepository(c.DB)
	c.FavoriteHandler = handlers.NewFavoriteHandlerWithCache(favoriteRepo, bookRepo, cacheAdapter)

	// 反馈 Handler
	c.FeedbackHandler = handlers.NewFeedbackHandler(c.FeedbackService)

	// 阅读 Handler
	c.ReadingHandler = handlers.NewReadingHandler(c.ReadingService)

	// 搜索 Handler
	searchLogRepo := repository.NewSearchLogRepository(c.DB)
	c.SearchHandler = handlers.NewSearchHandler(cacheAdapter, searchLogRepo)

	// 配置 Handler
	defaultConfig := handlers.ClientConfig{
		AppVersion:    "1.0.0",
		MinVersion:    "1.0.0",
		ForceUpdate:   false,
		UpdateURL:     "",
		Announcement:  "",
		EnableComment: false,
		EnableShare:   true,
		FeedbackTags:  []string{"内容有趣", "画面精美", "故事感人", "教育意义", "其他"},
	}
	c.ConfigHandler = handlers.NewConfigHandler(cacheAdapter, defaultConfig)

	// 绘本音频 Handler
	bookAudioSvc := repository.NewBookAudioService(c.DB, c.Config)
	c.BookAudioHandler = handlers.NewBookAudioHandler(bookAudioSvc)

	// 绘本列表 Handler（支持搜索日志记录）
	c.BookListHandler = handlers.NewBookListHandler(searchLogRepo, c.Config)

	// 用户档案 Handler（支持统计数据）
	userProfileAdapter := repository.NewUserProfileAdapter(userRepo)
	c.ProfileHandler = handlers.NewProfileHandler(c.StatsService, userProfileAdapter)

	// 隧道节点管理 Handler
	tunnelHMACSecret := getEnv("TUNNEL_HMAC_SECRET", "")
	c.TunnelEndpointHandler = handlers.NewTunnelEndpointHandler(c.DB, tunnelHMACSecret)

	// Provider 连接测试 Handler
	c.TestProviderConnectionHandler = handlers.NewTestProviderConnectionHandler(c.DB, tunnelHMACSecret)

	// 模型测试 Handler
	aiService := ai.GetService()
	c.ModelTestHandler = handlers.NewModelTestHandler(aiService)

	// 声音复刻 Handler（需要 ObjectStore）
	if c.ObjectStore != nil {
		c.VoiceCloneHandler = handlers.NewVoiceCloneHandler(c.ObjectStore, c.Config.MinIOBucket)
	}

	// 流式 TTS Handler
	c.TTSStreamHandler = handlers.NewTTSStreamHandler(aiService)
}

// initRateLimiters 初始化限流中间件
func (c *Container) initRateLimiters() {
	// 限流存储适配器
	store := repository.NewRateLimiterStore(c.CacheService)

	// 登录限流：10 次/分钟/IP
	c.LoginRateLimiter = middleware.NewRateLimiter(store, middleware.RateLimitConfig{
		MaxRequests: 10,
		Window:      time.Minute,
		KeyPrefix:   "ratelimit:login",
	})

	// 收藏限流：30 次/分钟/用户
	c.FavoriteRateLimiter = middleware.NewRateLimiter(store, middleware.RateLimitConfig{
		MaxRequests: 30,
		Window:      time.Minute,
		KeyPrefix:   "ratelimit:favorite",
	})

	// 反馈限流：10 次/分钟/用户
	c.FeedbackRateLimiter = middleware.NewRateLimiter(store, middleware.RateLimitConfig{
		MaxRequests: 10,
		Window:      time.Minute,
		KeyPrefix:   "ratelimit:feedback",
	})

	// 搜索限流：60 次/分钟/用户
	c.SearchRateLimiter = middleware.NewRateLimiter(store, middleware.RateLimitConfig{
		MaxRequests: 60,
		Window:      time.Minute,
		KeyPrefix:   "ratelimit:search",
	})
}

// getEnv 获取环境变量，不存在时返回默认值
func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}
