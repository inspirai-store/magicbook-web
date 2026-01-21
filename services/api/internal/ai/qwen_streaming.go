package ai

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// QwenStreamingClient Qwen 流式 TTS WebSocket 客户端
type QwenStreamingClient struct {
	apiKey  string
	baseURL string
	conn    *websocket.Conn
	mu      sync.Mutex
	closed  bool

	// 回调函数
	OnAudio    func(data []byte, index int) // 音频数据回调
	OnError    func(err error)              // 错误回调
	OnComplete func()                       // 完成回调
}

// WebSocket URL 常量
const (
	QwenWSURLChina = "wss://dashscope.aliyuncs.com/api-ws/v1/realtime"
	QwenWSURLIntl  = "wss://dashscope-intl.aliyuncs.com/api-ws/v1/realtime"
)

// WebSocket 消息类型常量
const (
	// 客户端发送的事件类型
	EventSessionUpdate       = "session.update"
	EventInputTextAppend     = "input_text_buffer.append"
	EventInputTextCommit     = "input_text_buffer.commit"
	EventSessionFinish       = "session.finish"

	// 服务端返回的事件类型
	EventSessionCreated   = "session.created"
	EventSessionUpdated   = "session.updated"
	EventResponseCreated  = "response.created"
	EventResponseAudio    = "response.audio.delta"
	EventResponseDone     = "response.done"
	EventSessionFinished  = "session.finished"
	EventError            = "error"
)

// ================== 请求消息结构 ==================

// SessionUpdateMessage session.update 消息
type SessionUpdateMessage struct {
	Type    string            `json:"type"`
	EventID string            `json:"event_id,omitempty"`
	Session SessionUpdateData `json:"session"`
}

// SessionUpdateData session.update 事件的 session 字段
type SessionUpdateData struct {
	Mode           string `json:"mode,omitempty"`            // server_commit 或 commit
	Voice          string `json:"voice,omitempty"`           // 音色名称或 voice_id
	ResponseFormat string `json:"response_format,omitempty"` // pcm, mp3, opus, wav
	SampleRate     int    `json:"sample_rate,omitempty"`     // 24000, 16000, 8000
	LanguageType   string `json:"language_type,omitempty"`   // Auto, zh, en 等
}

// InputTextAppendMessage input_text_buffer.append 消息
type InputTextAppendMessage struct {
	Type    string `json:"type"`
	EventID string `json:"event_id,omitempty"`
	Text    string `json:"text"`
}

// SimpleEventMessage 简单事件消息（如 commit, finish）
type SimpleEventMessage struct {
	Type    string `json:"type"`
	EventID string `json:"event_id,omitempty"`
}

// ================== 响应消息结构 ==================

// WSResponse WebSocket 响应消息
type WSResponse struct {
	Type    string          `json:"type"`
	EventID string          `json:"event_id,omitempty"`
	Delta   string          `json:"delta,omitempty"` // response.audio.delta 中的音频数据（base64）
	Error   *WSErrorInfo    `json:"error,omitempty"` // 错误信息
}

// WSErrorInfo 错误信息
type WSErrorInfo struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

// ================== 客户端方法 ==================

// NewQwenStreamingClient 创建新的流式客户端
func NewQwenStreamingClient(apiKey string, useIntl bool) *QwenStreamingClient {
	baseURL := QwenWSURLChina
	if useIntl {
		baseURL = QwenWSURLIntl
	}

	return &QwenStreamingClient{
		apiKey:  apiKey,
		baseURL: baseURL,
	}
}

// Connect 建立 WebSocket 连接
// model 参数指定要使用的 TTS 模型，如 qwen3-tts-flash-realtime, qwen3-tts-vc-realtime-2026-01-15
func (c *QwenStreamingClient) Connect(ctx context.Context, model string) error {
	c.mu.Lock()
	defer c.mu.Unlock()

	if c.conn != nil {
		return fmt.Errorf("连接已存在")
	}

	// 构建带 model 参数的 URL（使用 URL 编码）
	wsURL := c.baseURL + "?model=" + url.QueryEscape(model)
	log.Printf("流式 TTS: 连接 WebSocket URL: %s", wsURL)

	// 设置请求头
	header := http.Header{}
	header.Set("Authorization", "Bearer "+c.apiKey)

	// 建立 WebSocket 连接
	dialer := websocket.Dialer{
		HandshakeTimeout: 10 * time.Second,
	}

	conn, resp, err := dialer.DialContext(ctx, wsURL, header)
	if err != nil {
		if resp != nil {
			log.Printf("流式 TTS: WebSocket 连接失败，状态码: %d", resp.StatusCode)
		}
		return fmt.Errorf("WebSocket 连接失败: %w", err)
	}

	// 设置读超时
	conn.SetReadDeadline(time.Now().Add(100 * time.Second))

	c.conn = conn
	c.closed = false
	log.Printf("流式 TTS: WebSocket 连接成功")

	return nil
}

