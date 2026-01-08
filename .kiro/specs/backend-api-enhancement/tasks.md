# 实现任务列表 - 后端 API 增强（TDD 模式）

## TDD 开发原则

每个功能模块遵循 **Red → Green → Refactor** 循环：
1. **Red**：先写失败的测试用例
2. **Green**：写最小实现让测试通过
3. **Refactor**：重构优化代码

---

## Phase 0：测试基础设施搭建

- [ ] 0.1 配置测试环境和依赖
  - [ ] 0.1.1 添加测试依赖到 go.mod
    - 添加 `github.com/stretchr/testify/mock` 用于 Mock
    - 添加 `github.com/DATA-DOG/go-sqlmock` 用于数据库 Mock（可选）
    - 运行 `go mod tidy` 确保依赖安装
    - _Requirements: 测试基础设施_

  - [ ] 0.1.2 创建测试工具包 testutil
    - 新建 `internal/testutil/setup.go`
    - 实现 `SetupTestRouter()` 创建测试用 Gin 路由
    - 实现 `PerformRequest()` 执行 HTTP 请求
    - 实现 `PerformAuthRequest()` 执行带 Token 请求
    - 编写测试验证工具函数正常工作
    - _Requirements: 测试基础设施_

  - [ ] 0.1.3 创建测试数据夹具
    - 新建 `internal/testutil/fixtures.go`
    - 实现 `TestUser()` 返回测试用户数据
    - 实现 `TestBook()` 返回测试绘本数据
    - 实现 `TestFeedback()` 返回测试反馈数据
    - 实现 `TestReadingRecord()` 返回测试阅读记录
    - _Requirements: 测试基础设施_

- [ ] 0.2 定义服务接口
  - [ ] 0.2.1 创建接口定义目录和基础接口
    - 新建 `internal/interfaces/` 目录
    - 创建 `interfaces/wechat.go` 定义 `IWechatService`
    - 创建 `interfaces/cache.go` 定义 `ICacheService`
    - 创建 `interfaces/user.go` 定义 `IUserService`
    - _Requirements: 1.1, 1.2, 8.1_

  - [ ] 0.2.2 创建业务服务接口
    - 创建 `interfaces/book.go` 定义 `IBookService`
    - 创建 `interfaces/favorite.go` 定义 `IFavoriteService`
    - 创建 `interfaces/feedback.go` 定义 `IFeedbackService`
    - 创建 `interfaces/reading.go` 定义 `IReadingService`
    - 创建 `interfaces/search.go` 定义 `ISearchService`
    - _Requirements: 3.1, 4.1, 5.1, 6.1_

- [ ] 0.3 创建 Mock 实现
  - [ ] 0.3.1 创建 Mock 目录和基础 Mock
    - 新建 `internal/mocks/` 目录
    - 创建 `mocks/wechat_mock.go` 实现 `MockWechatService`
    - 创建 `mocks/cache_mock.go` 实现 `MockCacheService`
    - 创建 `mocks/user_mock.go` 实现 `MockUserService`
    - _Requirements: 测试基础设施_

  - [ ] 0.3.2 创建业务 Mock
    - 创建 `mocks/book_mock.go` 实现 `MockBookService`
    - 创建 `mocks/favorite_mock.go` 实现 `MockFavoriteService`
    - 创建 `mocks/feedback_mock.go` 实现 `MockFeedbackService`
    - 创建 `mocks/reading_mock.go` 实现 `MockReadingService`
    - _Requirements: 测试基础设施_

- [ ] 0.4 添加 Makefile 测试命令
  - 修改 `Makefile` 添加 `test`、`test-coverage`、`test-unit` 命令
  - 验证 `make test` 能正常运行（当前应该 0 个测试）
  - _Requirements: 测试基础设施_

---

## Phase 1：数据模型扩展（TDD）

- [ ] 1.1 Feedback 模型
  - [ ] 1.1.1 [RED] 编写 Feedback 模型测试
    - 新建 `internal/db/models_test.go`（如果不存在）
    - 编写测试用例验证 Feedback 结构体字段
    - 编写测试用例验证 GORM 标签正确性
    - 运行测试，确认失败（模型不存在）
    - _Requirements: 10.3_

  - [ ] 1.1.2 [GREEN] 实现 Feedback 模型
    - 在 `internal/db/models.go` 添加 Feedback 结构体
    - 包含 UserID、BookID、IsLiked、Tags、Comment 字段
    - 添加 GORM 标签和联合唯一索引
    - 运行测试，确认通过
    - _Requirements: 10.3_

