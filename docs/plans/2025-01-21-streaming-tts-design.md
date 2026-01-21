# 流式 TTS 语音合成设计文档

> 日期：2025-01-21
> 状态：待实现

## 背景

当前系统使用 HTTP API 进行 TTS 语音合成，存在以下问题：
1. 复刻音色模型 `qwen3-tts-vc-realtime` 只支持 WebSocket 流式 API，无法使用
2. 普通 TTS 需要等待完整音频生成后才能播放，首字节延迟较高

## 目标

实现全面的流式 TTS 支持：
- 支持复刻音色 TTS（使用 `qwen3-tts-vc-realtime` 模型）
- 支持普通 TTS 流式输出，减少首字节延迟
- 覆盖场景：管理后台模型测试 + 用户端绘本阅读

## 整体架构

```
┌─────────────┐     SSE      ┌─────────────┐   WebSocket   ┌─────────────┐
│   前端      │ ◄─────────── │   Go API    │ ◄──────────── │  Qwen API   │
│ (H5/Admin)  │   音频chunks  │   (代理层)   │   音频流      │             │
└─────────────┘              └─────────────┘               └─────────────┘
```

**方案选择**：SSE 代理模式
- 前端通过 SSE 连接到 Go API
- Go API 与 Qwen 建立 WebSocket 连接
- Go API 实时将音频数据通过 SSE 推送给前端
- 前端使用 Web Audio API 实时播放

**选择理由**：
- SSE 是成熟标准，前端改动可控
- 后端复用 Gin 框架，无需额外 WebSocket 服务
- 在延迟和复杂度之间取得平衡

## 详细设计

### 1. 后端 WebSocket 客户端

**文件**: `internal/ai/qwen_streaming.go`

```go
type QwenStreamingClient struct {
    apiKey     string
    baseURL    string  // wss://dashscope.aliyuncs.com/api-ws/v1/inference
    conn       *websocket.Conn
    onAudio    func(data []byte)  // 音频数据回调
    onError    func(err error)    // 错误回调
    onComplete func()             // 完成回调
}
```

**主要方法**：
- `NewQwenStreamingClient()` - 创建客户端
- `Connect(ctx)` - 建立 WebSocket 连接
- `StartTTS(text, voice, model)` - 开始流式 TTS
- `Close()` - 关闭连接

**Qwen WebSocket 协议**：
1. 连接时发送 `run-task` 消息，包含 model、text、voice 等参数
2. 服务端分多次返回 `result-generated` 事件，每次携带音频 chunk
3. 最后返回 `task-finished` 表示完成

**错误处理**：
- 连接失败：返回错误，前端降级到非流式
- 中途断开：触发 onError，前端可选择重连或降级
- 超时：设置 100 秒读超时

**依赖**：`gorilla/websocket`

### 2. SSE 流式接口

**文件**: `internal/handlers/tts_streaming.go`

**API 端点**：
```
GET /api/admin/tts/stream?text=...&model=...&voice=...
GET /api/c/tts/stream?text=...&model=...&voice=...
```

**请求参数**：
| 参数 | 必填 | 说明 |
|------|------|------|
| text | 是 | 要合成的文本 |
| model | 是 | TTS 模型 ID |
| voice | 否 | 音色 ID（复刻音色或预设音色） |

**SSE 事件格式**：
```
event: audio
data: {"chunk": "<base64_audio>", "index": 0}

event: audio
data: {"chunk": "<base64_audio>", "index": 1}

event: done
data: {"total_chunks": 15, "duration_ms": 3200}

event: error
data: {"code": "TIMEOUT", "message": "连接超时"}
```

**响应头**：
```go
c.Header("Content-Type", "text/event-stream")
c.Header("Cache-Control", "no-cache")
c.Header("Connection", "keep-alive")
c.Header("X-Accel-Buffering", "no")  // 禁用代理缓冲
```

### 3. 前端流式播放组件

**文件**: `core/src/components/StreamingAudioPlayer/`

```typescript
interface StreamingAudioPlayerProps {
  text: string;
  model: string;
  voice?: string;
  onStart?: () => void;
  onComplete?: (duration: number) => void;
  onError?: (error: string) => void;
}
```

**技术实现**：
- 使用 `EventSource` API 接收 SSE 事件
- 使用 `Web Audio API` (AudioContext) 实时解码和播放
- 维护音频队列，按序播放接收到的 chunks

