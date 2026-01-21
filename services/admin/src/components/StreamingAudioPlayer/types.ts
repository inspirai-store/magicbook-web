/**
 * 流式音频播放器类型定义
 */

/** SSE 音频块事件 */
export interface SSEAudioChunk {
  chunk: string;  // base64 编码的音频数据
  index: number;  // 块索引
}

/** SSE 完成事件 */
export interface SSEDoneEvent {
  total_chunks: number;
  duration_ms: number;
}

/** SSE 错误事件 */
export interface SSEErrorEvent {
  code: string;
  message: string;
}

/** 流式播放状态 */
export type StreamingStatus =
  | 'idle'       // 空闲
  | 'connecting' // 正在连接
  | 'streaming'  // 接收数据中
  | 'buffering'  // 缓冲中
  | 'playing'    // 播放中
  | 'paused'     // 已暂停
  | 'completed'  // 播放完成
  | 'error';     // 错误

/** 流式音频 Hook 配置 */
export interface StreamingAudioConfig {
  /** SSE 端点 URL */
  endpoint: string;
  /** 要合成的文本 */
  text: string;
  /** TTS 模型（如 qwen3-tts-flash-realtime） */
  model: string;
  /** 音色（系统音色名或复刻 voice_id） */
  voice?: string;
  /** 认证令牌 */
  token?: string;
  /** 自动播放 */
  autoPlay?: boolean;
}

/** 流式音频 Hook 返回值 */
export interface StreamingAudioState {
  /** 当前状态 */
  status: StreamingStatus;
  /** 错误信息 */
  error: string | null;
  /** 已接收的音频块数 */
  chunksReceived: number;
  /** 总耗时（毫秒） */
  durationMs: number;
  /** 首字节延迟（毫秒） */
  firstByteLatency: number | null;
  /** 当前播放进度 (0-1) */
  progress: number;
  /** 开始播放 */
  start: () => void;
  /** 暂停播放 */
  pause: () => void;
  /** 恢复播放 */
  resume: () => void;
  /** 停止并重置 */
  stop: () => void;
}

/** 流式音频播放器 Props */
export interface StreamingAudioPlayerProps {
  /** SSE 端点 URL */
  endpoint?: string;
  /** 要合成的文本 */
  text: string;
  /** TTS 模型 */
  model: string;
  /** 音色 */
  voice?: string;
  /** 认证令牌 */
  token?: string;
  /** 自动开始 */
  autoStart?: boolean;
  /** 显示调试信息 */
  showDebug?: boolean;
  /** 完成回调 */
  onComplete?: (durationMs: number) => void;
  /** 错误回调 */
  onError?: (error: string) => void;
  /** 自定义样式 */
  style?: React.CSSProperties;
}
