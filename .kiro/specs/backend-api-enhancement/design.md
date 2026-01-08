# 设计文档 - 后端 API 增强（TDD 模式）

## 概述

本设计文档定义了 Magic Book 后端 API 增强的技术架构和实现方案。采用 **TDD（测试驱动开发）** 模式，先写测试再写实现，确保代码质量和可维护性。

### 设计原则

1. **测试先行**：每个功能模块先编写测试用例，再实现功能代码
2. **接口隔离**：定义服务接口，支持 Mock 测试
3. **依赖注入**：避免全局变量，通过构造函数注入依赖
4. **增量开发**：小步快跑，每次只实现让测试通过的最小代码

### 当前测试基础设施现状

| 方面 | 状态 | 说明 |
|------|------|------|
| 单元测试文件 | ❌ 无 | 27+ 个 handler 文件无测试 |
| 测试依赖 | ⚠️ 最小 | 仅 testify 断言库 |
| Mock 框架 | ❌ 无 | 需要添加 |
| 测试数据库 | ❌ 无 | 需要配置 |
| 可测试性 | ⚠️ 中等 | 全局变量是主要障碍 |

---

## 架构

### TDD 开发流程

```
┌─────────────────────────────────────────────────────────────┐
│                      TDD Cycle                               │
│                                                              │
│    ┌─────────┐      ┌─────────┐      ┌─────────┐           │
│    │   RED   │ ───► │  GREEN  │ ───► │REFACTOR │ ──┐       │
│    │ 写测试  │      │ 写实现  │      │  重构   │   │       │
│    └─────────┘      └─────────┘      └─────────┘   │       │
│         ▲                                           │       │
│         └───────────────────────────────────────────┘       │
└─────────────────────────────────────────────────────────────┘
```

### 整体架构（可测试性优化）

```
┌─────────────────────────────────────────────────────────────┐
│                     HTTP Layer (Gin)                         │
│  ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌───────────┐ │
│  │ RateLimit │  │   CORS    │  │    Auth   │  │   Logger  │ │
│  └───────────┘  └───────────┘  └───────────┘  └───────────┘ │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Handler Layer                             │
│  ┌───────────────────────────────────────────────────────┐  │
│  │  Handlers 通过接口依赖 Services，而非直接依赖实现     │  │
│  │  type Handler struct { svc ServiceInterface }          │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                   Service Interfaces                         │
│  ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌───────────┐ │
│  │ IWechatSvc│  │ ICacheSvc │  │ IBookSvc  │  │ IUserSvc  │ │
│  └───────────┘  └───────────┘  └───────────┘  └───────────┘ │
│         ↓              ↓              ↓              ↓       │
│  ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌───────────┐ │
│  │ 真实实现  │  │ 真实实现  │  │ 真实实现  │  │ 真实实现  │ │
│  └───────────┘  └───────────┘  └───────────┘  └───────────┘ │
│         ↓              ↓              ↓              ↓       │
│  ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌───────────┐ │
│  │ Mock 实现 │  │ Mock 实现 │  │ Mock 实现 │  │ Mock 实现 │ │
│  │ (测试用)  │  │ (测试用)  │  │ (测试用)  │  │ (测试用)  │ │
│  └───────────┘  └───────────┘  └───────────┘  └───────────┘ │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                   Repository Layer                           │
│  ┌───────────┐  ┌───────────┐  ┌───────────┐                │
│  │ IUserRepo │  │ IBookRepo │  │IFavoriteRp│                │
│  └───────────┘  └───────────┘  └───────────┘                │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Infrastructure                            │
│  ┌───────────┐  ┌───────────┐  ┌───────────┐                │
│  │   MySQL   │  │   Redis   │  │ MinIO/OSS │                │
│  └───────────┘  └───────────┘  └───────────┘                │
└─────────────────────────────────────────────────────────────┘
```

### 目录结构（TDD 模式）

