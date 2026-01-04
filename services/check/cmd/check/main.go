package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"sync"
	"time"

	"github.com/inspireai-org/magic-book/services/check/internal/checker"
	"github.com/inspireai-org/magic-book/services/check/internal/config"
)

func main() {
	log.SetFlags(log.LstdFlags)
	log.SetOutput(os.Stdout)

	log.Println("[INFO] Starting middleware connectivity check...")

	// 加载配置
	cfg, err := config.LoadFromEnv()
	if err != nil {
		log.Fatalf("[ERROR] Failed to load config: %v", err)
	}

	// 创建检查器列表
	checkers := []checker.Checker{
		checker.NewMySQLChecker(cfg.MySQLDSN),
		checker.NewRedisChecker(cfg.RedisAddr, cfg.RedisPassword, cfg.RedisDB),
		checker.NewMinIOChecker(cfg.MinIOEndpoint, cfg.MinIOAccessKey, cfg.MinIOSecretKey, cfg.MinIOBucket, cfg.MinIOUseSSL),
	}

	// 创建上下文
	ctx, cancel := context.WithTimeout(context.Background(), cfg.Timeout)
	defer cancel()

	// 并发执行所有检查
	results := runChecks(ctx, checkers)

	// 输出结果
	printResults(results)

	// 判断是否所有检查都成功
	allSuccess := true
	for _, r := range results {
		if !r.Success {
			allSuccess = false
			break
		}
	}

	if allSuccess {
		log.Println("[INFO] All checks passed successfully!")
		os.Exit(0)
	} else {
		log.Println("[ERROR] Some checks failed")
		os.Exit(1)
	}
}

func runChecks(ctx context.Context, checkers []checker.Checker) []checker.Result {
	var wg sync.WaitGroup
	results := make([]checker.Result, len(checkers))
	resultChan := make(chan checker.Result, len(checkers))

	for _, c := range checkers {
		wg.Add(1)
		go func(ch checker.Checker) {
			defer wg.Done()
			result := runSingleCheck(ctx, ch)
			resultChan <- result
		}(c)
	}

	// 等待所有检查完成
	go func() {
		wg.Wait()
		close(resultChan)
	}()

	// 收集结果
	i := 0
	for r := range resultChan {
		results[i] = r
		i++
	}

	return results
}

func runSingleCheck(ctx context.Context, c checker.Checker) checker.Result {
	start := time.Now()
	log.Printf("[INFO] Running %s check...", c.Name())

	err := c.Check(ctx)
	duration := time.Since(start)

	result := checker.Result{
		Name:     c.Name(),
		Success:  err == nil,
		Error:    err,
		Duration: duration,
	}

	if result.Success {
		log.Printf("[OK] %s check passed (%v)", c.Name(), duration)
	} else {
		log.Printf("[FAIL] %s check failed: %v", c.Name(), err)
	}

	return result
}

func printResults(results []checker.Result) {
	log.Println("\n=== Check Summary ===")
	for _, r := range results {
		fmt.Println(r.String())
	}
}
