# 实现任务列表 - 后端 API 增强（TDD 模式）

## TDD 开发原则

每个功能模块遵循 **Red → Green → Refactor** 循环：
1. **Red**：先写失败的测试用例
2. **Green**：写最小实现让测试通过
3. **Refactor**：重构优化代码

---

## Phase 0：测试基础设施搭建 ✅ 已完成

- [x] 0.1 配置测试环境和依赖
  - [x] 0.1.1 添加测试依赖到 go.mod
    - 添加 `github.com/stretchr/testify` 用于断言和 Mock
    - 运行 `go mod tidy` 确保依赖安装
    - _Requirements: 测试基础设施_

  - [x] 0.1.2 创建测试工具包 testutil
    - 新建 `internal/testutil/setup.go`
    - 实现 `SetupTestRouter()` 创建测试用 Gin 路由
    - 实现 `PerformRequest()` 执行 HTTP 请求
    - 实现 `PerformAuthRequest()` 执行带 Token 请求
    - 实现 `PerformRequestWithHeaders()` 执行带自定义头请求
    - 编写 `setup_test.go` 验证工具函数正常工作
    - _Requirements: 测试基础设施_

  - [x] 0.1.3 创建测试数据夹具
    - 新建 `internal/testutil/fixtures.go`
    - 实现 `TestUser()` 返回测试管理员用户数据
    - 实现 `TestCUser()` 返回测试 C 端用户数据
    - 实现 `TestBook()` 返回测试绘本数据
    - 实现 `TestFavorite()` 返回测试收藏数据
    - 实现 `TestTag()` 返回测试标签数据
    - 实现 `TestCharacterProfile()` 返回测试角色形象数据
    - 实现 `TestGenerationTask()` 返回测试生成任务数据
    - 实现 `TestAIProvider()` 返回测试 AI 提供商数据
    - 编写 `fixtures_test.go` 验证所有夹具函数
    - _Requirements: 测试基础设施_

- [x] 0.2 定义服务接口
  - [x] 0.2.1 创建接口定义目录和基础接口
    - 新建 `internal/interfaces/` 目录
    - 创建 `interfaces/wechat.go` 定义 `IWechatService`
    - 创建 `interfaces/cache.go` 定义 `ICacheService`
    - 创建 `interfaces/storage.go` 定义 `IStorageService`
    - _Requirements: 1.1, 1.2, 8.1_

  - [x] 0.2.2 创建业务服务接口
    - 创建 `interfaces/user.go` 定义 `IUserService`
    - 创建 `interfaces/book.go` 定义 `IBookService`
    - 创建 `interfaces/favorite.go` 定义 `IFavoriteService`
    - 创建 `interfaces/auth.go` 定义 `IAuthService`
    - _Requirements: 3.1, 4.1, 5.1, 6.1_

- [x] 0.3 创建 Mock 实现
  - [x] 0.3.1 创建 Mock 目录和基础 Mock
    - 新建 `internal/mocks/` 目录
    - 创建 `mocks/wechat.go` 实现 `MockWechatService`
    - 创建 `mocks/cache.go` 实现 `MockCacheService`
    - 创建 `mocks/storage.go` 实现 `MockStorageService`
    - _Requirements: 测试基础设施_

  - [x] 0.3.2 创建业务 Mock
    - 创建 `mocks/user.go` 实现 `MockUserService`
    - 创建 `mocks/book.go` 实现 `MockBookService`
    - 创建 `mocks/favorite.go` 实现 `MockFavoriteService`
    - 创建 `mocks/auth.go` 实现 `MockAuthService`
    - _Requirements: 测试基础设施_

- [x] 0.4 添加 justfile 测试命令
  - 修改 `justfile` 添加 `api-test`、`api-test-v`、`api-test-coverage`、`api-test-pkg` 命令
  - 验证 `just api-test-v` 能正常运行（当前 17 个测试全部通过）
  - _Requirements: 测试基础设施_

---

## Phase 1：数据模型扩展（TDD）✅ 已完成

