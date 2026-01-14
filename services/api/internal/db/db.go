package db

import (
	"context"
	"log"
	"time"

	"github.com/redis/go-redis/v9"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

var (
	// DB MySQL 数据库连接
	DB *gorm.DB
	// RDB Redis 客户端
	RDB *redis.Client
)

// InitMySQL 初始化 MySQL 连接
func InitMySQL(dsn string) error {
	db, err := gorm.Open(mysql.Open(dsn), &gorm.Config{})
	if err != nil {
		return err
	}
	sqlDB, err := db.DB()
	if err != nil {
		return err
	}
	sqlDB.SetMaxIdleConns(10)
	sqlDB.SetMaxOpenConns(100)
	sqlDB.SetConnMaxLifetime(time.Hour)
	DB = db
	return nil
}

// InitRedis 初始化 Redis 连接
// db 参数指定 Redis 数据库编号（0-15），用于多环境隔离
func InitRedis(addr, password string, db int) error {
	rdb := redis.NewClient(&redis.Options{
		Addr:     addr,
		Password: password,
		DB:       db,
	})
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := rdb.Ping(ctx).Err(); err != nil {
		return err
	}
	RDB = rdb
	return nil
}

// AutoMigrate 自动迁移数据库表（仅开发环境）
func AutoMigrate() error {
	return DB.AutoMigrate(
		&User{},
		&CUser{},
		&Book{},
		&BookVersion{},
		&Favorite{},
		&Feedback{},       // Phase 1: 用户反馈
		&ReadingRecord{},  // Phase 1: 阅读记录
		&SearchLog{},      // Phase 1: 搜索日志
		&Tag{},
		&BookTag{},
		&CharacterTag{},
		&AIProvider{},
		&AISceneConfig{},
		&AIModel{},
		&TunnelEndpoint{}, // 隧道节点配置
		&GenerationTask{},
		&BatchTask{},
		&BatchTaskItem{},
		&CharacterProfile{},
		&ImportTask{},     // 导入任务
		&ImportTaskItem{}, // 导入任务子项
	)
}

// SeedAIProviders 初始化 AI 提供商默认数据
func SeedAIProviders() error {
	providers := []AIProvider{
		{Name: AIProviderGemini, DisplayName: "Google Gemini", IsEnabled: true},
		{Name: AIProviderOpenAI, DisplayName: "OpenAI", IsEnabled: false},
		{Name: AIProviderClaude, DisplayName: "Anthropic Claude", IsEnabled: false},
		{Name: AIProviderDeepSeek, DisplayName: "DeepSeek", IsEnabled: false},
	}
	for _, p := range providers {
		// 使用 FirstOrCreate 避免重复插入
		DB.Where("name = ?", p.Name).FirstOrCreate(&p)
	}
	return nil
}

// SeedAdmin 初始化默认管理员账户
func SeedAdmin() error {
	// 默认管理员账户：admin/MagicBook@2025!Uat
	defaultUsername := "admin"
	defaultPassword := "MagicBook@2025!Uat"

	// 检查是否已存在
	var count int64
	if err := DB.Model(&User{}).Where("username = ?", defaultUsername).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		log.Println("默认管理员已存在，跳过创建")
		return nil
	}

	// 生成密码哈希
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(defaultPassword), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	// 创建管理员用户
	admin := User{
		Username: defaultUsername,
		Password: string(hashedPassword),
		Role:     "admin",
	}
	if err := DB.Create(&admin).Error; err != nil {
		return err
	}

	log.Printf("✅ 默认管理员创建成功：%s/[强密码]", defaultUsername)
	return nil
}

// SeedAISceneConfigs 初始化 AI 场景默认配置
func SeedAISceneConfigs() error {
	// 获取 Gemini provider
	var gemini AIProvider
	if err := DB.Where("name = ?", AIProviderGemini).First(&gemini).Error; err != nil {
		return err
	}

	configs := []AISceneConfig{
		{Scene: AISceneText, ProviderID: gemini.ID, Model: "gemini-2.0-flash", IsDefault: true, Priority: 0, Config: "{}"},
		{Scene: AISceneImage, ProviderID: gemini.ID, Model: "gemini-2.0-flash-preview-image-generation", IsDefault: true, Priority: 0, Config: "{}"},
		{Scene: AISceneAudio, ProviderID: gemini.ID, Model: "gemini-2.5-flash-preview-tts", IsDefault: true, Priority: 0, Config: "{}"},
	}
	for _, c := range configs {
		// 使用 FirstOrCreate 避免重复插入
		DB.Where("scene = ? AND provider_id = ?", c.Scene, c.ProviderID).FirstOrCreate(&c)
	}
	return nil
}