**播放流程**：
1. 创建 EventSource 连接
2. 收到 audio 事件 → base64 解码 → 加入播放队列
3. AudioContext 依次播放队列中的音频块
4. 收到 done 事件 → 播放完队列后触发 onComplete
5. 收到 error 事件 → 停止播放，触发 onError

**降级策略**：
- 浏览器不支持 → 降级到非流式 HTTP 请求
- SSE 连接失败 → 自动降级到非流式模式

**UI 状态**：
- `idle` - 初始状态，显示播放按钮
- `connecting` - 正在建立连接
- `playing` - 播放中，显示波形动画和停止按钮
- `error` - 错误状态，显示重试按钮

### 4. K8s Ingress 配置

**Traefik (Test 环境)**：
无需特殊配置，默认支持 SSE 长连接。

**阿里云 ALB (UAT/Prod 环境)**：
```yaml
api:
  ingress:
    annotations:
      alb.ingress.kubernetes.io/idle-timeout: "120"
      alb.ingress.kubernetes.io/backend-protocol: "HTTP"
```

**超时设置**：
- Ingress 层：120 秒
- Go Handler 层：110 秒（略小于 Ingress）
- Qwen WebSocket：100 秒读超时

### 5. 数据流

```
前端发起 GET /api/admin/tts/stream?text=你好&model=qwen3-tts-vc-realtime&voice=xxx
    ↓
Go Handler 验证参数和权限
    ↓
创建 QwenStreamingClient，连接 wss://dashscope.aliyuncs.com
    ↓
发送 run-task 请求开始 TTS
    ↓
循环接收 Qwen WebSocket 消息
    ├── result-generated → 提取音频 → SSE 推送 event:audio
    ├── task-finished → SSE 推送 event:done → 关闭连接
    └── error → SSE 推送 event:error → 关闭连接
    ↓
前端 EventSource 接收并播放
```

### 6. 错误处理

| 错误场景 | 处理方式 | 前端行为 |
|---------|---------|---------|
| 参数校验失败 | 返回 400 | 显示错误提示 |
| 认证失败 | 返回 401 | 跳转登录 |
| Qwen 连接失败 | SSE error 事件 | 降级到非流式 |
| Qwen 中途断开 | SSE error 事件 | 提示重试 |
| 超时 (>100s) | SSE error 事件 | 提示文本过长 |
| 前端主动取消 | 关闭 EventSource | 后端释放资源 |

**资源清理**：
- 前端关闭 → Go 检测 `c.Request.Context().Done()`
- Go 关闭 Qwen WebSocket 连接
- 使用 `defer` 确保连接释放

## 文件清单

**新增文件**：
| 文件 | 说明 |
|------|------|
| `internal/ai/qwen_streaming.go` | Qwen WebSocket 客户端 |
| `internal/handlers/tts_streaming.go` | SSE 流式接口 Handler |
| `core/src/components/StreamingAudioPlayer/index.tsx` | 流式播放组件 |
| `core/src/components/StreamingAudioPlayer/useStreamingAudio.ts` | 核心 hook |
| `core/src/components/StreamingAudioPlayer/types.ts` | 类型定义 |

**修改文件**：
| 文件 | 改动 |
|------|------|
| `internal/routes/routes.go` | 添加 `/tts/stream` 路由 |
| `helm/magic-book/values-uat.yaml` | ALB 超时配置 |
| `helm/magic-book/values-prd.yaml` | ALB 超时配置 |
| `admin/src/pages/ModelTestPage/index.tsx` | 集成流式播放 |
| `h5/src/pages/ReaderPage/` | 集成流式播放 |

## 实现计划

| 阶段 | 内容 | 验证方式 |
|------|------|---------|
| Phase 1 | 后端 WebSocket 客户端 + SSE 接口 | curl 测试 SSE |
| Phase 2 | 前端 StreamingAudioPlayer 组件 | 单元测试 |
| Phase 3 | 集成到模型测试页面 | 本地完整链路测试 |
| Phase 4 | K8s 配置 + 部署测试环境 | Test 环境验证长连接 |
| Phase 5 | 集成到绘本阅读页面 | H5 端测试 |

## 风险与缓解

| 风险 | 缓解措施 |
|------|---------|
| WebSocket 连接不稳定 | 实现自动降级到非流式 |
| 音频播放不连续 | 前端缓冲队列 + 预加载 |
| K8s 长连接问题 | 先在 Test 环境验证 |
| 浏览器兼容性 | 检测支持后再使用流式 |
