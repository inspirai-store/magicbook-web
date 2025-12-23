package config

import (
	"fmt"
	"os"
)

// Config 应用配置
type Config struct {
	Env            string
	Port           int
	MySQLDSN       string
	RedisAddr      string
	RedisPassword  string
	RedisDB        int    // Redis 数据库编号（0-15）
	JWTSecret      string
	MinIOEndpoint  string
	MinIOAccessKey string
	MinIOSecretKey string
	MinIOBucket    string
	MinIOUseSSL    bool
	GenAIKey       string
}

// Load 从环境变量加载配置
func Load() (*Config, error) {
	cfg := &Config{
		Env:            getEnv("ENV", "development"),
		Port:           getEnvInt("PORT", 13000),
		MySQLDSN:       getEnv("MYSQL_DSN", "root:password@tcp(localhost:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local"),
		RedisAddr:      getEnv("REDIS_ADDR", "localhost:6379"),
		RedisPassword:  getEnv("REDIS_PASSWORD", ""),
		RedisDB:        getEnvInt("REDIS_DB", 0), // 默认使用 db 0
		JWTSecret:      getEnv("JWT_SECRET", "default-secret-change-in-production"),
		MinIOEndpoint:  getEnv("MINIO_ENDPOINT", "localhost:9000"),
		MinIOAccessKey: getEnv("MINIO_ACCESS_KEY", "minio"),
		MinIOSecretKey: getEnv("MINIO_SECRET_KEY", "minio123"),
		MinIOBucket:    getEnv("MINIO_BUCKET", "magicbook"),
		MinIOUseSSL:    getEnvBool("MINIO_USE_SSL", false),
		GenAIKey:       getEnv("GEMINI_API_KEY", ""),
	}

	// 生产环境必须配置 JWT_SECRET
	if cfg.Env == "production" && cfg.JWTSecret == "default-secret-change-in-production" {
		return nil, fmt.Errorf("生产环境必须设置 JWT_SECRET")
	}

	return cfg, nil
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

