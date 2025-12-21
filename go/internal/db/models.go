package db

import (
	"time"

	"gorm.io/gorm"
)

// User 用户表（管理员）
type User struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	Username  string         `gorm:"uniqueIndex;not null;size:64" json:"username"`
	Password  string         `gorm:"not null;size:256" json:"-"` // 密码不返回给前端
	Role      string         `gorm:"not null;default:'admin';size:20" json:"role"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// CUser C端用户表（区别于管理员 User 表）
type CUser struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	OpenID    string         `gorm:"uniqueIndex;not null;size:64" json:"open_id"`    // 微信/抖音 openid
	UnionID   string         `gorm:"index;size:64" json:"union_id"`                  // 微信 unionid（跨小程序）
	Platform  string         `gorm:"not null;default:'mock';size:20" json:"platform"` // wechat, douyin, mock
	Nickname  string         `gorm:"size:64" json:"nickname"`
	AvatarURL string         `gorm:"size:512" json:"avatar_url"`
	Phone     string         `gorm:"size:20" json:"phone"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定 C 端用户表名
func (CUser) TableName() string {
	return "c_users"
}

// Favorite 用户收藏表
type Favorite struct {
	ID        uint      `gorm:"primarykey" json:"id"`
	UserID    uint      `gorm:"index;not null" json:"user_id"`   // 关联 c_users.id
	BookID    uint      `gorm:"index;not null" json:"book_id"`   // 关联 books.id
	CreatedAt time.Time `json:"created_at"`
}

// TableName 指定收藏表名
func (Favorite) TableName() string {
	return "favorites"
}

// Book 书籍元数据表（hybrid 模式：元数据在 MySQL，内容在对象存储）
type Book struct {
	ID          uint           `gorm:"primarykey" json:"id"`
	Title       string         `gorm:"not null" json:"title"`
	ChildName   string         `gorm:"not null" json:"child_name"`
	Theme       string         `json:"theme"`
	ArtStyle    string         `json:"art_style"`
	PageCount   int            `json:"page_count"`
	CoverURL    string         `json:"cover_url"`
	ContentKey  string         `json:"content_key"`                                      // 对象存储 key（完整内容 JSON）
	Status      string         `gorm:"default:'draft';size:20" json:"status"`            // draft, reviewing, published, archived
	CreatorID   uint           `json:"creator_id"`                                        // 创建者（管理员 ID）
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
	PublishedAt *time.Time     `json:"published_at"`
}

// BookVersion 书籍版本表（支持多版本）
type BookVersion struct {
	ID            uint      `gorm:"primarykey" json:"id"`
	BookID        uint      `gorm:"index;not null" json:"book_id"`
	VersionNumber int       `gorm:"not null" json:"version_number"`
	ContentKey    string    `json:"content_key"` // 对象存储 key（JSON 格式的完整内容）
	CreatedAt     time.Time `json:"created_at"`
}

// ================== AI 服务相关模型 ==================

// AIProvider AI 提供商配置表
type AIProvider struct {
	ID          uint           `gorm:"primarykey" json:"id"`
	Name        string         `gorm:"uniqueIndex;not null;size:32" json:"name"`   // gemini, openai, claude, deepseek
	DisplayName string         `gorm:"not null;size:64" json:"display_name"`       // 显示名称
	APIKey      string         `gorm:"size:512" json:"-"`                          // 加密存储的 API Key（不返回给前端）
	APIBaseURL  string         `gorm:"size:256" json:"api_base_url"`               // 自定义 API 地址（可选）
	IsEnabled   bool           `gorm:"default:true" json:"is_enabled"`             // 是否启用
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定 AI 提供商表名
func (AIProvider) TableName() string {
	return "ai_providers"
}

// HasAPIKey 返回是否已配置 API Key（用于前端显示状态）
func (p *AIProvider) HasAPIKey() bool {
	return p.APIKey != ""
}

// AISceneConfig AI 场景配置表
type AISceneConfig struct {
	ID         uint           `gorm:"primarykey" json:"id"`
	Scene      string         `gorm:"not null;size:32;index" json:"scene"`        // text, image, audio
	ProviderID uint           `gorm:"not null" json:"provider_id"`                // 关联 ai_providers.id
	Provider   *AIProvider    `gorm:"foreignKey:ProviderID" json:"provider,omitempty"`
	Model      string         `gorm:"not null;size:64" json:"model"`              // 具体模型名
	IsDefault  bool           `gorm:"default:false" json:"is_default"`            // 是否为该场景默认
	Priority   int            `gorm:"default:0" json:"priority"`                  // 优先级（fallback 顺序）
	Config     string         `gorm:"type:text" json:"config"`                    // 额外参数 JSON 字符串（temperature 等）
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定 AI 场景配置表名
func (AISceneConfig) TableName() string {
	return "ai_scene_configs"
}

// AIScene 场景类型常量
const (
	AISceneText  = "text"  // 文本生成
	AISceneImage = "image" // 图像生成
	AISceneAudio = "audio" // 语音生成
)

// AIProviderName 提供商名称常量
const (
	AIProviderGemini   = "gemini"
	AIProviderOpenAI   = "openai"
	AIProviderClaude   = "claude"
	AIProviderDeepSeek = "deepseek"
)

