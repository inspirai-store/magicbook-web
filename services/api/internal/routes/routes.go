package routes

import (
	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/container"
	"github.com/yuni-ai/magic-book/internal/handlers"
	"github.com/yuni-ai/magic-book/internal/middleware"
)

// RegisterRoutes 注册所有路由（兼容旧版，不使用依赖注入）
func RegisterRoutes(r *gin.Engine, cfg *config.Config) {
	// 健康检查
	r.GET("/health", handlers.HealthCheck)

	// API 路由组
	api := r.Group("/api")
	{
		// ========== 管理员端路由 ==========
		// 管理员认证路由（无需 JWT）
		adminAuth := api.Group("/auth")
		{
			adminAuth.POST("/login", handlers.Login(cfg))
		}

		// 管理员书籍路由（需要管理员 JWT）
		adminBooks := api.Group("/admin/books", middleware.Auth(cfg))
		{
			adminBooks.GET("", handlers.ListBooks)
			adminBooks.POST("", handlers.CreateBook)
			adminBooks.POST("/content", handlers.UploadBookContent(cfg)) // 上传绘本内容
			adminBooks.GET("/:id", handlers.GetBook)
			adminBooks.GET("/:id/content", handlers.GetBookContent(cfg)) // 获取绘本内容
			adminBooks.PUT("/:id", handlers.UpdateBook)
			adminBooks.DELETE("/:id", handlers.DeleteBook)
			adminBooks.POST("/:id/objects/presign", handlers.ObjectPresign(cfg))
			adminBooks.POST("/:id/publish", handlers.PublishBook)
			adminBooks.POST("/:id/pages/:pageNum/regenerate", handlers.RegeneratePageContent(cfg)) // 单页重新生成
			adminBooks.POST("/:id/check-fix", handlers.CheckAndFixBook(cfg))                       // 检查并修复缺失组件
			adminBooks.GET("/:id/export", handlers.ExportBook(cfg))                                // 导出单个绘本
			adminBooks.POST("/export", handlers.ExportBooks(cfg))                                  // 批量导出绘本
			adminBooks.POST("/import", handlers.ImportBooks(cfg))                                  // 导入绘本（同步方式，保留兼容）
		}

		// 导入任务路由（异步任务方式，需要管理员 JWT）
		adminImportTasks := api.Group("/admin/import-tasks", middleware.Auth(cfg))
		{
			adminImportTasks.POST("", handlers.CreateImportTask(cfg))
			adminImportTasks.GET("", handlers.ListImportTasks())
			adminImportTasks.GET("/:id", handlers.GetImportTask())
			adminImportTasks.POST("/:id/cancel", handlers.CancelImportTask())
			adminImportTasks.POST("/:id/cleanup", handlers.CleanupImportTask(cfg))
			adminImportTasks.POST("/:id/items/:item_id/retry", handlers.RetryImportTaskItem())
		}

		// GenAI 代理路由（需要管理员 JWT）
		genai := api.Group("/genai", middleware.Auth(cfg))
		{
			genai.POST("/generate", handlers.GenAIProxy(cfg))
			genai.POST("/image", handlers.GenerateImage(cfg))
			genai.POST("/audio", handlers.GenerateAudio(cfg))
		}

		// AI 配置管理路由（需要管理员 JWT）
		adminAI := api.Group("/admin/ai", middleware.Auth(cfg))
		{
			adminAI.GET("/providers", handlers.GetAIProviders())
			adminAI.PUT("/providers/:id", handlers.UpdateAIProvider())
			adminAI.POST("/providers/:id/sync-models", handlers.SyncProviderModels())           // 同步模型列表
			adminAI.GET("/providers/:id/models", handlers.GetProviderModels())                  // 获取提供商模型
			adminAI.POST("/providers/:id/models", handlers.AddProviderModel())                  // 手动添加模型
			adminAI.PUT("/providers/:id/models/:model_id/toggle", handlers.ToggleProviderModel()) // 切换模型激活
			adminAI.DELETE("/providers/:id/models/:model_id", handlers.DeleteProviderModel())   // 删除模型
			adminAI.GET("/scenes", handlers.GetAISceneConfigs())
			adminAI.PUT("/scenes/:scene", handlers.UpdateAISceneConfig())
			adminAI.POST("/test", handlers.TestAIConnection())
			adminAI.GET("/models", handlers.GetAvailableModels())
		}

		// 隧道节点管理路由（需要管理员 JWT）
		// 注：旧版路由不支持隧道功能，请使用 RegisterRoutesWithContainer

		// 生成任务路由（需要管理员 JWT）
		adminTasks := api.Group("/admin/tasks", middleware.Auth(cfg))
		{
			adminTasks.GET("", handlers.ListTasks)
			adminTasks.POST("", handlers.CreateTask)
			adminTasks.GET("/:id", handlers.GetTask)
			adminTasks.POST("/:id/resume", handlers.ResumeTask)
			adminTasks.POST("/:id/cancel", handlers.CancelTask)
			adminTasks.DELETE("/:id", handlers.DeleteTask)
		}

		// 批任务路由（需要管理员 JWT）
		adminBatchTasks := api.Group("/admin/batch-tasks", middleware.Auth(cfg))
		{
			adminBatchTasks.GET("", handlers.ListBatchTasks)
			adminBatchTasks.POST("", handlers.CreateBatchTask)
			adminBatchTasks.GET("/:id", handlers.GetBatchTask)
			adminBatchTasks.POST("/:id/resume", handlers.ResumeBatchTask)
			adminBatchTasks.POST("/:id/cancel", handlers.CancelBatchTask)
			adminBatchTasks.DELETE("/:id", handlers.DeleteBatchTask)
			// 子项操作
			adminBatchTasks.POST("/:id/items/:item_id/retry", handlers.RetryBatchTaskItem)
			adminBatchTasks.POST("/:id/items/:item_id/skip", handlers.SkipBatchTaskItem)
		}

		// 角色形象库路由（需要管理员 JWT）
		adminCharacters := api.Group("/admin/characters", middleware.Auth(cfg))
		{
			adminCharacters.GET("", handlers.ListCharacters)
			adminCharacters.POST("", handlers.CreateCharacter)
			adminCharacters.POST("/generate", handlers.GenerateCharacter(cfg))         // AI 生成角色参考图
			adminCharacters.POST("/suggest", handlers.SuggestCharacters)               // AI 推测主题角色
			adminCharacters.POST("/optimize-prompt", handlers.OptimizeCharacterPrompt) // AI 优化角色描述
			adminCharacters.GET("/:id", handlers.GetCharacter)
			adminCharacters.PUT("/:id", handlers.UpdateCharacter)
			adminCharacters.DELETE("/:id", handlers.DeleteCharacter)
			adminCharacters.GET("/:id/export", handlers.ExportCharacter(cfg)) // 导出单个角色
			adminCharacters.POST("/export", handlers.ExportCharacters(cfg))   // 批量导出角色
			adminCharacters.POST("/import", handlers.ImportCharacters(cfg))   // 导入角色
		}

		// 标签管理路由（需要管理员 JWT）
		adminTags := api.Group("/admin/tags", middleware.Auth(cfg))
		{
			adminTags.GET("", handlers.ListTags)
			adminTags.POST("", handlers.CreateTag)
			adminTags.PUT("/:id", handlers.UpdateTag)
			adminTags.DELETE("/:id", handlers.DeleteTag)
		}

		// ========== C 端用户路由 ==========
		// C 端认证路由（无需 JWT）
		cAuth := api.Group("/c/auth")
		{
			cAuth.POST("/mock-wechat", handlers.MockWechatAuth(cfg))
		}

		// C 端用户信息（需要 C 端 JWT）
		cUser := api.Group("/c/user", middleware.CAuth(cfg))
		{
			cUser.GET("/profile", handlers.GetCUserProfile)
			cUser.PUT("/profile", handlers.UpdateCUserProfile)
		}

		// C 端绘本路由（只读，无需登录即可浏览）
		cBooks := api.Group("/c/books")
		{
			cBooks.GET("", handlers.ListPublishedBooks(cfg))
			cBooks.GET("/:id", handlers.GetPublishedBook(cfg))
			cBooks.GET("/:id/content", handlers.GetPublishedBookContent(cfg)) // 获取绘本内容（从 MinIO）
		}

		// C 端收藏路由（需要 C 端 JWT）
		cFavorites := api.Group("/c/favorites", middleware.CAuth(cfg))
		{
			cFavorites.GET("", handlers.ListFavorites)
			cFavorites.POST("", handlers.AddFavorite)
			cFavorites.DELETE("/:book_id", handlers.RemoveFavorite)
			cFavorites.POST("/sync", handlers.SyncFavorites)
		}
	}
}

