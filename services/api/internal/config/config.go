package config

import (
	"fmt"
	"log"
	"os"
	"strings"
)

// Config 应用配置
type Config struct {
	Env                 string
	Port                int
	MySQLDSN            string
	RedisAddr           string
	RedisPassword       string
	RedisDB             int    // Redis 数据库编号（0-15）
	JWTSecret           string
	MinIOEndpoint       string // MinIO API 端点（用于上传、管理操作）
	MinIOPublicEndpoint string // MinIO 公开访问端点（用于生成公开 URL，可为空则使用 MinIOEndpoint）
	MinIOAccessKey      string
	MinIOSecretKey      string
	MinIOBucket         string
	MinIOUseSSL         bool
	GenAIKey            string
	TunnelHMACSecret    string // 隧道 HMAC 签名密钥
}

// Load 从环境变量加载配置
func Load() (*Config, error) {
	cfg := &Config{
		Env:                getEnv("ENV", "development"),
		Port:               getEnvInt("PORT", 13000),
		MySQLDSN:           getEnv("MYSQL_DSN", "root:password@tcp(localhost:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local"),
		RedisAddr:          getEnv("REDIS_ADDR", "localhost:6379"),
		RedisPassword:      getEnv("REDIS_PASSWORD", ""),
		RedisDB:            getEnvInt("REDIS_DB", 0), // 默认使用 db 0
		JWTSecret:          getEnv("JWT_SECRET", "default-secret-change-in-production"),
		MinIOEndpoint:      getEnv("MINIO_ENDPOINT", "localhost:9000"),
		MinIOPublicEndpoint: getEnv("MINIO_PUBLIC_ENDPOINT", ""), // 默认为空，则使用 MinIOEndpoint
		MinIOAccessKey:     getEnv("MINIO_ACCESS_KEY", "minio"),
		MinIOSecretKey:     getEnv("MINIO_SECRET_KEY", "minio123"),
		MinIOBucket:        getEnv("MINIO_BUCKET", "magicbook"),
		MinIOUseSSL:        getEnvBool("MINIO_USE_SSL", false),
		GenAIKey:           getEnv("GEMINI_API_KEY", ""),
		TunnelHMACSecret:   getEnv("TUNNEL_HMAC_SECRET", ""),
	}

	// 生产环境必须配置 JWT_SECRET
	if cfg.Env == "production" && cfg.JWTSecret == "default-secret-change-in-production" {
		return nil, fmt.Errorf("生产环境必须设置 JWT_SECRET")
	}

	return cfg, nil
}

// Print 在启动时打印已加载的配置（敏感信息会脱敏）
func (c *Config) Print() {
	if c == nil {
		return
	}

	log.Println("========== ✅ Magic Book API Config ==========")
	log.Printf("ENV=%s", c.Env)
	log.Printf("PORT=%d", c.Port)

	// 注意：MySQL DSN 通常包含密码，必须脱敏
	log.Printf("MYSQL_DSN=%s", maskDSN(c.MySQLDSN))

	log.Printf("REDIS_ADDR=%s", c.RedisAddr)
	log.Printf("REDIS_PASSWORD=%s", maskString(c.RedisPassword))
	log.Printf("REDIS_DB=%d", c.RedisDB)

	log.Printf("JWT_SECRET=%s", maskString(c.JWTSecret))

	log.Printf("MINIO_ENDPOINT=%s", c.MinIOEndpoint)
	if c.MinIOPublicEndpoint != "" {
		log.Printf("MINIO_PUBLIC_ENDPOINT=%s", c.MinIOPublicEndpoint)
	}
	log.Printf("MINIO_ACCESS_KEY=%s", c.MinIOAccessKey)
	log.Printf("MINIO_SECRET_KEY=%s", maskString(c.MinIOSecretKey))
	log.Printf("MINIO_BUCKET=%s", c.MinIOBucket)
	log.Printf("MINIO_USE_SSL=%t", c.MinIOUseSSL)

	// GEMINI_API_KEY（字段名为 GenAIKey）
	log.Printf("GEMINI_API_KEY=%s", maskString(c.GenAIKey))

	// 隧道配置
	log.Printf("TUNNEL_HMAC_SECRET=%s", maskString(c.TunnelHMACSecret))
	log.Println("=============================================")
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

func getEnvInt(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		var intVal int
		if _, err := fmt.Sscanf(value, "%d", &intVal); err == nil {
			return intVal
		}
	}
	return defaultValue
}

func getEnvBool(key string, defaultValue bool) bool {
	if value := os.Getenv(key); value != "" {
		return value == "true" || value == "1"
	}
	return defaultValue
}

// maskString 对敏感字符串进行脱敏显示：
// - 空字符串：返回 "(empty)"
// - 长度较短：返回 "****"
// - 其他：保留前2后2，中间用 * 填充
func maskString(s string) string {
	if s == "" {
		return "(empty)"
	}
	if len(s) <= 4 {
		return "****"
	}
	prefix := s[:2]
	suffix := s[len(s)-2:]
	return prefix + strings.Repeat("*", len(s)-4) + suffix
}

// maskDSN 对常见格式 user:pass@tcp(host)/db?... 的 DSN 进行脱敏
func maskDSN(dsn string) string {
	if dsn == "" {
		return "(empty)"
	}
	colon := strings.Index(dsn, ":")
	at := strings.Index(dsn, "@")
	// 仅在同时包含 ":" 和 "@" 且 ":" 在 "@" 之前时，认为是 user:pass@... 格式
	if colon >= 0 && at > colon {
		return dsn[:colon+1] + "****" + dsn[at:]
	}
	// fallback：整体脱敏，避免泄露
	return maskString(dsn)
}