- [x] 1.1 Feedback 模型
  - [x] 1.1.1 [RED] 编写 Feedback 模型测试
    - 新建 `internal/db/models_test.go`
    - 编写 `TestFeedback_Fields` 和 `TestFeedback_TableName`
    - 运行测试，确认失败（模型不存在）
    - _Requirements: 10.3_

  - [x] 1.1.2 [GREEN] 实现 Feedback 模型
    - 在 `internal/db/models.go` 添加 Feedback 结构体
    - 包含 UserID、BookID、IsLiked、Tags、Comment 字段
    - 添加 GORM 标签和索引
    - 运行测试，确认通过
    - _Requirements: 10.3_

- [x] 1.2 ReadingRecord 模型
  - [x] 1.2.1 [RED] 编写 ReadingRecord 模型测试
    - 编写 `TestReadingRecord_Fields` 和 `TestReadingRecord_TableName`
    - 运行测试，确认失败
    - _Requirements: 10.1_

  - [x] 1.2.2 [GREEN] 实现 ReadingRecord 模型
    - 在 `internal/db/models.go` 添加 ReadingRecord 结构体
    - 包含 LastPage、TotalPages、Completed、ReadCount、TotalDuration、LastReadAt 等字段
    - 添加 GORM 标签和索引
    - 运行测试，确认通过
    - _Requirements: 10.1_

- [x] 1.3 SearchLog 模型
  - [x] 1.3.1 [RED] 编写 SearchLog 模型测试
    - 编写 `TestSearchLog_Fields` 和 `TestSearchLog_TableName`
    - 运行测试，确认失败
    - _Requirements: 10.2_

  - [x] 1.3.2 [GREEN] 实现 SearchLog 模型
    - 在 `internal/db/models.go` 添加 SearchLog 结构体
    - 包含 UserID、Keyword、ResultCount、Platform 字段
    - 运行测试，确认通过
    - _Requirements: 10.2_

- [x] 1.4 扩展现有模型
  - [x] 1.4.1 [RED] 编写 CUser.Stats 字段测试
    - 编写 `TestCUser_StatsField` 测试
    - 运行测试，确认失败
    - _Requirements: 10.4_

  - [x] 1.4.2 [GREEN] 扩展 CUser 模型
    - 在 CUser 结构体添加 Stats string 字段（存储 JSON）
    - 运行测试，确认通过
    - _Requirements: 10.4_

  - [x] 1.4.3 [REFACTOR] 更新数据库迁移
    - 在 `AutoMigrate()` 添加 Feedback、ReadingRecord、SearchLog
    - 编译验证通过
    - _Requirements: 10.5_

- [x] 1.5 更新测试夹具
  - 在 `testutil/fixtures.go` 添加：
    - `TestFeedback()`、`TestFeedbackWithIDs()`
    - `TestReadingRecord()`、`TestReadingRecordWithIDs()`
    - `TestSearchLog()`、`TestSearchLogWithKeyword()`
  - 添加对应测试验证所有夹具函数

---

## Phase 2：缓存服务（TDD）✅ 已完成

- [x] 2.1 CacheService
  - [x] 2.1.1 [RED] 编写 CacheService 测试
    - 新建 `internal/services/cache_test.go`
    - 编写 `TestCacheService_Set_Success` 测试
    - 编写 `TestCacheService_Get_Exists` 测试
    - 编写 `TestCacheService_Get_NotExists` 测试
    - 编写 `TestCacheService_Delete_Success` 测试
    - 使用 miniredis 进行测试
    - 运行测试，确认失败（RED）
    - _Requirements: 8.1, 8.2, 8.3_

  - [x] 2.1.2 [GREEN] 实现 CacheService
    - 新建 `internal/services/cache.go`
    - 实现 `NewCacheService(redis *redis.Client) *CacheService`
    - 实现 `Get(key string, dest interface{}) error`
    - 实现 `Set(key string, value interface{}, ttl time.Duration) error`
    - 实现 `Delete(keys ...string) error`
    - 额外实现 `Exists`、`SetNX`、`Incr`、`Expire`、`TTL` 方法
    - 运行测试，确认通过（GREEN）
    - _Requirements: 8.1, 8.2, 8.3_

  - [x] 2.1.3 [REFACTOR] 添加缓存 Key 常量
    - 新建 `internal/services/cache_keys.go`
    - 定义用户、绘本、阅读、搜索、会话、任务等缓存 Key 前缀常量
    - 定义 TTL 常量（Short, Medium, Long, Day, Week, Session）
    - 实现 Key 生成辅助函数
    - 编写 `cache_keys_test.go` 验证所有 Key 函数
    - _Requirements: 8.1, 8.2_

