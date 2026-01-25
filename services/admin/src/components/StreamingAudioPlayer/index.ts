/**
 * 流式音频播放器组件
 *
 * 使用示例:
 * ```tsx
 * import { StreamingAudioPlayer } from '@/components/StreamingAudioPlayer';
 *
 * <StreamingAudioPlayer
 *   text="你好世界"
 *   model="qwen3-tts-flash-realtime"
 *   voice="Cherry"
 *   token={authToken}
 *   onComplete={(durationMs) => console.log(`播放完成: ${durationMs}ms`)}
 *   onError={(error) => console.error(error)}
 * />
 * ```
 */

export { StreamingAudioPlayer } from './StreamingAudioPlayer';
export { useStreamingAudio } from './useStreamingAudio';
export type {
  StreamingAudioPlayerProps,
  StreamingAudioConfig,
  StreamingAudioState,
  StreamingStatus,
  SSEAudioChunk,
  SSEDoneEvent,
  SSEErrorEvent,
} from './types';