- [ ] 1.2 ReadingRecord 模型
  - [ ] 1.2.1 [RED] 编写 ReadingRecord 模型测试
    - 编写测试用例验证 ReadingRecord 结构体字段
    - 编写测试用例验证索引定义
    - 运行测试，确认失败
    - _Requirements: 10.1_

  - [ ] 1.2.2 [GREEN] 实现 ReadingRecord 模型
    - 在 `internal/db/models.go` 添加 ReadingRecord 结构体
    - 包含 LastPage、Completed、ReadCount、TotalDuration 等字段
    - 添加 GORM 标签和索引
    - 运行测试，确认通过
    - _Requirements: 10.1_

- [ ] 1.3 SearchLog 模型
  - [ ] 1.3.1 [RED] 编写 SearchLog 模型测试
    - 编写测试用例验证 SearchLog 结构体
    - 运行测试，确认失败
    - _Requirements: 10.2_

  - [ ] 1.3.2 [GREEN] 实现 SearchLog 模型
    - 在 `internal/db/models.go` 添加 SearchLog 结构体
    - 运行测试，确认通过
    - _Requirements: 10.2_

- [ ] 1.4 扩展现有模型
  - [ ] 1.4.1 [RED] 编写 CUser.Stats 字段测试
    - 编写测试验证 CUser 包含 Stats JSON 字段
    - 运行测试，确认失败
    - _Requirements: 10.4_

  - [ ] 1.4.2 [GREEN] 扩展 CUser 模型
    - 在 CUser 结构体添加 Stats datatypes.JSON 字段
    - 运行测试，确认通过
    - _Requirements: 10.4_

  - [ ] 1.4.3 [REFACTOR] 更新数据库迁移
    - 确保 AutoMigrate 包含所有新模型
    - 验证迁移正常执行
    - _Requirements: 10.5_

---

## Phase 2：缓存服务（TDD）

- [ ] 2.1 CacheService
  - [ ] 2.1.1 [RED] 编写 CacheService 测试
    - 新建 `internal/services/cache_test.go`
    - 编写 `TestCacheService_Set_Success` 测试
    - 编写 `TestCacheService_Get_Exists` 测试
    - 编写 `TestCacheService_Get_NotExists` 测试
    - 编写 `TestCacheService_Delete_Success` 测试
    - 使用 Mock Redis 或 miniredis 进行测试
    - 运行测试，确认失败
    - _Requirements: 8.1, 8.2, 8.3_

  - [ ] 2.1.2 [GREEN] 实现 CacheService
    - 新建 `internal/services/cache.go`
    - 实现 `NewCacheService(redis *redis.Client) *CacheService`
    - 实现 `Get(key string, dest interface{}) error`
    - 实现 `Set(key string, value interface{}, ttl time.Duration) error`
    - 实现 `Delete(keys ...string) error`
    - 运行测试，确认通过
    - _Requirements: 8.1, 8.2, 8.3_

  - [ ] 2.1.3 [REFACTOR] 添加缓存 Key 常量
    - 定义 `KeyPrefixUser`、`KeyPrefixBook` 等常量
    - 定义 TTL 常量
    - 重构代码使用常量
    - _Requirements: 8.1, 8.2_

---

## Phase 3：微信登录模块（TDD）

- [ ] 3.1 WechatService
  - [ ] 3.1.1 [RED] 编写 WechatService 测试
    - 新建 `internal/services/wechat_test.go`
    - 编写 `TestWechatService_Code2Session_ValidCode_ReturnsOpenID` 测试
    - 编写 `TestWechatService_Code2Session_InvalidCode_ReturnsError` 测试
    - 使用 httptest 模拟微信 API 响应
    - 运行测试，确认失败
    - _Requirements: 1.2_

  - [ ] 3.1.2 [GREEN] 实现 WechatService
    - 新建 `internal/services/wechat.go`
    - 实现 `NewWechatService(appID, appSecret string) *WechatService`
    - 实现 `Code2Session(code string) (*Code2SessionResult, error)`
    - 调用微信 `https://api.weixin.qq.com/sns/jscode2session`
    - 解析响应，处理错误码
    - 运行测试，确认通过
    - _Requirements: 1.2_