---

## Phase 3：微信登录模块（TDD）✅ 已完成

- [x] 3.1 WechatService
  - [x] 3.1.1 [RED] 编写 WechatService 测试
    - 新建 `internal/services/wechat_test.go`
    - 编写 8 个测试用例覆盖各种场景（成功、无效 code、网络错误、JSON 解析错误、code 过期、频率限制、系统繁忙、空 openid）
    - 使用 httptest 模拟微信 API 响应
    - 运行测试，确认失败（RED）
    - _Requirements: 1.2_

  - [x] 3.1.2 [GREEN] 实现 WechatService
    - 新建 `internal/services/wechat.go`
    - 实现 `NewWechatService(appID, appSecret string) *WechatService`
    - 实现 `Code2Session(code string) (*Code2SessionResult, error)`
    - 定义微信错误码常量和 `WechatError` 类型
    - 运行测试，确认通过（GREEN）
    - _Requirements: 1.2_

- [x] 3.2 AuthHandler.WechatLogin
  - [x] 3.2.1 [RED] 编写 WechatLogin Handler 测试
    - 新建 `internal/handlers/c_auth_test.go`
    - 编写 6 个测试用例（新用户成功、老用户成功、无效 code、缺少 code、空 code、服务不可用）
    - 使用 Mock 服务注入
    - 运行测试，确认失败（RED）
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6, 1.7_

  - [x] 3.2.2 [GREEN] 重构 AuthHandler 支持依赖注入
    - 修改 `internal/handlers/c_auth.go`
    - 创建 `CAuthHandler` 结构体
    - 定义 `IWechatService`、`IUserRepository`、`ICacheService` 接口
    - 实现 `NewCAuthHandler()` 构造函数
    - _Requirements: 1.1_

  - [x] 3.2.3 [GREEN] 实现 WechatLogin 函数
    - 实现 `(h *CAuthHandler) WechatLogin(c *gin.Context)`
    - 调用 `wechatSvc.Code2Session` 获取 openid
    - 查询/创建用户
    - 生成 JWT Token（7 天有效期）
    - 缓存 session_key
    - 运行测试，确认全部通过（GREEN）
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6, 1.7_

- [x] 3.3 AuthHandler.RefreshToken
  - [x] 3.3.1 [RED] 编写 RefreshToken 测试
    - 编写 5 个测试用例（有效刷新、太早刷新、已过期、缺少 token、无效 token）
    - 运行测试，确认失败（RED）
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

  - [x] 3.3.2 [GREEN] 实现 RefreshToken 函数
    - 实现 `(h *CAuthHandler) RefreshToken(c *gin.Context)`
    - 解析当前 Token，检查剩余有效期
    - 实现刷新窗口判断逻辑（剩余 <= 2 天可刷新）
    - 运行测试，确认通过（GREEN）
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 3.4 注册路由 ✅ 已完成
  - 修改 `internal/routes/routes.go`
  - 添加 `POST /api/c/auth/wechat-login` 路由
  - 添加 `POST /api/c/auth/refresh` 路由
  - 保留现有 `mock-wechat` 路由兼容
  - _Requirements: 1.1, 2.1_

---

## Phase 4：收藏模块增强（TDD）✅ 已完成