```
services/api/
├── internal/
│   ├── interfaces/           # [新增] 服务接口定义
│   │   ├── wechat.go         # IWechatService
│   │   ├── cache.go          # ICacheService
│   │   ├── user.go           # IUserService
│   │   ├── book.go           # IBookService
│   │   ├── favorite.go       # IFavoriteService
│   │   ├── feedback.go       # IFeedbackService
│   │   ├── reading.go        # IReadingService
│   │   └── search.go         # ISearchService
│   │
│   ├── services/             # [新增] 服务实现
│   │   ├── wechat.go         # WechatService 实现
│   │   ├── wechat_test.go    # WechatService 测试
│   │   ├── cache.go          # CacheService 实现
│   │   ├── cache_test.go     # CacheService 测试
│   │   ├── user.go           # UserService 实现
│   │   ├── user_test.go      # UserService 测试
│   │   └── ...
│   │
│   ├── handlers/
│   │   ├── c_auth.go         # [修改] 注入服务接口
│   │   ├── c_auth_test.go    # [新增] Handler 单元测试
│   │   ├── feedback.go       # [新增]
│   │   ├── feedback_test.go  # [新增]
│   │   └── ...
│   │
│   ├── mocks/                # [新增] Mock 实现（自动生成或手写）
│   │   ├── wechat_mock.go
│   │   ├── cache_mock.go
│   │   └── ...
│   │
│   └── testutil/             # [新增] 测试工具
│       ├── setup.go          # 测试环境初始化
│       ├── fixtures.go       # 测试数据夹具
│       ├── gin_test.go       # Gin 测试帮助函数
│       └── db_test.go        # 测试数据库帮助函数
```

---

## 服务接口定义

### 核心接口

```go
// interfaces/wechat.go
package interfaces

// IWechatService 微信服务接口
type IWechatService interface {
    // Code2Session 调用微信 code2Session 接口
    Code2Session(code string) (*Code2SessionResult, error)
    // DecryptUserInfo 解密用户信息
    DecryptUserInfo(sessionKey, encryptedData, iv string) (*UserInfo, error)
}

type Code2SessionResult struct {
    OpenID     string
    SessionKey string
    UnionID    string
}
```

```go
// interfaces/cache.go
package interfaces

import "time"

// ICacheService 缓存服务接口
type ICacheService interface {
    Get(key string, dest interface{}) error
    Set(key string, value interface{}, ttl time.Duration) error
    Delete(keys ...string) error
    Exists(key string) (bool, error)
}
```

```go
// interfaces/user.go
package interfaces

// IUserService C端用户服务接口
type IUserService interface {
    // FindByOpenID 根据 openid 查找用户
    FindByOpenID(openID string) (*CUser, error)
    // Create 创建新用户
    Create(user *CUser) error
    // Update 更新用户信息
    Update(user *CUser) error
    // GetStats 获取用户统计
    GetStats(userID uint) (*UserStats, error)
}
```

```go
// interfaces/feedback.go
package interfaces

// IFeedbackService 反馈服务接口
type IFeedbackService interface {
    // Create 创建反馈
    Create(feedback *Feedback) error
    // FindByUserAndBook 查询用户对某绘本的反馈
    FindByUserAndBook(userID, bookID uint) (*Feedback, error)
    // HasFeedback 检查是否已反馈
    HasFeedback(userID, bookID uint) (bool, error)
}
```

```go
// interfaces/reading.go
package interfaces

// IReadingService 阅读记录服务接口
type IReadingService interface {
    // SaveProgress 保存阅读进度
    SaveProgress(userID, bookID uint, page int, completed bool) error
    // GetHistory 获取阅读历史
    GetHistory(userID uint, page, pageSize int) ([]ReadingRecord, int64, error)
    // GetProgress 获取某本书的阅读进度
    GetProgress(userID, bookID uint) (*ReadingRecord, error)
}
```

---

## 测试策略

### 测试金字塔