- [ ] 3.2 AuthHandler.WechatLogin
  - [ ] 3.2.1 [RED] 编写 WechatLogin Handler 测试
    - 新建 `internal/handlers/c_auth_test.go`
    - 编写 `TestAuthHandler_WechatLogin_NewUser_Success` 测试
    - 编写 `TestAuthHandler_WechatLogin_ExistingUser_Success` 测试
    - 编写 `TestAuthHandler_WechatLogin_InvalidCode_Returns400` 测试
    - 使用 Mock 服务注入
    - 运行测试，确认失败
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6, 1.7_

  - [ ] 3.2.2 [GREEN] 重构 AuthHandler 支持依赖注入
    - 修改 `internal/handlers/c_auth.go`
    - 创建 `AuthHandler` 结构体，注入 `IWechatService`、`IUserService`、`ICacheService`
    - 实现 `NewAuthHandler()` 构造函数
    - 运行测试，确认部分通过
    - _Requirements: 1.1_

  - [ ] 3.2.3 [GREEN] 实现 WechatLogin 函数
    - 实现 `(h *AuthHandler) WechatLogin(c *gin.Context)`
    - 调用 `wechatSvc.Code2Session` 获取 openid
    - 查询/创建用户
    - 生成 JWT Token
    - 缓存 session_key
    - 运行测试，确认全部通过
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6, 1.7_

- [ ] 3.3 AuthHandler.RefreshToken
  - [ ] 3.3.1 [RED] 编写 RefreshToken 测试
    - 编写 `TestAuthHandler_RefreshToken_ValidToken_Success` 测试
    - 编写 `TestAuthHandler_RefreshToken_TooEarly_Returns400` 测试
    - 编写 `TestAuthHandler_RefreshToken_Expired_Returns401` 测试
    - 运行测试，确认失败
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

  - [ ] 3.3.2 [GREEN] 实现 RefreshToken 函数
    - 实现 `(h *AuthHandler) RefreshToken(c *gin.Context)`
    - 解析当前 Token，检查剩余有效期
    - 实现刷新窗口判断逻辑
    - 运行测试，确认通过
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [ ] 3.4 注册路由
  - 修改 `internal/routes/routes.go`
  - 添加 `POST /api/c/auth/wechat-login` 路由
  - 添加 `POST /api/c/auth/refresh` 路由
  - 保留现有 `mock-wechat` 路由兼容
  - _Requirements: 1.1, 2.1_

---

## Phase 4：收藏模块增强（TDD）

- [ ] 4.1 收藏批量检查
  - [ ] 4.1.1 [RED] 编写 CheckFavorites 测试
    - 新建 `internal/handlers/favorites_test.go`
    - 编写 `TestFavoriteHandler_Check_Success` 测试
    - 编写 `TestFavoriteHandler_Check_TooManyIDs_Returns400` 测试
    - 编写 `TestFavoriteHandler_Check_Unauthorized_Returns401` 测试
    - 运行测试，确认失败
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [ ] 4.1.2 [GREEN] 实现 CheckFavorites
    - 修改 `internal/handlers/favorites.go`
    - 添加 `CheckFavorites(c *gin.Context)` 函数
    - 接收 book_ids 数组，限制最大 50 个
    - 查询数据库返回收藏状态 map
    - 运行测试，确认通过
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [ ] 4.2 缓存失效逻辑
  - [ ] 4.2.1 [RED] 编写缓存失效测试
    - 编写 `TestFavoriteHandler_Add_InvalidatesCache` 测试
    - 编写 `TestFavoriteHandler_Remove_InvalidatesCache` 测试
    - 运行测试，确认失败
    - _Requirements: 8.4_

  - [ ] 4.2.2 [GREEN] 实现缓存失效
    - 修改 `AddFavorite` 函数，操作成功后清除缓存
    - 修改 `RemoveFavorite` 函数，操作成功后清除缓存
    - 运行测试，确认通过
    - _Requirements: 8.4_

- [ ] 4.3 注册路由
  - 添加 `POST /api/c/favorites/check` 路由
  - _Requirements: 3.1_

---

## Phase 5：用户反馈模块（TDD）

- [ ] 5.1 FeedbackService
  - [ ] 5.1.1 [RED] 编写 FeedbackService 测试
    - 新建 `internal/services/feedback_test.go`
    - 编写 `TestFeedbackService_Create_Success` 测试
    - 编写 `TestFeedbackService_Create_Duplicate_ReturnsError` 测试
    - 编写 `TestFeedbackService_FindByUserAndBook_Exists` 测试
    - 编写 `TestFeedbackService_FindByUserAndBook_NotExists` 测试
    - 运行测试，确认失败
    - _Requirements: 4.1, 4.2, 4.3, 4.5, 4.6_

  - [ ] 5.1.2 [GREEN] 实现 FeedbackService
    - 新建 `internal/services/feedback.go`
    - 实现 `Create`、`FindByUserAndBook`、`HasFeedback` 方法
    - 运行测试，确认通过
    - _Requirements: 4.1, 4.2, 4.3, 4.5, 4.6_