- [x] 4.1 收藏批量检查
  - [x] 4.1.1 [RED] 编写 CheckFavorites 测试
    - 新建 `internal/handlers/favorites_test.go`
    - 编写 6 个测试用例（成功、空数组、超过 50 个、未登录、无收藏、无效 JSON）
    - 运行测试，确认失败（RED）
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [x] 4.1.2 [GREEN] 实现 CheckFavorites
    - 修改 `internal/handlers/favorites.go`
    - 添加 `FavoriteHandler` 结构体支持依赖注入
    - 添加 `CheckFavorites(c *gin.Context)` 方法
    - 接收 book_ids 数组，限制最大 50 个
    - 运行测试，确认通过（GREEN）
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [x] 4.2 缓存失效逻辑
  - [x] 4.2.1 [RED] 编写缓存失效测试
    - 编写 `TestFavoriteHandler_Add_InvalidatesCache` 测试
    - 编写 `TestFavoriteHandler_Remove_InvalidatesCache` 测试
    - 编写 `TestFavoriteHandler_Add_BookNotFound_Returns404` 测试
    - 编写 `TestFavoriteHandler_Add_AlreadyFavorited_Returns409` 测试
    - 运行测试，确认失败（RED）
    - _Requirements: 8.4_

  - [x] 4.2.2 [GREEN] 实现缓存失效
    - 添加 `IBookRepository` 和 `IFavoriteCacheService` 接口
    - 添加 `NewFavoriteHandlerWithCache` 构造函数
    - 实现 `AddFavorite` 方法，操作成功后清除 `user:favorites:{uid}` 缓存
    - 实现 `RemoveFavorite` 方法，操作成功后清除缓存
    - 运行测试，确认通过（GREEN）
    - _Requirements: 8.4_

- [x] 4.3 注册路由 ✅ 已完成
  - 添加 `POST /api/c/favorites/check` 路由
  - _Requirements: 3.1_

---

## Phase 5：用户反馈模块（TDD）✅ 已完成

- [x] 5.1 FeedbackService
  - [x] 5.1.1 [RED] 编写 FeedbackService 测试
    - 新建 `internal/services/feedback_test.go`
    - 编写 9 个测试用例覆盖 Create、FindByUserAndBook、HasFeedback、Update、GetBookStats
    - 运行测试，确认失败（RED）
    - _Requirements: 4.1, 4.2, 4.3, 4.5, 4.6_

  - [x] 5.1.2 [GREEN] 实现 FeedbackService
    - 新建 `internal/services/feedback.go`
    - 实现 `Create`、`FindByUserAndBook`、`HasFeedback`、`Update`、`Delete`、`GetBookStats` 方法
    - 定义 `ErrFeedbackNotFound`、`ErrFeedbackExists` 错误
    - 运行测试，确认通过（GREEN）
    - _Requirements: 4.1, 4.2, 4.3, 4.5, 4.6_

- [x] 5.2 FeedbackHandler
  - [x] 5.2.1 [RED] 编写 FeedbackHandler 测试
    - 新建 `internal/handlers/feedback_test.go`
    - 编写 10 个测试用例（Create、GetBookFeedback、GetBookStats 及错误场景）
    - 运行测试，确认失败（RED）
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

  - [x] 5.2.2 [GREEN] 实现 FeedbackHandler
    - 新建 `internal/handlers/feedback.go`
    - 创建 `FeedbackHandler` 结构体，注入 IFeedbackService 接口
    - 实现 `Create(c *gin.Context)` 函数
    - 实现 `GetBookFeedback(c *gin.Context)` 函数
    - 实现 `GetBookStats(c *gin.Context)` 函数
    - 运行测试，确认通过（GREEN）
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

- [x] 5.3 注册路由 ✅ 已完成
  - 添加 `POST /api/c/feedback` 路由
  - 添加 `GET /api/c/feedback/book/:id` 路由
  - 添加 `GET /api/c/feedback/book/:id/stats` 路由
  - _Requirements: 4.1, 4.5_

---

## Phase 6：阅读记录模块（TDD）✅ 已完成