```
                    ┌─────────┐
                    │   E2E   │  ← 少量，验证关键流程
                   ─┴─────────┴─
                  ┌─────────────┐
                  │ Integration │  ← 适量，验证模块协作
                 ─┴─────────────┴─
                ┌─────────────────┐
                │   Unit Tests    │  ← 大量，验证单元逻辑
               ─┴─────────────────┴─
```

### 测试分类

| 类型 | 目标 | 工具 | 数量 |
|------|------|------|------|
| 单元测试 | Service/Handler 逻辑 | testify + mock | 大量 |
| 集成测试 | DB/Redis 交互 | testcontainers/sqlmock | 适量 |
| API 测试 | HTTP 端到端 | httptest + gin | 关键流程 |

### 测试命名规范

```go
// 函数名格式：Test<被测函数>_<场景>_<预期结果>
func TestWechatService_Code2Session_ValidCode_ReturnsOpenID(t *testing.T)
func TestWechatService_Code2Session_InvalidCode_ReturnsError(t *testing.T)
func TestFeedbackHandler_Create_AlreadyExists_Returns400(t *testing.T)
```

### Mock 策略

```go
// mocks/wechat_mock.go
type MockWechatService struct {
    mock.Mock
}

func (m *MockWechatService) Code2Session(code string) (*interfaces.Code2SessionResult, error) {
    args := m.Called(code)
    if args.Get(0) == nil {
        return nil, args.Error(1)
    }
    return args.Get(0).(*interfaces.Code2SessionResult), args.Error(1)
}

// 使用示例
func TestAuthHandler_WechatLogin_Success(t *testing.T) {
    // Arrange
    mockWechat := new(MockWechatService)
    mockWechat.On("Code2Session", "valid_code").Return(&interfaces.Code2SessionResult{
        OpenID: "test_open_id",
        SessionKey: "test_session_key",
    }, nil)

    mockUser := new(MockUserService)
    mockUser.On("FindByOpenID", "test_open_id").Return(nil, gorm.ErrRecordNotFound)
    mockUser.On("Create", mock.Anything).Return(nil)

    handler := NewAuthHandler(mockWechat, mockUser, mockCache)

    // Act
    w := performRequest(handler.WechatLogin, "POST", "/auth/wechat-login",
        `{"code": "valid_code"}`)

    // Assert
    assert.Equal(t, http.StatusOK, w.Code)
    mockWechat.AssertExpectations(t)
    mockUser.AssertExpectations(t)
}
```

---

## 数据模型

### 新增表（与之前相同）

#### Feedback（用户反馈）

```go
type Feedback struct {
    ID        uint           `gorm:"primaryKey" json:"id"`
    UserID    uint           `gorm:"not null;index:idx_user_book,unique" json:"user_id"`
    BookID    uint           `gorm:"not null;index:idx_user_book,unique" json:"book_id"`
    IsLiked   bool           `gorm:"not null" json:"is_liked"`
    Tags      datatypes.JSON `json:"tags"`
    Comment   string         `gorm:"type:text" json:"comment,omitempty"`
    CreatedAt time.Time      `json:"created_at"`
    UpdatedAt time.Time      `json:"updated_at"`
}
```

#### ReadingRecord（阅读记录）

```go
type ReadingRecord struct {
    ID            uint      `gorm:"primaryKey" json:"id"`
    UserID        uint      `gorm:"not null;index:idx_user_book,unique" json:"user_id"`
    BookID        uint      `gorm:"not null;index:idx_user_book,unique" json:"book_id"`
    LastPage      int       `gorm:"default:1" json:"last_page"`
    Completed     bool      `gorm:"default:false" json:"completed"`
    ReadCount     int       `gorm:"default:1" json:"read_count"`
    TotalDuration int       `gorm:"default:0" json:"total_duration"`
    FirstReadAt   time.Time `json:"first_read_at"`
    LastReadAt    time.Time `gorm:"index:idx_user_last_read" json:"last_read_at"`
    CreatedAt     time.Time `json:"created_at"`
    UpdatedAt     time.Time `json:"updated_at"`
}
```