- [ ] 5.2 FeedbackHandler
  - [ ] 5.2.1 [RED] 编写 FeedbackHandler 测试
    - 新建 `internal/handlers/feedback_test.go`
    - 编写 `TestFeedbackHandler_Create_Success` 测试
    - 编写 `TestFeedbackHandler_Create_AlreadyExists_Returns400` 测试
    - 编写 `TestFeedbackHandler_GetBookFeedback_Exists` 测试
    - 编写 `TestFeedbackHandler_GetBookFeedback_NotExists_ReturnsNull` 测试
    - 运行测试，确认失败
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

  - [ ] 5.2.2 [GREEN] 实现 FeedbackHandler
    - 新建 `internal/handlers/feedback.go`
    - 创建 `FeedbackHandler` 结构体，注入服务
    - 实现 `Create(c *gin.Context)` 函数
    - 实现 `GetBookFeedback(c *gin.Context)` 函数
    - 运行测试，确认通过
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

- [ ] 5.3 注册路由
  - 添加 `POST /api/c/feedback` 路由
  - 添加 `GET /api/c/feedback/book/:id` 路由
  - _Requirements: 4.1, 4.5_

---

## Phase 6：阅读记录模块（TDD）

- [ ] 6.1 ReadingService
  - [ ] 6.1.1 [RED] 编写 ReadingService 测试
    - 新建 `internal/services/reading_test.go`
    - 编写 `TestReadingService_SaveProgress_NewRecord` 测试
    - 编写 `TestReadingService_SaveProgress_UpdateExisting` 测试
    - 编写 `TestReadingService_GetHistory_Success` 测试
    - 运行测试，确认失败
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [ ] 6.1.2 [GREEN] 实现 ReadingService
    - 新建 `internal/services/reading.go`
    - 实现 `SaveProgress`、`GetHistory`、`GetProgress` 方法
    - 运行测试，确认通过
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

- [ ] 6.2 ReadingHandler
  - [ ] 6.2.1 [RED] 编写 ReadingHandler 测试
    - 新建 `internal/handlers/reading_test.go`
    - 编写 `TestReadingHandler_UpdateProgress_Success` 测试
    - 编写 `TestReadingHandler_GetHistory_Success` 测试
    - 运行测试，确认失败
    - _Requirements: 5.1, 5.5_

  - [ ] 6.2.2 [GREEN] 实现 ReadingHandler
    - 新建 `internal/handlers/reading.go`
    - 创建 `ReadingHandler` 结构体
    - 实现 `UpdateProgress(c *gin.Context)`
    - 实现 `GetHistory(c *gin.Context)`
    - 运行测试，确认通过
    - _Requirements: 5.1, 5.5_

- [ ] 6.3 注册路由
  - 添加 `POST /api/c/reading/progress` 路由
  - 添加 `GET /api/c/reading/history` 路由
  - _Requirements: 5.1, 5.5_

---

## Phase 7：搜索与配置模块（TDD）

- [ ] 7.1 热门搜索
  - [ ] 7.1.1 [RED] 编写热门搜索测试
    - 新建 `internal/handlers/search_test.go`
    - 编写 `TestSearchHandler_GetHotKeywords_FromCache` 测试
    - 编写 `TestSearchHandler_GetHotKeywords_FromDB` 测试
    - 运行测试，确认失败
    - _Requirements: 6.1, 6.2, 6.3, 6.5_

  - [ ] 7.1.2 [GREEN] 实现热门搜索
    - 新建 `internal/handlers/search.go`
    - 实现 `GetHotKeywords(c *gin.Context)`
    - 优先从 Redis 缓存获取
    - 缓存未命中时从 search_logs 统计
    - 运行测试，确认通过
    - _Requirements: 6.1, 6.2, 6.3, 6.5_

- [ ] 7.2 搜索日志记录
  - [ ] 7.2.1 [RED] 编写搜索日志测试
    - 编写测试验证搜索时记录日志
    - 运行测试，确认失败
    - _Requirements: 6.4_

  - [ ] 7.2.2 [GREEN] 实现搜索日志
    - 修改 `ListPublishedBooks` 函数
    - 当请求包含 keyword 时记录到 search_logs
    - 运行测试，确认通过
    - _Requirements: 6.4_

- [ ] 7.3 客户端配置
  - [ ] 7.3.1 [RED] 编写配置接口测试
    - 新建 `internal/handlers/config_test.go`
    - 编写 `TestConfigHandler_GetConfig_Success` 测试
    - 运行测试，确认失败
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

  - [ ] 7.3.2 [GREEN] 实现配置接口
    - 新建 `internal/handlers/config.go`
    - 实现 `GetClientConfig(c *gin.Context)`
    - 使用 Redis 缓存 10 分钟
    - 运行测试，确认通过
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