- [x] 6.1 ReadingService
  - [x] 6.1.1 [RED] 编写 ReadingService 测试
    - 新建 `internal/services/reading_test.go`
    - 编写 8 个测试用例覆盖 SaveProgress（新/更新/完成）、GetProgress、GetHistory 场景
    - 运行测试，确认失败（RED）
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 6.1.2 [GREEN] 实现 ReadingService
    - 新建 `internal/services/reading.go`
    - 定义 `ErrReadingRecordNotFound` 错误
    - 实现 `SaveProgress`（自动更新 read_count 和 total_duration）
    - 实现 `GetProgress`、`GetHistory` 方法
    - 运行测试，确认通过（GREEN）
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

- [x] 6.2 ReadingHandler
  - [x] 6.2.1 [RED] 编写 ReadingHandler 测试
    - 新建 `internal/handlers/reading_test.go`
    - 编写 10 个测试用例（UpdateProgress、GetProgress、GetHistory 及错误场景）
    - 运行测试，确认失败（RED）
    - _Requirements: 5.1, 5.5_

  - [x] 6.2.2 [GREEN] 实现 ReadingHandler
    - 新建 `internal/handlers/reading.go`
    - 创建 `ReadingHandler` 结构体，注入 IReadingService 接口
    - 实现 `UpdateProgress(c *gin.Context)`
    - 实现 `GetProgress(c *gin.Context)`
    - 实现 `GetHistory(c *gin.Context)`
    - 运行测试，确认通过（GREEN）
    - _Requirements: 5.1, 5.5_

- [x] 6.3 注册路由 ✅ 已完成
  - 添加 `POST /api/c/reading/progress` 路由
  - 添加 `GET /api/c/reading/progress/:book_id` 路由
  - 添加 `GET /api/c/reading/history` 路由
  - _Requirements: 5.1, 5.5_

---

## Phase 7：搜索与配置模块（TDD）✅ 已完成

- [x] 7.1 热门搜索
  - [x] 7.1.1 [RED] 编写热门搜索测试
    - 新建 `internal/handlers/search_test.go`
    - 编写 4 个测试用例（FromCache、FromDB、DBError、WithLimit）
    - 运行测试，确认失败（RED）
    - _Requirements: 6.1, 6.2, 6.3, 6.5_

  - [x] 7.1.2 [GREEN] 实现热门搜索
    - 新建 `internal/handlers/search.go`
    - 定义 `ISearchCacheService` 和 `ISearchLogRepository` 接口
    - 实现 `GetHotKeywords(c *gin.Context)`
    - 实现 cache-aside 模式：优先从缓存获取，未命中则查数据库并缓存
    - 运行测试，确认通过（GREEN）
    - _Requirements: 6.1, 6.2, 6.3, 6.5_

- [x] 7.2 搜索日志记录 ✅ 已完成
  - 创建 `internal/handlers/book_list.go` 实现 `BookListHandler`
  - 当请求包含 keyword 时异步记录到 search_logs
  - 更新路由使用 `c.BookListHandler.ListPublishedBooks`
  - _Requirements: 6.4_

- [x] 7.3 客户端配置
  - [x] 7.3.1 [RED] 编写配置接口测试
    - 新建 `internal/handlers/config_test.go`
    - 编写 3 个测试用例（FromCache、FromDefault、CacheSetFails）
    - 运行测试，确认失败（RED）
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

  - [x] 7.3.2 [GREEN] 实现配置接口
    - 新建 `internal/handlers/config.go`
    - 定义 `ClientConfig` 结构体
    - 实现 `GetConfig(c *gin.Context)`
    - 使用 Redis 缓存配置
    - 运行测试，确认通过（GREEN）
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

- [x] 7.4 注册路由 ✅ 已完成
  - 添加 `GET /api/c/search/hot` 路由
  - 添加 `GET /api/c/config` 路由
  - _Requirements: 6.1, 7.1_

---

## Phase 8：限流中间件（TDD）✅ 已完成