#### SearchLog（搜索日志）

```go
type SearchLog struct {
    ID          uint      `gorm:"primaryKey" json:"id"`
    UserID      *uint     `gorm:"index" json:"user_id,omitempty"`
    Keyword     string    `gorm:"type:varchar(100);not null;index" json:"keyword"`
    ResultCount int       `gorm:"default:0" json:"result_count"`
    CreatedAt   time.Time `gorm:"index" json:"created_at"`
}
```

---

## 测试工具函数

### testutil/setup.go

```go
package testutil

import (
    "github.com/gin-gonic/gin"
    "net/http"
    "net/http/httptest"
    "strings"
)

// SetupTestRouter 创建测试用的 Gin 路由
func SetupTestRouter() *gin.Engine {
    gin.SetMode(gin.TestMode)
    return gin.New()
}

// PerformRequest 执行 HTTP 请求
func PerformRequest(r http.Handler, method, path, body string) *httptest.ResponseRecorder {
    req, _ := http.NewRequest(method, path, strings.NewReader(body))
    req.Header.Set("Content-Type", "application/json")
    w := httptest.NewRecorder()
    r.ServeHTTP(w, req)
    return w
}

// PerformAuthRequest 执行带 Token 的 HTTP 请求
func PerformAuthRequest(r http.Handler, method, path, body, token string) *httptest.ResponseRecorder {
    req, _ := http.NewRequest(method, path, strings.NewReader(body))
    req.Header.Set("Content-Type", "application/json")
    req.Header.Set("Authorization", "Bearer "+token)
    w := httptest.NewRecorder()
    r.ServeHTTP(w, req)
    return w
}
```

### testutil/fixtures.go

```go
package testutil

import "time"

// TestUser 测试用户数据
func TestUser() *db.CUser {
    return &db.CUser{
        ID:        1,
        OpenID:    "test_open_id_123",
        Platform:  "wechat_mini",
        Nickname:  "测试用户",
        AvatarURL: "https://example.com/avatar.jpg",
        CreatedAt: time.Now(),
    }
}

// TestBook 测试绘本数据
func TestBook() *db.Book {
    return &db.Book{
        ID:          1,
        Title:       "测试绘本",
        CoverURL:    "https://example.com/cover.jpg",
        Status:      "published",
        PageCount:   12,
        PublishedAt: time.Now(),
    }
}

// TestFeedback 测试反馈数据
func TestFeedback() *db.Feedback {
    return &db.Feedback{
        UserID:  1,
        BookID:  1,
        IsLiked: true,
        Tags:    []byte(`["有趣", "画面精美"]`),
    }
}
```

---

## 依赖注入模式

### Handler 结构体

```go
// handlers/c_auth.go
package handlers

type AuthHandler struct {
    wechatSvc interfaces.IWechatService
    userSvc   interfaces.IUserService
    cacheSvc  interfaces.ICacheService
    jwtSecret string
    jwtExpire time.Duration
}

func NewAuthHandler(
    wechatSvc interfaces.IWechatService,
    userSvc interfaces.IUserService,
    cacheSvc interfaces.ICacheService,
    jwtSecret string,
    jwtExpire time.Duration,
) *AuthHandler {
    return &AuthHandler{
        wechatSvc: wechatSvc,
        userSvc:   userSvc,
        cacheSvc:  cacheSvc,
        jwtSecret: jwtSecret,
        jwtExpire: jwtExpire,
    }
}

func (h *AuthHandler) WechatLogin(c *gin.Context) {
    // 使用注入的服务，而非全局变量
    result, err := h.wechatSvc.Code2Session(req.Code)
    // ...
}
```

### 依赖注入容器（简化版）

