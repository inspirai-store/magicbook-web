package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
)

// GenAIRequest GenAI 代理请求
type GenAIRequest struct {
	Model    string                 `json:"model" binding:"required"`
	Contents interface{}            `json:"contents" binding:"required"`
	Config   map[string]interface{} `json:"config"`
}

// GenAIProxy GenAI 代理（鉴权、限流、审计）
func GenAIProxy(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		// 获取用户 ID（JWT 中）
		userID, exists := c.Get("user_id")
		if !exists {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
			return
		}

		// 限流检查（每用户每分钟 10 次）
		userIDStr := userID.(float64)
		rateLimitKey := "rate_limit:genai:" + string(rune(userIDStr))
		ctx := context.Background()
		count, err := db.RDB.Incr(ctx, rateLimitKey).Result()
		if err == nil {
			if count == 1 {
				db.RDB.Expire(ctx, rateLimitKey, time.Minute)
			}
			if count > 10 {
				c.JSON(http.StatusTooManyRequests, gin.H{"error": "请求过于频繁，请稍后再试"})
				return
			}
		}

		var req GenAIRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		// 构建代理请求（调用 Google GenAI API）
		genaiURL := "https://generativelanguage.googleapis.com/v1beta/models/" + req.Model + ":generateContent"
		apiKey := cfg.GenAIKey
		if apiKey == "" {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "GenAI API Key 未配置"})
			return
		}

		payload := map[string]interface{}{
			"contents": req.Contents,
		}
		if req.Config != nil {
			for k, v := range req.Config {
				payload[k] = v
			}
		}

		payloadBytes, _ := json.Marshal(payload)
		proxyReq, _ := http.NewRequest("POST", genaiURL+"?key="+apiKey, bytes.NewReader(payloadBytes))
		proxyReq.Header.Set("Content-Type", "application/json")

		client := &http.Client{Timeout: 60 * time.Second}
		resp, err := client.Do(proxyReq)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "调用 GenAI 失败"})
			return
		}
		defer resp.Body.Close()

		// 审计日志（可扩展：记录到数据库或日志系统）
		go func() {
			// TODO: 将请求记录到 audit_logs 表
			_ = userIDStr
		}()

		// 转发响应
		body, _ := io.ReadAll(resp.Body)
		c.Data(resp.StatusCode, "application/json", body)
	}
}
