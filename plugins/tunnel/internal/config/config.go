package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"gopkg.in/yaml.v3"
)

// Config 隧道服务配置
type Config struct {
	Server    ServerConfig              `yaml:"server"`
	Auth      AuthConfig                `yaml:"auth"`
	Endpoints map[string]EndpointConfig `yaml:"endpoints"`
	Log       LogConfig                 `yaml:"log"`
}

// ServerConfig 服务器配置
type ServerConfig struct {
	Addr         string        `yaml:"addr"`
	ReadTimeout  time.Duration `yaml:"read_timeout"`
	WriteTimeout time.Duration `yaml:"write_timeout"`
	IdleTimeout  time.Duration `yaml:"idle_timeout"`
}

// AuthConfig 认证配置
type AuthConfig struct {
	APIKeys            []APIKeyConfig `yaml:"api_keys"`
	HMACSecret         string         `yaml:"hmac_secret"`
	TimestampTolerance int64          `yaml:"timestamp_tolerance"` // 秒
}

// APIKeyConfig API Key 配置
type APIKeyConfig struct {
	Key              string   `yaml:"key"`
	Name             string   `yaml:"name"`
	AllowedProviders []string `yaml:"allowed_providers"`
	RateLimit        int      `yaml:"rate_limit"` // 每分钟请求数
}

// EndpointConfig AI 端点配置
type EndpointConfig struct {
	BaseURL string        `yaml:"base_url"`
	Timeout time.Duration `yaml:"timeout"`
	Retry   RetryConfig   `yaml:"retry"`
}

// RetryConfig 重试配置
type RetryConfig struct {
	MaxAttempts  int           `yaml:"max_attempts"`
	InitialDelay time.Duration `yaml:"initial_delay"`
	MaxDelay     time.Duration `yaml:"max_delay"`
}

// LogConfig 日志配置
type LogConfig struct {
	Level  string `yaml:"level"`
	Format string `yaml:"format"` // json 或 text
}

// Load 加载配置
func Load() (*Config, error) {
	cfg := defaultConfig()

	// 尝试从配置文件加载
	configPath := getEnv("CONFIG_PATH", "config.yaml")
	if _, err := os.Stat(configPath); err == nil {
		data, err := os.ReadFile(configPath)
		if err != nil {
			return nil, fmt.Errorf("读取配置文件失败: %w", err)
		}
		if err := yaml.Unmarshal(data, cfg); err != nil {
			return nil, fmt.Errorf("解析配置文件失败: %w", err)
		}
	}

	// 环境变量覆盖
	cfg.overrideFromEnv()

	// 验证配置
	if err := cfg.validate(); err != nil {
		return nil, err
	}

	return cfg, nil
}

// defaultConfig 默认配置
func defaultConfig() *Config {
	return &Config{
		Server: ServerConfig{
			Addr:         ":8080",
			ReadTimeout:  30 * time.Second,
			WriteTimeout: 180 * time.Second,
			IdleTimeout:  60 * time.Second,
		},
		Auth: AuthConfig{
			TimestampTolerance: 300, // 5分钟
		},
		Endpoints: map[string]EndpointConfig{
			"gemini": {
				BaseURL: "https://generativelanguage.googleapis.com",
				Timeout: 120 * time.Second,
				Retry: RetryConfig{
					MaxAttempts:  3,
					InitialDelay: 1 * time.Second,
					MaxDelay:     10 * time.Second,
				},
			},
			"openai": {
				BaseURL: "https://api.openai.com",
				Timeout: 120 * time.Second,
				Retry: RetryConfig{
					MaxAttempts:  3,
					InitialDelay: 1 * time.Second,
					MaxDelay:     10 * time.Second,
				},
			},
			"claude": {
				BaseURL: "https://api.anthropic.com",
				Timeout: 120 * time.Second,
				Retry: RetryConfig{
					MaxAttempts:  3,
					InitialDelay: 1 * time.Second,
					MaxDelay:     10 * time.Second,
				},
			},
			"deepseek": {
				BaseURL: "https://api.deepseek.com",
				Timeout: 120 * time.Second,
				Retry: RetryConfig{
					MaxAttempts:  3,
					InitialDelay: 1 * time.Second,
					MaxDelay:     10 * time.Second,
				},
			},
		},
		Log: LogConfig{
			Level:  "info",
			Format: "json",
		},
	}
}