// RegisterRoutesWithContainer 注册所有路由（使用依赖注入容器）
// 这是新版路由注册方式，支持所有 TDD 开发的新 Handler
func RegisterRoutesWithContainer(r *gin.Engine, cfg *config.Config, c *container.Container) {
	// 健康检查
	r.GET("/health", handlers.HealthCheck)

	// API 路由组
	api := r.Group("/api")
	{
		// ========== 管理员端路由 ==========
		// 管理员认证路由（无需 JWT）
		adminAuth := api.Group("/auth")
		{
			adminAuth.POST("/login", handlers.Login(cfg))
		}

		// 管理员书籍路由（需要管理员 JWT）
		adminBooks := api.Group("/admin/books", middleware.Auth(cfg))
		{
			adminBooks.GET("", handlers.ListBooks)
			adminBooks.POST("", handlers.CreateBook)
			adminBooks.POST("/content", handlers.UploadBookContent(cfg))
			adminBooks.GET("/:id", handlers.GetBook)
			adminBooks.GET("/:id/content", handlers.GetBookContent(cfg))
			adminBooks.PUT("/:id", handlers.UpdateBook)
			adminBooks.DELETE("/:id", handlers.DeleteBook)
			adminBooks.POST("/:id/objects/presign", handlers.ObjectPresign(cfg))
			adminBooks.POST("/:id/publish", handlers.PublishBook)
			adminBooks.POST("/:id/pages/:pageNum/regenerate", handlers.RegeneratePageContent(cfg))
			adminBooks.POST("/:id/check-fix", handlers.CheckAndFixBook(cfg))
			adminBooks.GET("/:id/export", handlers.ExportBook(cfg))
			adminBooks.POST("/export", handlers.ExportBooks(cfg))
			adminBooks.POST("/import", handlers.ImportBooks(cfg))
		}

		// 导入任务路由（异步任务方式，需要管理员 JWT）
		adminImportTasks := api.Group("/admin/import-tasks", middleware.Auth(cfg))
		{
			adminImportTasks.POST("", handlers.CreateImportTask(cfg))
			adminImportTasks.GET("", handlers.ListImportTasks())
			adminImportTasks.GET("/:id", handlers.GetImportTask())
			adminImportTasks.POST("/:id/cancel", handlers.CancelImportTask())
			adminImportTasks.POST("/:id/cleanup", handlers.CleanupImportTask(cfg))
			adminImportTasks.POST("/:id/items/:item_id/retry", handlers.RetryImportTaskItem())
		}

		// GenAI 代理路由（需要管理员 JWT）
		genai := api.Group("/genai", middleware.Auth(cfg))
		{
			genai.POST("/generate", handlers.GenAIProxy(cfg))
			genai.POST("/image", handlers.GenerateImage(cfg))
			genai.POST("/audio", handlers.GenerateAudio(cfg))
		}

		// AI 配置管理路由（需要管理员 JWT）
		adminAI := api.Group("/admin/ai", middleware.Auth(cfg))
		{
			adminAI.GET("/providers", handlers.GetAIProviders())
			adminAI.PUT("/providers/:id", handlers.UpdateAIProvider())
			adminAI.POST("/providers/:id/sync-models", handlers.SyncProviderModels())
			adminAI.GET("/providers/:id/models", handlers.GetProviderModels())
			adminAI.POST("/providers/:id/models", handlers.AddProviderModel())                    // 手动添加模型
			adminAI.PUT("/providers/:id/models/:model_id/toggle", handlers.ToggleProviderModel()) // 切换模型激活
			adminAI.DELETE("/providers/:id/models/:model_id", handlers.DeleteProviderModel())     // 删除模型
			adminAI.POST("/providers/:id/test-connection", c.TestProviderConnectionHandler.TestProviderConnection) // Provider 连接测试
			adminAI.GET("/scenes", handlers.GetAISceneConfigs())
			adminAI.PUT("/scenes/:scene", handlers.UpdateAISceneConfig())
			adminAI.POST("/test", handlers.TestAIConnection())
			adminAI.GET("/models", handlers.GetAvailableModels())

			// 提示词模板管理路由
			templateHandler := handlers.NewPromptTemplateHandler()
			adminAI.GET("/templates", templateHandler.ListPromptTemplates)
			adminAI.POST("/templates", templateHandler.CreatePromptTemplate)
			adminAI.GET("/templates/builtin-maps", templateHandler.GetBuiltinMaps)
			adminAI.POST("/templates/render", templateHandler.RenderPromptTemplate)
			adminAI.GET("/templates/:id", templateHandler.GetPromptTemplate)
			adminAI.PUT("/templates/:id", templateHandler.UpdatePromptTemplate)
			adminAI.DELETE("/templates/:id", templateHandler.DeletePromptTemplate)
			adminAI.GET("/templates/:id/versions", templateHandler.ListTemplateVersions)
			adminAI.POST("/templates/:id/rollback", templateHandler.RollbackTemplate)
		}

		// 模型测试路由（需要管理员 JWT）
		adminModelTest := api.Group("/admin/model-test", middleware.Auth(cfg))
		{
			// 测试执行
			adminModelTest.POST("/run", c.ModelTestHandler.RunTest())
			// 评判保存
			adminModelTest.PUT("/results/:id/evaluate", c.ModelTestHandler.EvaluateResult())
			// 单个结果重测
			adminModelTest.POST("/results/:id/retest", c.ModelTestHandler.RetestResult())
			// 测试会话管理
			adminModelTest.GET("/sessions", c.ModelTestHandler.ListSessions())
			adminModelTest.GET("/sessions/:id", c.ModelTestHandler.GetSession())
			adminModelTest.DELETE("/sessions/:id", c.ModelTestHandler.DeleteSession())
			// 测试用例管理
			adminModelTest.GET("/cases", c.ModelTestHandler.ListTestCases())
			adminModelTest.POST("/cases", c.ModelTestHandler.CreateTestCase())
			adminModelTest.GET("/cases/:id", c.ModelTestHandler.GetTestCase())
			adminModelTest.PUT("/cases/:id", c.ModelTestHandler.UpdateTestCase())
			adminModelTest.DELETE("/cases/:id", c.ModelTestHandler.DeleteTestCase())
			adminModelTest.POST("/cases/from-session/:session_id", c.ModelTestHandler.CreateTestCaseFromSession())
		}

		// 声音复刻管理路由（需要管理员 JWT）
		if c.VoiceCloneHandler != nil {
			adminVoices := api.Group("/admin/voices", middleware.Auth(cfg))
			{
				adminVoices.GET("", c.VoiceCloneHandler.ListVoices)
				adminVoices.POST("", c.VoiceCloneHandler.CreateVoice)
				adminVoices.GET("/:id", c.VoiceCloneHandler.GetVoice)
				adminVoices.PUT("/:id", c.VoiceCloneHandler.UpdateVoice)
				adminVoices.DELETE("/:id", c.VoiceCloneHandler.DeleteVoice)
				adminVoices.GET("/active", c.VoiceCloneHandler.ListActiveVoices) // 获取可用音色
			}
		}

		// 流式 TTS 路由（需要管理员 JWT）
		adminTTS := api.Group("/admin/tts", middleware.Auth(cfg))
		{
			adminTTS.GET("/stream", c.TTSStreamHandler.Stream)
		}

		// 隧道节点管理路由（需要管理员 JWT）
		adminTunnels := api.Group("/admin/tunnel-endpoints", middleware.Auth(cfg))
		{
			adminTunnels.GET("", c.TunnelEndpointHandler.ListTunnelEndpoints)
			adminTunnels.POST("", c.TunnelEndpointHandler.CreateTunnelEndpoint)
			adminTunnels.GET("/:id", c.TunnelEndpointHandler.GetTunnelEndpoint)
			adminTunnels.PUT("/:id", c.TunnelEndpointHandler.UpdateTunnelEndpoint)
			adminTunnels.DELETE("/:id", c.TunnelEndpointHandler.DeleteTunnelEndpoint)
			adminTunnels.POST("/:id/test", c.TunnelEndpointHandler.TestTunnelEndpoint)
			adminTunnels.PUT("/batch", c.TunnelEndpointHandler.BatchUpdateTunnelEndpoints)
		}

		// 生成任务路由（需要管理员 JWT）
		adminTasks := api.Group("/admin/tasks", middleware.Auth(cfg))
		{
			adminTasks.GET("", handlers.ListTasks)
			adminTasks.POST("", handlers.CreateTask)
			adminTasks.GET("/:id", handlers.GetTask)
			adminTasks.POST("/:id/resume", handlers.ResumeTask)
			adminTasks.POST("/:id/cancel", handlers.CancelTask)
			adminTasks.DELETE("/:id", handlers.DeleteTask)
		}

		// 批任务路由（需要管理员 JWT）
		adminBatchTasks := api.Group("/admin/batch-tasks", middleware.Auth(cfg))
		{
			adminBatchTasks.GET("", handlers.ListBatchTasks)
			adminBatchTasks.POST("", handlers.CreateBatchTask)
			adminBatchTasks.GET("/:id", handlers.GetBatchTask)
			adminBatchTasks.POST("/:id/resume", handlers.ResumeBatchTask)
			adminBatchTasks.POST("/:id/cancel", handlers.CancelBatchTask)
			adminBatchTasks.DELETE("/:id", handlers.DeleteBatchTask)
			adminBatchTasks.POST("/:id/items/:item_id/retry", handlers.RetryBatchTaskItem)
			adminBatchTasks.POST("/:id/items/:item_id/skip", handlers.SkipBatchTaskItem)
		}

		// 角色形象库路由（需要管理员 JWT）
		adminCharacters := api.Group("/admin/characters", middleware.Auth(cfg))
		{
			adminCharacters.GET("", handlers.ListCharacters)
			adminCharacters.POST("", handlers.CreateCharacter)
			adminCharacters.POST("/generate", handlers.GenerateCharacter(cfg))
			adminCharacters.POST("/suggest", handlers.SuggestCharacters)
			adminCharacters.POST("/optimize-prompt", handlers.OptimizeCharacterPrompt)
			adminCharacters.GET("/:id", handlers.GetCharacter)
			adminCharacters.PUT("/:id", handlers.UpdateCharacter)
			adminCharacters.DELETE("/:id", handlers.DeleteCharacter)
			adminCharacters.GET("/:id/export", handlers.ExportCharacter(cfg))
			adminCharacters.POST("/export", handlers.ExportCharacters(cfg))
			adminCharacters.POST("/import", handlers.ImportCharacters(cfg))
		}

		// 标签管理路由（需要管理员 JWT）
		adminTags := api.Group("/admin/tags", middleware.Auth(cfg))
		{
			adminTags.GET("", handlers.ListTags)
			adminTags.POST("", handlers.CreateTag)
			adminTags.PUT("/:id", handlers.UpdateTag)
			adminTags.DELETE("/:id", handlers.DeleteTag)
		}

		// ========== C 端用户路由 ==========
		// C 端认证路由（无需 JWT）
		cAuth := api.Group("/c/auth")
		{
			// Mock 微信授权（开发阶段使用）
			cAuth.POST("/mock-wechat", handlers.MockWechatAuth(cfg))

			// ===== 新增：微信小程序登录（真实微信登录）=====
			// 登录限流：10 次/分钟/IP
			cAuth.POST("/wechat-login", c.LoginRateLimiter.LimitByIP(), c.CAuthHandler.WechatLogin)

			// ===== 新增：Token 刷新 =====
			cAuth.POST("/refresh", c.CAuthHandler.RefreshToken)
		}

		// C 端用户信息（需要 C 端 JWT）
		cUser := api.Group("/c/user", middleware.CAuth(cfg))
		{
			// ===== 增强：使用 ProfileHandler 返回带统计数据的用户档案 =====
			cUser.GET("/profile", c.ProfileHandler.GetProfile)
			cUser.PUT("/profile", handlers.UpdateCUserProfile)
		}

		// C 端绘本路由（只读，无需登录即可浏览）
		cBooks := api.Group("/c/books")
		{
			// ===== 增强：使用 BookListHandler 支持搜索日志记录 =====
			cBooks.GET("", c.BookListHandler.ListPublishedBooks)
			cBooks.GET("/:id", handlers.GetPublishedBook(cfg))
			cBooks.GET("/:id/content", handlers.GetPublishedBookContent(cfg))

			// ===== 新增：页面音频 URL =====
			cBooks.GET("/:id/audio/:page", c.BookAudioHandler.GetPageAudio)
		}

		// C 端收藏路由（需要 C 端 JWT）
		// 收藏限流：30 次/分钟/用户
		cFavorites := api.Group("/c/favorites", middleware.CAuth(cfg))
		{
			cFavorites.GET("", handlers.ListFavorites)
			cFavorites.POST("", c.FavoriteRateLimiter.LimitByUser(), c.FavoriteHandler.AddFavorite)
			cFavorites.DELETE("/:book_id", c.FavoriteHandler.RemoveFavorite)
			cFavorites.POST("/sync", handlers.SyncFavorites)

			// ===== 新增：批量检查收藏状态 =====
			cFavorites.POST("/check", c.FavoriteHandler.CheckFavorites)
		}

		// ===== 新增：C 端反馈路由（需要 C 端 JWT）=====
		// 反馈限流：10 次/分钟/用户
		cFeedback := api.Group("/c/feedback", middleware.CAuth(cfg))
		{
			cFeedback.POST("", c.FeedbackRateLimiter.LimitByUser(), c.FeedbackHandler.Create)
			cFeedback.GET("/book/:id", c.FeedbackHandler.GetBookFeedback)
		}

		// 反馈统计（公开接口，无需登录）
		cFeedbackPublic := api.Group("/c/feedback")
		{
			cFeedbackPublic.GET("/book/:id/stats", c.FeedbackHandler.GetBookStats)
		}

		// ===== 新增：C 端阅读进度路由（需要 C 端 JWT）=====
		cReading := api.Group("/c/reading", middleware.CAuth(cfg))
		{
			cReading.POST("/progress", c.ReadingHandler.UpdateProgress)
			cReading.GET("/progress/:book_id", c.ReadingHandler.GetProgress)
			cReading.GET("/history", c.ReadingHandler.GetHistory)
		}

		// ===== 新增：C 端搜索路由 =====
		// 搜索限流：60 次/分钟/用户
		cSearch := api.Group("/c/search")
		{
			cSearch.GET("/hot", c.SearchRateLimiter.LimitByUser(), c.SearchHandler.GetHotKeywords)
		}

		// ===== 新增：C 端流式 TTS 路由（需要 C 端 JWT）=====
		cTTS := api.Group("/c/tts", middleware.CAuth(cfg))
		{
			cTTS.GET("/stream", c.TTSStreamHandler.Stream)
		}

		// ===== 新增：C 端配置路由（公开接口，无需登录）=====
		cConfig := api.Group("/c")
		{
			cConfig.GET("/config", c.ConfigHandler.GetConfig)
		}
	}
}