```go
// internal/container/container.go
package container

type Container struct {
    Config      *config.Config
    DB          *gorm.DB
    Redis       *redis.Client

    // Services
    WechatSvc   interfaces.IWechatService
    CacheSvc    interfaces.ICacheService
    UserSvc     interfaces.IUserService
    BookSvc     interfaces.IBookService
    FeedbackSvc interfaces.IFeedbackService
    ReadingSvc  interfaces.IReadingService

    // Handlers
    AuthHandler     *handlers.AuthHandler
    BookHandler     *handlers.BookHandler
    FeedbackHandler *handlers.FeedbackHandler
    ReadingHandler  *handlers.ReadingHandler
}

func NewContainer(cfg *config.Config) (*Container, error) {
    c := &Container{Config: cfg}

    // 初始化基础设施
    c.DB = db.InitDB(cfg)
    c.Redis = db.InitRedis(cfg)

    // 初始化服务
    c.CacheSvc = services.NewCacheService(c.Redis)
    c.WechatSvc = services.NewWechatService(cfg.WechatAppID, cfg.WechatAppSecret)
    c.UserSvc = services.NewUserService(c.DB)
    // ...

    // 初始化 Handler
    c.AuthHandler = handlers.NewAuthHandler(c.WechatSvc, c.UserSvc, c.CacheSvc, cfg.JWTSecret, cfg.JWTCUserExpire)
    // ...

    return c, nil
}
```

---

## 错误处理

### 业务错误码（与之前相同）

| 错误码 | 说明 | HTTP 状态 |
|--------|------|-----------|
| 10001 | 微信登录失败：code 无效 | 400 |
| 10002 | Token 已过期 | 401 |
| 10003 | Token 刷新窗口未到 | 400 |
| 20001 | 绘本不存在 | 404 |
| 20002 | 绘本未发布 | 403 |
| 30001 | 已收藏（幂等成功） | 200 |
| 30002 | 收藏不存在 | 404 |
| 40001 | 已反馈，无法重复 | 400 |
| 50001 | 请求过于频繁 | 429 |

---

## 配置与环境变量

### 新增环境变量

```bash
# 微信小程序配置
WECHAT_MINI_APP_ID=wx123456789
WECHAT_MINI_APP_SECRET=your_secret

# JWT C端用户过期时间
JWT_C_USER_EXPIRE=168h

# 测试环境配置
TEST_MYSQL_DSN=root:root123@tcp(127.0.0.1:3306)/magicbook_test
TEST_REDIS_ADDR=localhost:6379
```

---

## 部署与 CI/CD

### 测试命令

```makefile
# Makefile 新增
.PHONY: test test-coverage test-unit test-integration

test:
	cd services/api && go test -v ./...

test-coverage:
	cd services/api && go test -v -coverprofile=coverage.out ./...
	cd services/api && go tool cover -html=coverage.out -o coverage.html

test-unit:
	cd services/api && go test -v -short ./...

test-integration:
	cd services/api && go test -v -run Integration ./...
```

### GitHub Actions（示例）

```yaml
# .github/workflows/api-test.yml
name: API Tests

on:
  push:
    paths:
      - 'services/api/**'
  pull_request:
    paths:
      - 'services/api/**'

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      mysql:
        image: mysql:8.0
        env:
          MYSQL_ROOT_PASSWORD: root123
          MYSQL_DATABASE: magicbook_test
        ports:
          - 3306:3306
      redis:
        image: redis:7
        ports:
          - 6379:6379

    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-go@v5
        with:
          go-version: '1.23'

      - name: Run tests
        working-directory: services/api
        env:
          TEST_MYSQL_DSN: root:root123@tcp(127.0.0.1:3306)/magicbook_test
          TEST_REDIS_ADDR: localhost:6379
        run: |
          go test -v -coverprofile=coverage.out ./...

      - name: Upload coverage
        uses: codecov/codecov-action@v4
        with:
          file: services/api/coverage.out
```