// overrideFromEnv 从环境变量覆盖配置
func (c *Config) overrideFromEnv() {
	// 服务器配置
	if addr := os.Getenv("SERVER_ADDR"); addr != "" {
		c.Server.Addr = addr
	}

	// 认证配置
	if secret := os.Getenv("AUTH_HMAC_SECRET"); secret != "" {
		c.Auth.HMACSecret = secret
	}

	if tolerance := os.Getenv("AUTH_TIMESTAMP_TOLERANCE"); tolerance != "" {
		if v, err := strconv.ParseInt(tolerance, 10, 64); err == nil {
			c.Auth.TimestampTolerance = v
		}
	}

	// API Keys (格式: key1:name1:providers1:limit1,key2:name2:providers2:limit2)
	if apiKeys := os.Getenv("AUTH_API_KEYS"); apiKeys != "" {
		c.Auth.APIKeys = parseAPIKeys(apiKeys)
	}

	// 端点配置
	if geminiURL := os.Getenv("GEMINI_BASE_URL"); geminiURL != "" {
		if ep, ok := c.Endpoints["gemini"]; ok {
			ep.BaseURL = geminiURL
			c.Endpoints["gemini"] = ep
		}
	}

	if openaiURL := os.Getenv("OPENAI_BASE_URL"); openaiURL != "" {
		if ep, ok := c.Endpoints["openai"]; ok {
			ep.BaseURL = openaiURL
			c.Endpoints["openai"] = ep
		}
	}

	if claudeURL := os.Getenv("CLAUDE_BASE_URL"); claudeURL != "" {
		if ep, ok := c.Endpoints["claude"]; ok {
			ep.BaseURL = claudeURL
			c.Endpoints["claude"] = ep
		}
	}

	if deepseekURL := os.Getenv("DEEPSEEK_BASE_URL"); deepseekURL != "" {
		if ep, ok := c.Endpoints["deepseek"]; ok {
			ep.BaseURL = deepseekURL
			c.Endpoints["deepseek"] = ep
		}
	}

	// 日志配置
	if level := os.Getenv("LOG_LEVEL"); level != "" {
		c.Log.Level = level
	}
	if format := os.Getenv("LOG_FORMAT"); format != "" {
		c.Log.Format = format
	}
}

// parseAPIKeys 解析 API Keys 环境变量
// 格式: key1:name1:providers1:limit1,key2:name2:providers2:limit2
// providers 用逗号分隔
func parseAPIKeys(s string) []APIKeyConfig {
	var keys []APIKeyConfig
	for _, part := range strings.Split(s, ",") {
		fields := strings.Split(part, ":")
		if len(fields) < 3 {
			continue
		}
		key := APIKeyConfig{
			Key:              fields[0],
			Name:             fields[1],
			AllowedProviders: strings.Split(fields[2], "|"),
			RateLimit:        1000, // 默认值
		}
		if len(fields) >= 4 {
			if limit, err := strconv.Atoi(fields[3]); err == nil {
				key.RateLimit = limit
			}
		}
		keys = append(keys, key)
	}
	return keys
}

// validate 验证配置
func (c *Config) validate() error {
	if c.Auth.HMACSecret == "" {
		return fmt.Errorf("HMAC 密钥不能为空")
	}

	if len(c.Auth.APIKeys) == 0 {
		return fmt.Errorf("至少需要配置一个 API Key")
	}

	if len(c.Endpoints) == 0 {
		return fmt.Errorf("至少需要配置一个端点")
	}

	return nil
}

// GetAPIKey 根据 key 获取 API Key 配置
func (c *Config) GetAPIKey(key string) *APIKeyConfig {
	for _, k := range c.Auth.APIKeys {
		if k.Key == key {
			return &k
		}
	}
	return nil
}

// IsProviderAllowed 检查 API Key 是否允许访问指定提供商
func (c *Config) IsProviderAllowed(apiKey, provider string) bool {
	keyConfig := c.GetAPIKey(apiKey)
	if keyConfig == nil {
		return false
	}

	for _, p := range keyConfig.AllowedProviders {
		if p == provider || p == "*" {
			return true
		}
	}
	return false
}

func getEnv(key, defaultValue string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return defaultValue
}
