package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/ai"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/container"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/handlers"
	"github.com/yuni-ai/magic-book/internal/middleware"
	"github.com/yuni-ai/magic-book/internal/routes"
	"github.com/yuni-ai/magic-book/internal/worker"
)

func main() {
	// 命令行参数：仅执行数据库迁移（用于发布时的 K8s Job）
	var migrateOnly bool
	flag.BoolVar(&migrateOnly, "migrate", false, "只执行数据库迁移，不启动服务")
	flag.Parse()

	// 加载配置
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("无法加载配置: %v", err)
	}
	// 启动时打印配置（敏感信息已脱敏）
	cfg.Print()

	// 初始化数据库
	if err := db.InitMySQL(cfg.MySQLDSN); err != nil {
		log.Fatalf("无法连接 MySQL: %v", err)
	}
	log.Println("✅ MySQL 连接成功")

	// 初始化 Redis（使用指定的 DB 编号进行环境隔离）
	if err := db.InitRedis(cfg.RedisAddr, cfg.RedisPassword, cfg.RedisDB); err != nil {
		log.Fatalf("无法连接 Redis: %v", err)
	}
	log.Printf("✅ Redis 连接成功 (db=%d)", cfg.RedisDB)

	// 仅执行迁移：用于发布流程，避免多副本并发迁移
	if migrateOnly {
		if err := db.AutoMigrate(); err != nil {
			log.Fatalf("数据库迁移失败: %v", err)
		}
		log.Println("✅ 数据库迁移完成")

		// 初始化 AI 提供商和场景配置默认数据（幂等，发布环境也可安全执行）
		if err := db.SeedAIProviders(); err != nil {
			log.Printf("⚠️  AI 提供商初始化失败: %v", err)
		}
		if err := db.SeedAISceneConfigs(); err != nil {
			log.Printf("⚠️  AI 场景配置初始化失败: %v", err)
		}
		// 初始化默认提示词模板
		if err := db.SeedPromptTemplates(); err != nil {
			log.Printf("⚠️  提示词模板初始化失败: %v", err)
		}
		log.Println("✅ AI 配置初始化完成")

		// 保持原行为：仅在非 production 环境创建默认管理员（避免线上出现 admin/admin）
		if cfg.Env != "production" {
			// 初始化默认管理员账户
			if err := db.SeedAdmin(); err != nil {
				log.Printf("⚠️  默认管理员创建失败: %v", err)
			}
		}

		log.Println("✅ 迁移模式执行完成，进程退出")
		return
	}

	// 注意：不再在服务启动时自动迁移（避免多副本竞态），迁移由发布 Job 执行

	// 初始化对象存储（MinIO）
	if err := handlers.InitObjectStore(cfg); err != nil {
		log.Printf("⚠️  对象存储初始化失败: %v (继续运行，但对象存储功能不可用)", err)
	} else {
		log.Println("✅ 对象存储连接成功")
	}

	// 初始化 AI Service（支持隧道配置）
	if err := ai.InitGlobalServiceWithConfig(context.Background(), cfg.TunnelHMACSecret); err != nil {
		log.Printf("⚠️  AI Service 初始化失败: %v (继续运行，但 AI 功能可能受限)", err)
	} else {
		log.Println("✅ AI Service 初始化成功")
	}

	// 启动任务 Worker
	var taskWorker *worker.TaskWorker
	var batchWorker *worker.BatchWorker
	var importWorker *worker.ImportWorker
	if store := handlers.GetObjectStore(); store != nil {
		taskWorker = worker.NewTaskWorker(cfg, store)
		taskWorker.Start()
		log.Println("✅ Task Worker 已启动")

		// 启动批任务 Worker（依赖对象存储）
		batchWorker = worker.NewBatchWorker(cfg, store)
		batchWorker.Start()
		log.Println("✅ Batch Worker 已启动")

		// 启动导入任务 Worker（依赖对象存储）
		importWorker = worker.NewImportWorker(cfg, store)
		importWorker.Start()
		log.Println("✅ Import Worker 已启动")
	} else {
		log.Printf("⚠️  Worker 未启动（对象存储未初始化）")
	}

	// 创建 Gin 引擎
	if cfg.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}
	r := gin.New() // 使用 gin.New() 而不是 gin.Default()，避免默认的 Logger 中间件

	// 全局中间件（顺序很重要）
	r.Use(middleware.Logger("/health")) // 自定义日志中间件，跳过健康检查
	r.Use(gin.Recovery())               // 恢复中间件（处理 panic）
	r.Use(middleware.CORS())            // 跨域中间件

	// 初始化依赖注入容器（如果有对象存储则传入）
	var c *container.Container
	if store := handlers.GetObjectStore(); store != nil {
		c = container.NewWithObjectStore(cfg, db.DB, db.RDB, store)
		log.Println("✅ 依赖注入容器初始化成功（含对象存储）")
	} else {
		c = container.New(cfg, db.DB, db.RDB)
		log.Println("✅ 依赖注入容器初始化成功")
	}

	// 注册路由（使用容器注入的 Handler）
	routes.RegisterRoutesWithContainer(r, cfg, c)

	// 启动服务器
	addr := fmt.Sprintf(":%d", cfg.Port)
	srv := &http.Server{
		Addr:    addr,
		Handler: r,
	}

	// 启动服务器 (在协程中运行，以便主协程处理信号)
	go func() {
		log.Printf("🚀 服务器启动在 %s", addr)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("服务器启动失败: %v", err)
		}
	}()

	// 优雅关闭
	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
	<-sigCh
	log.Println("收到关闭信号，正在停止服务...")

	// 先停止 Task Worker
	if taskWorker != nil {
		taskWorker.Stop()
		log.Println("✅ Task Worker 已停止")
	}
	// 再停止 Batch Worker
	if batchWorker != nil {
		batchWorker.Stop()
		log.Println("✅ Batch Worker 已停止")
	}
	// 停止 Import Worker
	if importWorker != nil {
		importWorker.Stop()
		log.Println("✅ Import Worker 已停止")
	}

	// 给 HTTP 服务器 5 秒时间优雅关闭
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		log.Printf("⚠️  服务器关闭超时: %v", err)
	} else {
		log.Println("✅ HTTP 服务器已关闭")
	}
}