- [x] 8.1 RateLimiter
  - [x] 8.1.1 [RED] 编写限流中间件测试
    - 新建 `internal/middleware/ratelimit_test.go`
    - 编写 6 个测试用例（Normal、IPLimit、UserLimit、WithUserID、StoreError、MultipleRequests）
    - 运行测试，确认失败（RED）
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [x] 8.1.2 [GREEN] 实现限流中间件
    - 新建 `internal/middleware/ratelimit.go`
    - 定义 `IRateLimiterStore` 接口
    - 定义 `RateLimitConfig` 配置结构体
    - 实现 `LimitByIP()` 和 `LimitByUser()` 中间件
    - 实现基于 Redis 的滑动窗口限流（使用 INCR + EXPIRE）
    - 返回 429 状态码和 X-RateLimit-* 头
    - 运行测试，确认通过（GREEN）
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

- [x] 8.2 应用限流中间件 ✅ 已完成
  - 修改路由配置，应用限流到相应接口
  - 登录接口：10 次/分钟/IP
  - 收藏接口：30 次/分钟/用户
  - 反馈接口：10 次/分钟/用户
  - 搜索接口：60 次/分钟/用户
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

---

## Phase 9：绘本内容增强（TDD）✅ 已完成

- [x] 9.1 页面音频接口
  - [x] 9.1.1 [RED] 编写音频接口测试
    - 新建 `internal/handlers/book_audio_test.go`
    - 编写 7 个测试用例（Success、BookNotFound、PageNotFound、InvalidBookID、InvalidPage、NoAudio、UnpublishedBook）
    - 运行测试，确认失败（RED）
    - _Requirements: 11.2, 11.3, 11.4, 11.5_

  - [x] 9.1.2 [GREEN] 实现音频接口
    - 新建 `internal/handlers/book_audio.go`
    - 定义 `IBookAudioService` 接口
    - 定义 `ErrPageNotFound` 错误
    - 实现 `GetPageAudio(c *gin.Context)`
    - 生成带签名的音频 URL（1 小时有效期）
    - 运行测试，确认通过（GREEN）
    - _Requirements: 11.2, 11.3, 11.4, 11.5_

- [x] 9.2 注册路由 ✅ 已完成
  - 添加 `GET /api/c/books/:id/audio/:page` 路由
  - _Requirements: 11.2_

---

## Phase 10：用户统计模块（TDD）✅ 已完成

- [x] 10.1 StatsService
  - [x] 10.1.1 [RED] 编写 StatsService 测试
    - 新建 `internal/services/stats_test.go`
    - 编写 5 个测试用例（GetUserStats_FromCache、GetUserStats_FromDB、RefreshUserStats、InvalidateStats、DBError）
    - 运行测试，确认失败（RED）
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_

  - [x] 10.1.2 [GREEN] 实现 StatsService
    - 新建 `internal/services/stats.go`
    - 定义 `UserStats` 结构体（FavoriteCount、ReadCount、CompletedCount、TotalDuration、FeedbackCount）
    - 定义 `IStatsRepository` 和 `IStatsCacheService` 接口
    - 实现 `GetUserStats`（cache-aside 模式）
    - 实现 `RefreshUserStats`（强制刷新）
    - 实现 `InvalidateStats`（缓存失效）
    - 运行测试，确认通过（GREEN）
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_

- [x] 10.2 增强用户资料接口 ✅ 已完成
  - 创建 `internal/handlers/profile.go` 实现 `ProfileHandler`
  - 调用 `StatsService` 获取统计
  - 在响应中添加 stats 字段（favorites_count, reading_count, completed_count, total_duration, feedback_count）
  - 更新路由使用 `c.ProfileHandler.GetProfile`
  - _Requirements: 12.1, 12.2, 12.3, 12.4_

---

## Phase 11：集成与文档 ✅ 已完成

- [x] 11.1 集成测试
  - 新建 `internal/handlers/integration_test.go`
  - 编写 `TestIntegration_LoginFlow` - 微信登录→用户创建→Token 返回
  - 编写 `TestIntegration_FavoriteFlow` - 添加收藏→检查状态→取消收藏
  - 编写 `TestIntegration_FeedbackFlow` - 提交反馈→查询→获取统计
  - 编写 `TestIntegration_ReadingFlow` - 保存进度→查询进度→获取历史
  - _Requirements: 所有_