- [ ] 7.4 注册路由
  - 添加 `GET /api/c/search/hot` 路由
  - 添加 `GET /api/c/config` 路由
  - _Requirements: 6.1, 7.1_

---

## Phase 8：限流中间件（TDD）

- [ ] 8.1 RateLimiter
  - [ ] 8.1.1 [RED] 编写限流中间件测试
    - 新建 `internal/middleware/ratelimit_test.go`
    - 编写 `TestRateLimit_IPLimit_Exceeded_Returns429` 测试
    - 编写 `TestRateLimit_UserLimit_Exceeded_Returns429` 测试
    - 编写 `TestRateLimit_Normal_Passes` 测试
    - 运行测试，确认失败
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [ ] 8.1.2 [GREEN] 实现限流中间件
    - 新建 `internal/middleware/ratelimit.go`
    - 实现基于 Redis 的滑动窗口限流
    - 支持按 IP 和按用户 ID 限流
    - 返回 429 状态码和 Retry-After 头
    - 运行测试，确认通过
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

- [ ] 8.2 应用限流中间件
  - 修改路由配置，应用限流到相应接口
  - 登录接口：10 次/分钟/IP
  - 收藏接口：30 次/分钟/用户
  - 反馈接口：10 次/分钟/用户
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

---

## Phase 9：绘本内容增强（TDD）

- [ ] 9.1 页面音频接口
  - [ ] 9.1.1 [RED] 编写音频接口测试
    - 编写 `TestBookHandler_GetPageAudio_Success` 测试
    - 编写 `TestBookHandler_GetPageAudio_PageNotFound_Returns404` 测试
    - 运行测试，确认失败
    - _Requirements: 11.2, 11.3, 11.4, 11.5_

  - [ ] 9.1.2 [GREEN] 实现音频接口
    - 修改 `internal/handlers/c_books.go`
    - 添加 `GetPageAudio(c *gin.Context)`
    - 生成带签名的音频 URL
    - 运行测试，确认通过
    - _Requirements: 11.2, 11.3, 11.4, 11.5_

- [ ] 9.2 注册路由
  - 添加 `GET /api/c/books/:id/audio/:page` 路由
  - _Requirements: 11.2_

---

## Phase 10：用户统计模块（TDD）

- [ ] 10.1 StatsService
  - [ ] 10.1.1 [RED] 编写 StatsService 测试
    - 新建 `internal/services/stats_test.go`
    - 编写 `TestStatsService_GetUserStats_Success` 测试
    - 编写 `TestStatsService_IncrementStat_Success` 测试
    - 运行测试，确认失败
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_

  - [ ] 10.1.2 [GREEN] 实现 StatsService
    - 新建 `internal/services/stats.go`
    - 实现 `GetUserStats`、`IncrementStat`、`RefreshUserStats`
    - 运行测试，确认通过
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_

- [ ] 10.2 增强用户资料接口
  - [ ] 10.2.1 [RED] 编写带统计的用户资料测试
    - 编写 `TestAuthHandler_GetProfile_IncludesStats` 测试
    - 运行测试，确认失败
    - _Requirements: 12.1_

  - [ ] 10.2.2 [GREEN] 实现统计返回
    - 修改 `GetCUserProfile` 函数
    - 调用 `StatsService` 获取统计
    - 在响应中添加 stats 字段
    - 运行测试，确认通过
    - _Requirements: 12.1, 12.2, 12.3, 12.4_

---

## Phase 11：集成与文档

- [ ] 11.1 集成测试
  - 编写端到端测试验证完整登录流程
  - 编写端到端测试验证收藏同步流程
  - 编写端到端测试验证反馈提交流程
  - _Requirements: 所有_

- [ ] 11.2 测试覆盖率报告
  - 运行 `make test-coverage` 生成覆盖率报告
  - 确保核心模块覆盖率 > 80%
  - _Requirements: 测试质量_

- [ ] 11.3 文档更新
  - 更新 CLAUDE.md 项目指南
  - 更新 API 需求文档标记已实现
  - 添加测试运行说明
  - _Requirements: 文档_

---

## TDD 检查清单

每个任务完成后确认：
- [ ] 测试先于实现编写
- [ ] 测试用例覆盖正常和异常场景
- [ ] 使用 Mock 隔离外部依赖
- [ ] 实现代码最小化（只为通过测试）
- [ ] 代码重构后测试仍通过