// StartTTS 开始流式 TTS
// voice 可以是系统音色名（如 Cherry）或复刻音色的 voice_id
func (c *QwenStreamingClient) StartTTS(ctx context.Context, text, voice string) error {
	if c.conn == nil {
		return fmt.Errorf("未连接")
	}

	// 1. 发送 session.update 配置会话
	sessionUpdate := SessionUpdateMessage{
		Type: EventSessionUpdate,
		Session: SessionUpdateData{
			Mode:           "server_commit",
			Voice:          voice,
			ResponseFormat: "mp3",
			SampleRate:     24000,
			LanguageType:   "Auto",
		},
	}
	if err := c.sendJSON(sessionUpdate); err != nil {
		return fmt.Errorf("发送 session.update 失败: %w", err)
	}

	// 2. 发送 input_text_buffer.append 添加文本
	textAppend := InputTextAppendMessage{
		Type: EventInputTextAppend,
		Text: text,
	}
	if err := c.sendJSON(textAppend); err != nil {
		return fmt.Errorf("发送 input_text_buffer.append 失败: %w", err)
	}

	// 3. 发送 session.finish 结束会话（server_commit 模式下会自动触发合成）
	sessionFinish := SimpleEventMessage{
		Type: EventSessionFinish,
	}
	if err := c.sendJSON(sessionFinish); err != nil {
		return fmt.Errorf("发送 session.finish 失败: %w", err)
	}

	// 4. 启动接收循环
	go c.receiveLoop(ctx)

	return nil
}

// sendJSON 发送 JSON 消息
func (c *QwenStreamingClient) sendJSON(msg interface{}) error {
	c.mu.Lock()
	defer c.mu.Unlock()

	if c.conn == nil || c.closed {
		return fmt.Errorf("连接已关闭")
	}

	data, err := json.Marshal(msg)
	if err != nil {
		return fmt.Errorf("序列化消息失败: %w", err)
	}

	return c.conn.WriteMessage(websocket.TextMessage, data)
}

// receiveLoop 接收消息循环
func (c *QwenStreamingClient) receiveLoop(ctx context.Context) {
	defer c.Close()

	for {
		select {
		case <-ctx.Done():
			if c.OnError != nil {
				c.OnError(ctx.Err())
			}
			return
		default:
		}

		// 更新读超时
		c.conn.SetReadDeadline(time.Now().Add(100 * time.Second))

		_, message, err := c.conn.ReadMessage()
		if err != nil {
			if !c.closed && c.OnError != nil {
				c.OnError(fmt.Errorf("读取消息失败: %w", err))
			}
			return
		}

		// 解析响应
		var resp WSResponse
		if err := json.Unmarshal(message, &resp); err != nil {
			if c.OnError != nil {
				c.OnError(fmt.Errorf("解析响应失败: %w", err))
			}
			continue
		}

		// 处理不同类型的响应
		switch resp.Type {
		case EventResponseAudio:
			c.handleAudioDelta(&resp)

		case EventResponseDone, EventSessionFinished:
			if c.OnComplete != nil {
				c.OnComplete()
			}
			return

		case EventError:
			c.handleError(&resp)
			return

		case EventSessionCreated, EventSessionUpdated, EventResponseCreated:
			// 忽略这些状态消息
			log.Printf("流式 TTS: 收到状态消息: %s", resp.Type)
			continue

		default:
			// 未知消息类型，记录日志但继续处理
			log.Printf("流式 TTS: 未知消息类型: %s", resp.Type)
			continue
		}
	}
}

// audioIndex 用于跟踪音频块索引
var audioIndex int

// handleAudioDelta 处理音频数据
func (c *QwenStreamingClient) handleAudioDelta(resp *WSResponse) {
	if resp.Delta == "" {
		return
	}

	if c.OnAudio != nil {
		// 解码 base64 音频数据
		audioBytes, err := decodeBase64Audio(resp.Delta)
		if err != nil {
			if c.OnError != nil {
				c.OnError(fmt.Errorf("解码音频失败: %w", err))
			}
			return
		}
		audioIndex++
		c.OnAudio(audioBytes, audioIndex)
	}
}

// handleError 处理错误
func (c *QwenStreamingClient) handleError(resp *WSResponse) {
	if resp.Error != nil && c.OnError != nil {
		c.OnError(fmt.Errorf("Qwen API 错误 [%s]: %s", resp.Error.Code, resp.Error.Message))
	} else if c.OnError != nil {
		c.OnError(fmt.Errorf("Qwen API 错误: 未知错误"))
	}
}

// Close 关闭连接
func (c *QwenStreamingClient) Close() error {
	c.mu.Lock()
	defer c.mu.Unlock()

	if c.closed || c.conn == nil {
		return nil
	}

	c.closed = true

	// 发送关闭消息
	c.conn.WriteMessage(websocket.CloseMessage,
		websocket.FormatCloseMessage(websocket.CloseNormalClosure, ""))

	return c.conn.Close()
}

// decodeBase64Audio 解码 base64 音频数据
func decodeBase64Audio(data string) ([]byte, error) {
	return base64.StdEncoding.DecodeString(data)
}