- [x] 11.2 测试覆盖率报告
  - 运行 `go test -coverprofile=coverage.out` 生成覆盖率报告
  - 运行 `go tool cover -html=coverage.out -o coverage.html` 生成 HTML 报告
  - 核心模块覆盖率：
    - services: 86.3%
    - middleware: 35.5%
    - handlers: 11.0%（新增模块覆盖率高：feedback 88%+、reading 77%+、search 90%+）
    - testutil: 100%
  - 总测试数：**156 个测试全部通过**
  - _Requirements: 测试质量_

- [x] 11.3 文档更新
  - 更新 `tasks.md` 标记所有 Phase 完成状态
  - _Requirements: 文档_

---

## TDD 检查清单

每个任务完成后确认：
- [x] 测试先于实现编写
- [x] 测试用例覆盖正常和异常场景
- [x] 使用 Mock 隔离外部依赖
- [x] 实现代码最小化（只为通过测试）
- [x] 代码重构后测试仍通过

---

## 完成摘要

### 实现统计

| Phase | 模块 | 状态 | 测试数 |
|-------|------|------|--------|
| 0 | 测试基础设施 | ✅ | 17 |
| 1 | 数据模型扩展 | ✅ | 7 |
| 2 | 缓存服务 | ✅ | 22 |
| 3 | 微信登录模块 | ✅ | 19 |
| 4 | 收藏模块增强 | ✅ | 10 |
| 5 | 用户反馈模块 | ✅ | 19 |
| 6 | 阅读记录模块 | ✅ | 18 |
| 7 | 搜索与配置模块 | ✅ | 7 |
| 8 | 限流中间件 | ✅ | 6 |
| 9 | 绘本音频接口 | ✅ | 7 |
| 10 | 用户统计模块 | ✅ | 5 |
| 11 | 集成测试与文档 | ✅ | 4 |
| **总计** | | | **156** |

### 新增文件

**Services:**
- `internal/services/cache.go` - 缓存服务
- `internal/services/cache_keys.go` - 缓存 Key 常量
- `internal/services/wechat.go` - 微信服务
- `internal/services/feedback.go` - 反馈服务
- `internal/services/reading.go` - 阅读记录服务
- `internal/services/stats.go` - 用户统计服务

**Handlers:**
- `internal/handlers/feedback.go` - 反馈处理器
- `internal/handlers/reading.go` - 阅读处理器
- `internal/handlers/search.go` - 搜索处理器
- `internal/handlers/config.go` - 配置处理器
- `internal/handlers/book_audio.go` - 音频处理器

**Middleware:**
- `internal/middleware/ratelimit.go` - 限流中间件

**Tests:**
- 所有模块都有对应的 `*_test.go` 文件

### 所有任务已完成 ✅

以下任务已全部完成：

1. ✅ **路由注册** - 所有新增 Handler 已注册到路由（`RegisterRoutesWithContainer`）
2. ✅ **搜索日志记录** - 创建 `BookListHandler` 记录搜索关键词
3. ✅ **用户资料统计** - 创建 `ProfileHandler` 添加统计字段
4. ✅ **应用限流中间件** - 在路由配置中应用限流

### 新增整合文件

- `internal/handlers/book_list.go` - 绘本列表处理器（支持搜索日志）
- `internal/handlers/profile.go` - 用户档案处理器（支持统计数据）
- `internal/container/container.go` - 依赖注入容器
- `internal/repository/adapters.go` - 仓库适配器
- `internal/repository/user.go` - 用户仓库
- `internal/repository/favorite.go` - 收藏仓库
- `internal/repository/feedback.go` - 反馈仓库
- `internal/repository/reading.go` - 阅读记录仓库

### 测试运行命令

```bash
# 运行所有测试
go test ./internal/... -v

# 运行特定模块测试
go test ./internal/handlers/... -v -run TestFeedback
go test ./internal/services/... -v -run TestReading

# 生成覆盖率报告
go test ./internal/... -coverprofile=coverage.out
go tool cover -html=coverage.out -o coverage.html

# 运行集成测试
go test ./internal/handlers/... -v -run TestIntegration
```
