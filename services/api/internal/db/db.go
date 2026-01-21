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
		&TunnelEndpoint{},          // 隧道节点配置
		&GenerationTask{},
		&BatchTask{},
		&BatchTaskItem{},
		&CharacterProfile{},
		&ImportTask{},              // 导入任务
		&ImportTaskItem{},          // 导入任务子项
		&PromptTemplate{},          // 提示词模板
		&PromptTemplateVersion{},   // 提示词模板版本历史
		&ModelTestSession{},        // 模型测试会话
		&ModelTestResult{},         // 模型测试结果
		&ModelTestCase{},           // 模型测试用例
		&VoiceClone{},              // 声音复刻
	)
}

// SeedAIProviders 初始化 AI 提供商默认数据
func SeedAIProviders() error {
	providers := []AIProvider{
		{Name: AIProviderGemini, DisplayName: "Google Gemini", IsEnabled: true},
		{Name: AIProviderOpenAI, DisplayName: "OpenAI", IsEnabled: false},
		{Name: AIProviderClaude, DisplayName: "Anthropic Claude", IsEnabled: false},
		{Name: AIProviderDeepSeek, DisplayName: "DeepSeek", IsEnabled: false},
		{Name: AIProviderQwen, DisplayName: "阿里千问", IsEnabled: false},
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

// SeedPromptTemplates 初始化默认提示词模板
func SeedPromptTemplates() error {
	// 默认故事生成模板（通用）
	storyTemplate := `请为 {{.age}} 岁的儿童创作一个 {{.pageCount}} 页的中英双语绘本故事。

【故事设定】
- 核心主题：{{.theme}}
{{if .storyType}}- 故事类型：{{.storyType}}{{end}}
{{if .emotionTone}}- 情感基调：{{.emotionTone}}{{end}}
{{if .eduTheme}}- 教育价值：{{.eduTheme}}{{end}}

【角色与场景】
{{if .characterType}}- 主角类型：{{.characterType}}{{end}}
{{if .sceneSetting}}- 场景环境：{{.sceneSetting}}{{end}}
{{if .interests}}- 额外元素：{{.interests}}{{end}}

【创作要求】
1. 故事结构完整，有清晰的开头、发展、高潮和结尾
2. 语言简洁生动，适合儿童理解和阅读
3. 每页 2-3 句话，富有节奏感和画面感
4. 自然融入教育主题，不要说教
5. 角色形象鲜明可爱，场景描写生动

【输出要求】
1. title: 故事标题（简短有趣）
2. summary: 故事梗概（2-3 句话，适合 H5 展示和搜索）
3. coverPrompt: 封面图生成提示词（英文，详细描述封面场景、主角形象、画风）
4. pages: 为每一页提供：
   - textCn: 中文故事内容（2-3 句）
   - textEn: 对应的英文翻译（简单易懂）
   - imagePrompt: 该页插图的详细英文描述（用于 AI 绘画，包含角色动作、表情、场景细节）

请按指定的 JSON 格式输出。`

	// 默认变量定义
	storyVariables := `[
		{"key":"age","label":"目标年龄","type":"text","required":true,"default":"5"},
		{"key":"pageCount","label":"页数","type":"text","required":true,"default":"8"},
		{"key":"theme","label":"核心主题","type":"text","required":true},
		{"key":"storyType","label":"故事类型","type":"select","options":["adventure","education","bedtime","fable"],"required":false},
		{"key":"emotionTone","label":"情感基调","type":"select","options":["warm","brave","funny","inspiring"],"required":false},
		{"key":"eduTheme","label":"教育主题","type":"select","options":["kindness","honesty","courage","sharing"],"required":false},
		{"key":"characterType","label":"角色类型","type":"select","options":["animal","human","fantasy","robot"],"required":false},
		{"key":"sceneSetting","label":"场景设定","type":"select","options":["forest","city","space","ocean","magic"],"required":false},
		{"key":"interests","label":"额外元素","type":"text","required":false}
	]`

	templates := []PromptTemplate{
		{
			ProviderName: "default",
			Scene:        AISceneText,
			FunctionKey:  PromptFuncStoryGeneration,
			Name:         "默认故事生成模板",
			Template:     storyTemplate,
			Variables:    storyVariables,
			IsActive:     true,
			Version:      1,
		},
	}

	for _, t := range templates {
		// 使用 FirstOrCreate 避免重复插入
		DB.Where("provider_name = ? AND scene = ? AND function_key = ?",
			t.ProviderName, t.Scene, t.FunctionKey).FirstOrCreate(&t)
	}

	log.Println("✅ 默认提示词模板初始化完成")
	return nil
}
