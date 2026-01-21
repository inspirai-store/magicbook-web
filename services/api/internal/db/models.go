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
	OpenID    string         `gorm:"uniqueIndex;not null;size:64" json:"open_id"`     // 微信/抖音 openid
	UnionID   string         `gorm:"index;size:64" json:"union_id"`                   // 微信 unionid（跨小程序）
	Platform  string         `gorm:"not null;default:'mock';size:20" json:"platform"` // wechat, douyin, mock
	Nickname  string         `gorm:"size:64" json:"nickname"`
	AvatarURL string         `gorm:"size:512" json:"avatar_url"`
	Phone     string         `gorm:"size:20" json:"phone"`
	Stats     string         `gorm:"type:text" json:"stats,omitempty"` // 用户统计信息 JSON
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
	UserID    uint      `gorm:"index;not null" json:"user_id"` // 关联 c_users.id
	BookID    uint      `gorm:"index;not null" json:"book_id"` // 关联 books.id
	CreatedAt time.Time `json:"created_at"`
}

// TableName 指定收藏表名
func (Favorite) TableName() string {
	return "favorites"
}

// Feedback 用户反馈表
type Feedback struct {
	ID        uint      `gorm:"primarykey" json:"id"`
	UserID    uint      `gorm:"index;not null" json:"user_id"` // 关联 c_users.id
	BookID    uint      `gorm:"index;not null" json:"book_id"` // 关联 books.id
	IsLiked   bool      `gorm:"default:false" json:"is_liked"` // 是否喜欢
	Tags      string    `gorm:"size:256" json:"tags"`          // 标签（逗号分隔）: 有趣,好看,推荐等
	Comment   string    `gorm:"type:text" json:"comment"`      // 评论内容
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName 指定反馈表名
func (Feedback) TableName() string {
	return "feedbacks"
}

// ReadingRecord 阅读记录表
type ReadingRecord struct {
	ID            uint      `gorm:"primarykey" json:"id"`
	UserID        uint      `gorm:"index;not null" json:"user_id"`   // 关联 c_users.id
	BookID        uint      `gorm:"index;not null" json:"book_id"`   // 关联 books.id
	LastPage      int       `gorm:"default:0" json:"last_page"`      // 上次阅读到的页码
	TotalPages    int       `gorm:"default:0" json:"total_pages"`    // 绘本总页数
	Completed     bool      `gorm:"default:false" json:"completed"`  // 是否已完成阅读
	ReadCount     int       `gorm:"default:0" json:"read_count"`     // 阅读次数
	TotalDuration int64     `gorm:"default:0" json:"total_duration"` // 总阅读时长（秒）
	LastReadAt    time.Time `json:"last_read_at"`                    // 上次阅读时间
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// TableName 指定阅读记录表名
func (ReadingRecord) TableName() string {
	return "reading_records"
}

// SearchLog 搜索日志表
type SearchLog struct {
	ID          uint      `gorm:"primarykey" json:"id"`
	UserID      uint      `gorm:"index" json:"user_id"`                   // 关联 c_users.id（可为 0 表示未登录用户）
	Keyword     string    `gorm:"index;not null;size:128" json:"keyword"` // 搜索关键词
	ResultCount int       `gorm:"default:0" json:"result_count"`          // 搜索结果数量
	Platform    string    `gorm:"size:20" json:"platform"`                // 来源平台
	CreatedAt   time.Time `json:"created_at"`
}

// TableName 指定搜索日志表名
func (SearchLog) TableName() string {
	return "search_logs"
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
	ContentKey  string         `json:"content_key"`                                // 对象存储 key（完整内容 JSON）
	Description string         `gorm:"type:text" json:"description"`               // 绘本简介
	AgeRange    string         `gorm:"size:20" json:"age_range"`                   // 年龄段: "0-3", "3-6", "6-9", "9+"
	Status      string         `gorm:"default:'draft';size:20" json:"status"`      // draft, reviewing, published, archived
	CreatorID   uint           `json:"creator_id"`                                 // 创建者（管理员 ID）
	Tags        []Tag          `gorm:"many2many:book_tags;" json:"tags,omitempty"` // 标签（多对多关系）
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

// Tag 标签表
type Tag struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	Name      string         `gorm:"uniqueIndex;not null;size:32" json:"name"` // 标签名（如：冒险、教育、睡前）
	Category  string         `gorm:"index;not null;size:32" json:"category"`   // 标签分类: art_style, story_type, emotion_tone, edu_theme, character_type, scene_setting
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定标签表名
func (Tag) TableName() string {
	return "tags"
}

// BookTag 绘本-标签关联表（多对多中间表）
type BookTag struct {
	BookID    uint      `gorm:"primaryKey" json:"book_id"`
	TagID     uint      `gorm:"primaryKey" json:"tag_id"`
	CreatedAt time.Time `json:"created_at"`
}

// TableName 指定关联表名
func (BookTag) TableName() string {
	return "book_tags"
}

// CharacterTag 角色-标签关联表（用于画风偏好等）
type CharacterTag struct {
	CharacterProfileID uint      `gorm:"primaryKey" json:"character_profile_id"`
	TagID              uint      `gorm:"primaryKey" json:"tag_id"`
	CreatedAt          time.Time `json:"created_at"`
}

// TableName 指定角色标签关联表名
func (CharacterTag) TableName() string {
	return "character_tags"
}

// ================== AI 服务相关模型 ==================

// AIProvider AI 提供商配置表
type AIProvider struct {
	ID          uint   `gorm:"primarykey" json:"id"`
	Name        string `gorm:"uniqueIndex;not null;size:32" json:"name"` // gemini, openai, claude, deepseek
	DisplayName string `gorm:"not null;size:64" json:"display_name"`     // 显示名称
	APIKey      string `gorm:"size:512" json:"-"`                        // 加密存储的 API Key（不返回给前端）
	APIBaseURL  string `gorm:"size:256" json:"api_base_url"`             // 自定义 API 地址（可选）
	IsEnabled   bool   `gorm:"default:true" json:"is_enabled"`           // 是否启用

	// 隧道配置
	UseTunnel         bool   `gorm:"default:false" json:"use_tunnel"`     // 是否使用隧道
	TunnelEndpointIDs string `gorm:"size:256" json:"tunnel_endpoint_ids"` // 隧道节点 ID 列表（逗号分隔）

	// 测试状态
	LastTestAt     *time.Time `json:"last_test_at,omitempty"`          // 最后测试时间
	LastTestStatus string     `gorm:"size:20" json:"last_test_status"` // 最后测试状态: success, failed
	LastTestError  string     `gorm:"size:512" json:"last_test_error"` // 最后测试错误信息

	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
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
	Scene      string         `gorm:"not null;size:32;index" json:"scene"` // text, image, audio
	ProviderID uint           `gorm:"not null" json:"provider_id"`         // 关联 ai_providers.id
	Provider   *AIProvider    `gorm:"foreignKey:ProviderID" json:"provider,omitempty"`
	Model      string         `gorm:"not null;size:64" json:"model"`   // 具体模型名
	IsDefault  bool           `gorm:"default:false" json:"is_default"` // 是否为该场景默认
	Priority   int            `gorm:"default:0" json:"priority"`       // 优先级（fallback 顺序）
	Config     string         `gorm:"type:text" json:"config"`         // 额外参数 JSON 字符串（temperature 等）
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定 AI 场景配置表名
func (AISceneConfig) TableName() string {
	return "ai_scene_configs"
}

// AIModel AI 模型表（从提供商 API 同步或手动添加的模型列表）
type AIModel struct {
	ID          uint           `gorm:"primarykey" json:"id"`
	ProviderID  uint           `gorm:"index;not null" json:"provider_id"` // 关联 ai_providers.id
	Provider    *AIProvider    `gorm:"foreignKey:ProviderID" json:"provider,omitempty"`
	ModelID     string         `gorm:"not null;size:128" json:"model_id"` // 模型 ID（如 gemini-2.0-flash）
	DisplayName string         `gorm:"size:128" json:"display_name"`      // 显示名称
	Description string         `gorm:"size:512" json:"description"`       // 描述
	Scene       string         `gorm:"size:32;index" json:"scene"`        // 支持的场景：text, image, audio
	InputLimit  int            `gorm:"default:0" json:"input_limit"`      // 输入 token 限制
	OutputLimit int            `gorm:"default:0" json:"output_limit"`     // 输出 token 限制
	IsAvailable bool           `gorm:"default:true" json:"is_available"`  // 是否激活（可用于场景配置）
	IsSynced    bool           `gorm:"default:false" json:"is_synced"`    // 是否来自 API 同步（区分手动添加）
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定 AI 模型表名
func (AIModel) TableName() string {
	return "ai_models"
}

// AIScene 场景类型常量
const (
	AISceneText      = "text"       // 文本生成
	AISceneImage     = "image"      // 图像生成
	AISceneAudio     = "audio"      // 语音生成
	AISceneImageEdit = "image_edit" // 图像编辑
)

// AIProviderName 提供商名称常量
const (
	AIProviderGemini   = "gemini"
	AIProviderOpenAI   = "openai"
	AIProviderClaude   = "claude"
	AIProviderDeepSeek = "deepseek"
	AIProviderQwen     = "qwen"
)

// ================== 隧道服务相关模型 ==================

// TunnelEndpoint 隧道节点配置表
type TunnelEndpoint struct {
	ID        uint   `gorm:"primarykey" json:"id"`
	Name      string `gorm:"uniqueIndex;not null;size:64" json:"name"` // 节点名称
	Endpoint  string `gorm:"not null;size:256" json:"endpoint"`        // 节点地址（如 https://tunnel.example.com）
	APIKey    string `gorm:"size:256" json:"-"`                        // 隧道认证密钥（不返回给前端）
	Priority  int    `gorm:"default:0" json:"priority"`                // 优先级（越大越优先）
	IsEnabled bool   `gorm:"default:true" json:"is_enabled"`           // 是否启用
	Region    string `gorm:"size:32" json:"region"`                    // 区域标识（如：香港、日本、美国）

	// 健康状态
	IsHealthy      bool       `gorm:"default:true" json:"is_healthy"`             // 是否健康
	LastCheckAt    *time.Time `json:"last_check_at,omitempty"`                    // 最后检查时间
	LastCheckError string     `gorm:"size:512" json:"last_check_error,omitempty"` // 最后检查错误
	FailCount      int        `gorm:"default:0" json:"fail_count"`                // 连续失败次数

	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定隧道节点表名
func (TunnelEndpoint) TableName() string {
	return "tunnel_endpoints"
}

// HasAPIKey 返回是否已配置 API Key
func (t *TunnelEndpoint) HasAPIKey() bool {
	return t.APIKey != ""
}

// ================== 生成任务相关模型 ==================

// GenerationTask 生成任务表
type GenerationTask struct {
	ID                  uint      `gorm:"primarykey" json:"id"`
	Status              string    `gorm:"not null;default:'pending';size:20;index" json:"status"` // pending, running, completed, failed, cancelled
	CurrentStep         string    `gorm:"size:20" json:"current_step"`                            // story, character, image, audio
	CurrentPage         int       `json:"current_page"`                                           // 当前页码 (0-indexed)
	TotalPages          int       `json:"total_pages"`                                            // 总页数
	RequestPayload      string    `gorm:"type:text" json:"-"`                                     // 生成参数 JSON
	PartialResult       string    `gorm:"type:longtext" json:"-"`                                 // 部分结果 JSON (断点续传)
	ErrorMessage        string    `gorm:"type:text" json:"error_message"`                         // 错误信息
	BookID              *uint     `json:"book_id"`                                                // 完成后关联的书籍 ID
	CreatorID           uint      `gorm:"not null;index" json:"creator_id"`                       // 创建者 (管理员 ID)
	CharacterIDs        string    `gorm:"size:256" json:"character_ids"`                          // 角色参考图 IDs（逗号分隔）
	CharactersGenerated bool      `gorm:"default:false" json:"characters_generated"`              // 是否已生成角色参考图
	CreatedAt           time.Time `json:"created_at"`
	UpdatedAt           time.Time `json:"updated_at"`
}

// TableName 指定生成任务表名
func (GenerationTask) TableName() string {
	return "generation_tasks"
}

// TaskStatus 任务状态常量
const (
	TaskStatusPending   = "pending"   // 待处理
	TaskStatusRunning   = "running"   // 运行中
	TaskStatusCompleted = "completed" // 已完成
	TaskStatusFailed    = "failed"    // 失败
	TaskStatusCancelled = "cancelled" // 已取消
)

// TaskStep 任务步骤常量
const (
	TaskStepStory     = "story"     // 生成故事
	TaskStepCharacter = "character" // 提取角色并生成参考图
	TaskStepImage     = "image"     // 生成图片
	TaskStepAudio     = "audio"     // 生成音频
)

// ================== 批任务相关模型 ==================

// BatchTask 批任务（用于批量生成角色形象 / 绘本）
type BatchTask struct {
	ID             uint      `gorm:"primarykey" json:"id"`
	Type           string    `gorm:"not null;size:32;index" json:"type"`                     // characters, books
	Status         string    `gorm:"not null;default:'pending';size:20;index" json:"status"` // pending, running, completed, failed, cancelled
	CurrentIndex   int       `gorm:"default:0" json:"current_index"`                         // 当前执行到的 item index（0-based）
	TotalItems     int       `gorm:"default:0" json:"total_items"`
	SuccessCount   int       `gorm:"default:0" json:"success_count"`
	FailedCount    int       `gorm:"default:0" json:"failed_count"`
	RequestPayload string    `gorm:"type:longtext" json:"-"`           // 批任务配置 JSON
	ErrorMessage   string    `gorm:"type:text" json:"error_message"`   // 批任务级别错误信息
	CreatorID      uint      `gorm:"not null;index" json:"creator_id"` // 创建者 (管理员 ID)
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

// TableName 指定批任务表名
func (BatchTask) TableName() string {
	return "batch_tasks"
}

// BatchTaskItem 批任务子项
type BatchTaskItem struct {
	ID           uint   `gorm:"primarykey" json:"id"`
	BatchTaskID  uint   `gorm:"not null;index" json:"batch_task_id"`
	ItemIndex    int    `gorm:"not null;index" json:"item_index"`                       // 在批任务中的序号（0-based）
	Status       string `gorm:"not null;default:'pending';size:20;index" json:"status"` // pending, running, completed, failed, skipped
	InputPayload string `gorm:"type:longtext" json:"-"`                                 // 子项输入 JSON（角色信息/任务请求等）
	ErrorMessage string `gorm:"type:text" json:"error_message"`                         // 子项错误信息

	// 结果引用（不同类型的批任务使用其中部分字段）
	CharacterProfileID *uint `gorm:"index" json:"character_profile_id,omitempty"`
	GenerationTaskID   *uint `gorm:"index" json:"generation_task_id,omitempty"`
	BookID             *uint `gorm:"index" json:"book_id,omitempty"`

	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName 指定批任务子项表名
func (BatchTaskItem) TableName() string {
	return "batch_task_items"
}

// BatchTaskType 批任务类型常量
const (
	BatchTaskTypeCharacters = "characters"
	BatchTaskTypeBooks      = "books"
)

// BatchTaskStatus 批任务状态常量
const (
	BatchTaskStatusPending   = "pending"
	BatchTaskStatusRunning   = "running"
	BatchTaskStatusCompleted = "completed"
	BatchTaskStatusFailed    = "failed"
	BatchTaskStatusCancelled = "cancelled"
)

// BatchTaskItemStatus 批任务子项状态常量
const (
	BatchTaskItemStatusPending   = "pending"
	BatchTaskItemStatusRunning   = "running"
	BatchTaskItemStatusCompleted = "completed"
	BatchTaskItemStatusFailed    = "failed"
	BatchTaskItemStatusSkipped   = "skipped"
)

// ================== 角色形象库相关模型 ==================

// CharacterProfile 角色形象库
type CharacterProfile struct {
	ID          uint           `gorm:"primarykey" json:"id"`
	Name        string         `gorm:"not null;size:64" json:"name"`                    // 角色名称
	Description string         `gorm:"type:text" json:"description"`                    // 角色描述
	ImageURL    string         `gorm:"size:512" json:"image_url"`                       // 参考图 URL（对象存储公开地址）
	ImageKey    string         `gorm:"size:256" json:"image_key"`                       // 对象存储 Key
	Traits      string         `gorm:"type:text" json:"traits"`                         // 特征描述 JSON
	ArtStyle    string         `gorm:"size:64" json:"art_style"`                        // 画风（保留作为主画风描述）
	Tags        []Tag          `gorm:"many2many:character_tags;" json:"tags,omitempty"` // 角色标签（如画风偏好）
	CreatorID   uint           `gorm:"not null;index" json:"creator_id"`                // 创建者（管理员 ID）
	BookID      *uint          `gorm:"index" json:"book_id"`                            // 来源绘本 ID（可选）
	IsPublic    bool           `gorm:"default:false" json:"is_public"`                  // 是否公开（可供其他管理员使用）
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定角色形象表名
func (CharacterProfile) TableName() string {
	return "character_profiles"
}

// ================== 导入任务相关模型 ==================

// ImportTask 导入任务
type ImportTask struct {
	ID     uint   `gorm:"primarykey" json:"id"`
	Status string `gorm:"not null;default:'pending';size:20;index" json:"status"` // pending, running, completed, failed, cancelled, cleaned
	Phase  string `gorm:"size:20" json:"phase"`                                   // 当前阶段：parsing, processing

	// 文件信息
	ZipFilename string `gorm:"not null;size:256" json:"zip_filename"`  // ZIP 文件名
	ZipSize     int64  `gorm:"default:0" json:"zip_size"`              // ZIP 文件大小（字节）
	ZipTempKey  string `gorm:"size:512" json:"zip_temp_key,omitempty"` // ZIP 临时存储 Key

	// 进度信息
	TotalItems   int `gorm:"default:0" json:"total_items"`   // 总绘本数量
	CurrentIndex int `gorm:"default:0" json:"current_index"` // 当前处理索引
	SuccessCount int `gorm:"default:0" json:"success_count"` // 成功数量
	FailedCount  int `gorm:"default:0" json:"failed_count"`  // 失败数量

	// 错误信息
	ErrorMessage string `gorm:"type:text" json:"error_message,omitempty"` // 错误信息

	// 清理信息
	CleanedAt *time.Time `json:"cleaned_at,omitempty"` // 清理时间

	// 创建者
	CreatorID uint `gorm:"not null;index" json:"creator_id"` // 创建者（管理员 ID）

	// 关联
	Items []ImportTaskItem `gorm:"foreignKey:ImportTaskID" json:"items,omitempty"`

	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName 指定导入任务表名
func (ImportTask) TableName() string {
	return "import_tasks"
}

// ImportTaskItem 导入任务子项
type ImportTaskItem struct {
	ID           uint   `gorm:"primarykey" json:"id"`
	ImportTaskID uint   `gorm:"not null;index" json:"import_task_id"`                   // 关联 import_tasks.id
	ItemIndex    int    `gorm:"not null;index" json:"item_index"`                       // 在任务中的序号（0-based）
	Status       string `gorm:"not null;default:'pending';size:20;index" json:"status"` // pending, running, completed, failed

	// 绘本信息
	BookFolder string `gorm:"not null;size:256" json:"book_folder"` // ZIP 中的文件夹路径
	BookTitle  string `gorm:"size:128" json:"book_title,omitempty"` // 绘本标题（从 manifest 解析）

	// 结果引用
	BookID *uint `gorm:"index" json:"book_id,omitempty"` // 创建的绘本 ID

	// OSS 资源追踪（用于清理）
	UploadedKeys string `gorm:"type:text" json:"-"` // 已上传的 OSS Key 列表（JSON 数组）

	// 错误信息
	ErrorMessage string `gorm:"type:text" json:"error_message,omitempty"` // 错误信息

	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName 指定导入任务子项表名
func (ImportTaskItem) TableName() string {
	return "import_task_items"
}

// ImportTaskStatus 导入任务状态常量
const (
	ImportTaskStatusPending   = "pending"   // 待处理
	ImportTaskStatusRunning   = "running"   // 运行中
	ImportTaskStatusCompleted = "completed" // 已完成
	ImportTaskStatusFailed    = "failed"    // 失败
	ImportTaskStatusCancelled = "cancelled" // 已取消
	ImportTaskStatusCleaned   = "cleaned"   // 已清理
)

// ImportTaskPhase 导入任务阶段常量
const (
	ImportTaskPhaseParsing    = "parsing"    // 解析文件
	ImportTaskPhaseProcessing = "processing" // 处理绘本
)

// ImportTaskItemStatus 导入任务子项状态常量
const (
	ImportTaskItemStatusPending   = "pending"   // 待处理
	ImportTaskItemStatusRunning   = "running"   // 运行中
	ImportTaskItemStatusCompleted = "completed" // 已完成
	ImportTaskItemStatusFailed    = "failed"    // 失败
)

// ================== 提示词模板相关模型 ==================

// PromptTemplate 提示词模板表
type PromptTemplate struct {
	ID           uint           `gorm:"primarykey" json:"id"`
	ProviderName string         `gorm:"not null;size:32;index" json:"provider_name"` // gemini, qwen, openai, 或 'default'
	Scene        string         `gorm:"not null;size:32;index" json:"scene"`         // text, image, audio
	FunctionKey  string         `gorm:"not null;size:64;index" json:"function_key"`  // story_generation, image_prompt, tts 等
	Name         string         `gorm:"not null;size:128" json:"name"`               // 模板名称
	Template     string         `gorm:"type:longtext;not null" json:"template"`      // 模板内容（支持 Go template 语法）
	Variables    string         `gorm:"type:text" json:"variables"`                  // 自定义变量定义 JSON
	IsActive     bool           `gorm:"default:true" json:"is_active"`               // 是否启用
	Version      int            `gorm:"default:1" json:"version"`                    // 当前版本号
	CreatedAt    time.Time      `json:"created_at"`
	UpdatedAt    time.Time      `json:"updated_at"`
	DeletedAt    gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定提示词模板表名
func (PromptTemplate) TableName() string {
	return "prompt_templates"
}

// PromptTemplateVersion 提示词模板历史版本表
type PromptTemplateVersion struct {
	ID         uint      `gorm:"primarykey" json:"id"`
	TemplateID uint      `gorm:"not null;index" json:"template_id"`      // 关联 prompt_templates.id
	Version    int       `gorm:"not null" json:"version"`                // 版本号
	Template   string    `gorm:"type:longtext;not null" json:"template"` // 模板内容
	Variables  string    `gorm:"type:text" json:"variables"`             // 变量定义 JSON
	ChangedBy  string    `gorm:"size:64" json:"changed_by"`              // 修改人
	ChangeNote string    `gorm:"size:256" json:"change_note"`            // 变更说明
	CreatedAt  time.Time `json:"created_at"`
}

// TableName 指定模板历史版本表名
func (PromptTemplateVersion) TableName() string {
	return "prompt_template_versions"
}

// PromptTemplateVariable 模板变量定义结构（用于 JSON 解析）
type PromptTemplateVariable struct {
	Key      string   `json:"key"`               // 变量名
	Label    string   `json:"label"`             // 显示标签
	Type     string   `json:"type"`              // 类型：text, number, select, multiselect
	Options  []string `json:"options,omitempty"` // 选项（select/multiselect 类型）
	Required bool     `json:"required"`          // 是否必填
	Default  string   `json:"default,omitempty"` // 默认值
}

// PromptFunctionKey 模板功能点常量
const (
	PromptFuncStoryGeneration = "story_generation" // 故事生成
	PromptFuncCoverImage      = "cover_image"      // 封面图生成
	PromptFuncPageImage       = "page_image"       // 页面插图生成
	PromptFuncCharacterImage  = "character_image"  // 角色参考图生成
	PromptFuncTTSNarration    = "tts_narration"    // TTS 旁白
)

// ================== 模型对比测试相关模型 ==================

// ModelTestSession 模型测试会话表
type ModelTestSession struct {
	ID           uint           `gorm:"primarykey" json:"id"`
	Scene        string         `gorm:"not null;size:32;index" json:"scene"`     // text/image/audio
	InputType    string         `gorm:"not null;size:32" json:"input_type"`      // manual/test_case
	InputContent string         `gorm:"type:text;not null" json:"input_content"` // 测试输入内容
	TestCaseID   *uint          `gorm:"index" json:"test_case_id"`               // 关联测试用例（可空）
	CreatedAt    time.Time      `gorm:"index" json:"created_at"`
	DeletedAt    gorm.DeletedAt `gorm:"index" json:"-"`

	// 关联
	Results  []ModelTestResult `gorm:"foreignKey:SessionID" json:"results,omitempty"`
	TestCase *ModelTestCase    `gorm:"foreignKey:TestCaseID" json:"test_case,omitempty"`
}

// TableName 指定模型测试会话表名
func (ModelTestSession) TableName() string {
	return "model_test_sessions"
}

// ModelTestResult 模型测试结果表
type ModelTestResult struct {
	ID            uint      `gorm:"primarykey" json:"id"`
	SessionID     uint      `gorm:"not null;index" json:"session_id"`        // 关联测试会话
	ProviderID    uint      `gorm:"not null;index" json:"provider_id"`       // AI 提供商
	ProviderName  string    `gorm:"size:64" json:"provider_name"`            // 提供商名称（冗余存储）
	ModelID       string    `gorm:"not null;size:128" json:"model_id"`       // 模型 ID
	ModelName     string    `gorm:"size:128" json:"model_name"`              // 模型显示名称（冗余存储）
	OutputContent string    `gorm:"type:mediumtext" json:"output_content"`   // 输出内容（文本/URL/Base64 Data URL）
	OutputType    string    `gorm:"size:32" json:"output_type"`              // text/image_url/audio_url
	LatencyMs     int       `json:"latency_ms"`                              // 响应耗时（毫秒）
	Status        string    `gorm:"size:32;default:'success'" json:"status"` // success/timeout/error
	ErrorMessage  string    `gorm:"size:512" json:"error_message"`           // 错误信息
	Label         string    `gorm:"size:32" json:"label"`                    // excellent/good/acceptable/poor
	Note          string    `gorm:"type:text" json:"note"`                   // 备注
	CreatedAt     time.Time `json:"created_at"`

	// 关联
	Provider *AIProvider `gorm:"foreignKey:ProviderID" json:"provider,omitempty"`
}

// TableName 指定模型测试结果表名
func (ModelTestResult) TableName() string {
	return "model_test_results"
}

// ModelTestCase 模型测试用例表
type ModelTestCase struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	Name      string         `gorm:"not null;size:128" json:"name"`      // 用例名称
	Scene     string         `gorm:"not null;size:32;index" json:"scene"` // text/image/audio
	Content   string         `gorm:"type:text;not null" json:"content"`  // 测试内容
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定模型测试用例表名
func (ModelTestCase) TableName() string {
	return "model_test_cases"
}

// 测试结果标签常量
const (
	TestLabelExcellent  = "excellent"  // 优秀
	TestLabelGood       = "good"       // 良好
	TestLabelAcceptable = "acceptable" // 可用
	TestLabelPoor       = "poor"       // 不可用
)

// 测试结果状态常量
const (
	TestStatusSuccess = "success" // 成功
	TestStatusTimeout = "timeout" // 超时
	TestStatusError   = "error"   // 错误
)

// 测试输入类型常量
const (
	TestInputManual   = "manual"    // 手动输入
	TestInputTestCase = "test_case" // 从测试用例
)

// ================== 声音复刻相关模型 ==================

// VoiceClone 复刻音色
type VoiceClone struct {
	ID           uint           `gorm:"primarykey" json:"id"`
	Name         string         `gorm:"size:100;not null" json:"name"`                     // 音色名称
	Description  string         `gorm:"size:500" json:"description"`                       // 描述
	VoiceID      string         `gorm:"size:100;index" json:"voice_id"`                    // Qwen 返回的 voice_id（Qwen 注册成功后填充）
	TargetModel  string         `gorm:"size:100;default:qwen3-tts-vc-realtime-2025-11-27" json:"target_model"` // 目标 TTS 模型
	AudioURL     string         `gorm:"size:500" json:"audio_url"`                         // 原始音频存储 URL
	AudioKey     string         `gorm:"size:256" json:"audio_key"`                         // 原始音频存储 Key
	Duration     int            `gorm:"default:0" json:"duration"`                         // 音频时长(秒)
	Status       string         `gorm:"size:20;default:pending" json:"status"`             // pending/active/failed
	ErrorMessage string         `gorm:"size:500" json:"error_message,omitempty"`           // 错误信息
	CreatedAt    time.Time      `json:"created_at"`
	UpdatedAt    time.Time      `json:"updated_at"`
	DeletedAt    gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName 指定复刻音色表名
func (VoiceClone) TableName() string {
	return "voice_clones"
}

// VoiceClone 状态常量
const (
	VoiceStatusPending = "pending" // 待处理
	VoiceStatusActive  = "active"  // 已激活
	VoiceStatusFailed  = "failed"  // 失败
)
