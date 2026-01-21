package handlers

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/ai"
)

// TTSStreamHandler 流式 TTS Handler
type TTSStreamHandler struct {
	aiService *ai.Service
}

// NewTTSStreamHandler 创建新的流式 TTS Handler
func NewTTSStreamHandler(aiService *ai.Service) *TTSStreamHandler {
	return &TTSStreamHandler{
		aiService: aiService,
	}
}

// StreamTTSRequest 流式 TTS 请求参数
type StreamTTSRequest struct {
	Text  string `form:"text" binding:"required"`
	Model string `form:"model" binding:"required"`
	Voice string `form:"voice"`
}

// SSEAudioChunk SSE 音频数据块
type SSEAudioChunk struct {
	Chunk string `json:"chunk"` // base64 编码的音频数据
	Index int    `json:"index"` // 块索引
}

// SSEDoneEvent SSE 完成事件
type SSEDoneEvent struct {
	TotalChunks int `json:"total_chunks"`
	DurationMs  int `json:"duration_ms"`
}

// SSEErrorEvent SSE 错误事件
type SSEErrorEvent struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

// Stream 流式 TTS 接口
// GET /api/admin/tts/stream?text=...&model=...&voice=...
// GET /api/c/tts/stream?text=...&model=...&voice=...
func (h *TTSStreamHandler) Stream(c *gin.Context) {
	var req StreamTTSRequest
	if err := c.ShouldBindQuery(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误: " + err.Error()})
		return
	}

	// 验证文本长度（最长 5000 字符）
	if len(req.Text) > 5000 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "文本过长，最多支持 5000 字符"})
		return
	}

	// 获取 Qwen API Key
	providers, err := h.aiService.GetAllProviders(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "获取 AI 配置失败"})
		return
	}

	var apiKey string
	for _, p := range providers {
		if p.Name == "qwen" && p.APIKey != "" {
			apiKey = p.APIKey
			break
		}
	}

	if apiKey == "" {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Qwen API Key 未配置"})
		return
	}

	// 设置 SSE 响应头
	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no") // 禁用代理缓冲
	c.Header("Access-Control-Allow-Origin", "*")

	// 创建流式客户端
	client := ai.NewQwenStreamingClient(apiKey, false) // 使用国内节点

	// 创建上下文（110 秒超时，略小于 Ingress 的 120 秒）
	ctx, cancel := context.WithTimeout(c.Request.Context(), 110*time.Second)
	defer cancel()

	// 音频块计数
	var chunkCount int
	var mu sync.Mutex
	startTime := time.Now()

	// 设置回调
	done := make(chan struct{})
	errChan := make(chan error, 1)

	client.OnAudio = func(data []byte, index int) {
		mu.Lock()
		chunkCount++
		mu.Unlock()

		// 发送 SSE audio 事件
		chunk := SSEAudioChunk{
			Chunk: base64.StdEncoding.EncodeToString(data),
			Index: index,
		}
		h.sendSSEEvent(c.Writer, "audio", chunk)
	}

	client.OnError = func(err error) {
		errChan <- err
	}

	client.OnComplete = func() {
		close(done)
	}

	// 建立 WebSocket 连接（model 在 URL 参数中指定）
	if err := client.Connect(ctx, req.Model); err != nil {
		h.sendSSEEvent(c.Writer, "error", SSEErrorEvent{
			Code:    "CONNECT_FAILED",
			Message: "连接 Qwen API 失败: " + err.Error(),
		})
		c.Writer.Flush()
		return
	}
	defer client.Close()

	// 开始 TTS（voice 可以是系统音色或复刻音色 ID）
	if err := client.StartTTS(ctx, req.Text, req.Voice); err != nil {
		h.sendSSEEvent(c.Writer, "error", SSEErrorEvent{
			Code:    "START_FAILED",
			Message: "启动 TTS 失败: " + err.Error(),
		})
		c.Writer.Flush()
		return
	}

	// 等待完成或错误
	select {
	case <-done:
		// 发送完成事件
		duration := int(time.Since(startTime).Milliseconds())
		h.sendSSEEvent(c.Writer, "done", SSEDoneEvent{
			TotalChunks: chunkCount,
			DurationMs:  duration,
		})
		log.Printf("流式 TTS 完成: %d chunks, %d ms", chunkCount, duration)

	case err := <-errChan:
		h.sendSSEEvent(c.Writer, "error", SSEErrorEvent{
			Code:    "TTS_ERROR",
			Message: err.Error(),
		})
		log.Printf("流式 TTS 错误: %v", err)

	case <-ctx.Done():
		h.sendSSEEvent(c.Writer, "error", SSEErrorEvent{
			Code:    "TIMEOUT",
			Message: "请求超时",
		})
		log.Printf("流式 TTS 超时")

	case <-c.Request.Context().Done():
		// 客户端断开连接
		log.Printf("客户端断开连接")
	}

	c.Writer.Flush()
}

// sendSSEEvent 发送 SSE 事件
func (h *TTSStreamHandler) sendSSEEvent(w io.Writer, event string, data interface{}) {
	// 检查 Writer 是否支持 Flush
	flusher, ok := w.(http.Flusher)
	if !ok {
		log.Printf("警告: ResponseWriter 不支持 Flush")
		return
	}

	// 格式化 SSE 事件
	fmt.Fprintf(w, "event: %s\n", event)
	fmt.Fprintf(w, "data: %s\n\n", mustMarshalJSON(data))
	flusher.Flush()
}

// mustMarshalJSON 序列化 JSON（忽略错误）
func mustMarshalJSON(v interface{}) string {
	data, _ := json.Marshal(v)
	return string(data)
}
