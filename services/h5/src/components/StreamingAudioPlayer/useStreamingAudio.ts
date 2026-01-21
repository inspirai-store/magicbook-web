/**
 * 流式音频播放 Hook
 * 使用 SSE 接收音频数据，使用 Web Audio API 播放
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import {
  StreamingAudioConfig,
  StreamingAudioState,
  StreamingStatus,
  SSEAudioChunk,
  SSEDoneEvent,
  SSEErrorEvent,
} from './types';

// 默认 SSE 端点（C 端使用 /api/c/tts/stream）
const DEFAULT_ENDPOINT = '/api/c/tts/stream';

/**
 * 流式音频播放 Hook
 */
export function useStreamingAudio(config: StreamingAudioConfig): StreamingAudioState {
  const {
    endpoint = DEFAULT_ENDPOINT,
    text,
    model,
    voice = '',
    token,
    autoPlay = false,
  } = config;

  // 状态
  const [status, setStatus] = useState<StreamingStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [chunksReceived, setChunksReceived] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [firstByteLatency, setFirstByteLatency] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);

  // Refs
  const eventSourceRef = useRef<EventSource | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioBufferQueueRef = useRef<AudioBuffer[]>([]);
  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const startTimeRef = useRef<number>(0);
  const nextStartTimeRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const totalDurationRef = useRef<number>(0);

  /**
   * 初始化 AudioContext
   */
  const initAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }
    return audioContextRef.current;
  }, []);

  /**
   * Base64 解码为 ArrayBuffer
   */
  const base64ToArrayBuffer = useCallback((base64: string): ArrayBuffer => {
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  }, []);

  /**
   * 播放下一个音频缓冲区
   */
  const playNextBuffer = useCallback(() => {
    const audioContext = audioContextRef.current;
    if (!audioContext || audioBufferQueueRef.current.length === 0 || !isPlayingRef.current) {
      return;
    }

    const buffer = audioBufferQueueRef.current.shift();
    if (!buffer) return;

    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContext.destination);

    // 确定播放时间
    const now = audioContext.currentTime;
    const startTime = Math.max(now, nextStartTimeRef.current);

    source.start(startTime);
    currentSourceRef.current = source;
    nextStartTimeRef.current = startTime + buffer.duration;
    totalDurationRef.current += buffer.duration;

    // 更新进度
    const elapsed = (now - startTimeRef.current) * 1000;
    if (durationMs > 0) {
      setProgress(Math.min(elapsed / durationMs, 1));
    }

    // 播放完成后播放下一个
    source.onended = () => {
      if (audioBufferQueueRef.current.length > 0 && isPlayingRef.current) {
        playNextBuffer();
      } else if (audioBufferQueueRef.current.length === 0) {
        // 检查是否所有数据都播放完成
        if (status === 'completed') {
          setProgress(1);
        }
      }
    };
  }, [status, durationMs]);

  /**
   * 处理收到的音频块
   */
  const handleAudioChunk = useCallback(async (chunk: SSEAudioChunk) => {
    const audioContext = initAudioContext();

    // 记录首字节延迟
    if (chunksReceived === 0 && startTimeRef.current > 0) {
      const latency = Date.now() - startTimeRef.current;
      setFirstByteLatency(latency);
    }

    setChunksReceived(prev => prev + 1);
    setStatus('streaming');

    try {
      // 解码音频数据
      const arrayBuffer = base64ToArrayBuffer(chunk.chunk);
      const audioBuffer = await audioContext.decodeAudioData(arrayBuffer.slice(0));

      // 添加到队列
      audioBufferQueueRef.current.push(audioBuffer);

      // 如果是第一个块且正在播放，开始播放
      if (isPlayingRef.current && audioBufferQueueRef.current.length === 1) {
        setStatus('playing');
        playNextBuffer();
      }
    } catch (err) {
      console.error('解码音频失败:', err);
      // 继续处理后续数据，不中断流
    }
  }, [chunksReceived, initAudioContext, base64ToArrayBuffer, playNextBuffer]);

  /**
   * 处理完成事件
   */
  const handleDone = useCallback((event: SSEDoneEvent) => {
    setDurationMs(event.duration_ms);
    setStatus('completed');

    // 关闭 EventSource
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  }, []);

  /**
   * 处理错误事件
   */
  const handleError = useCallback((event: SSEErrorEvent) => {
    setError(`[${event.code}] ${event.message}`);
    setStatus('error');

    // 关闭 EventSource
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  }, []);

  /**
   * 开始流式播放
   */
  const start = useCallback(() => {
    // 重置状态
    setStatus('connecting');
    setError(null);
    setChunksReceived(0);
    setDurationMs(0);
    setFirstByteLatency(null);
    setProgress(0);
    audioBufferQueueRef.current = [];
    totalDurationRef.current = 0;
    isPlayingRef.current = true;
    startTimeRef.current = Date.now();

    // 初始化 AudioContext
    const audioContext = initAudioContext();
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }
    nextStartTimeRef.current = audioContext.currentTime;

    // 构建 SSE URL
    const params = new URLSearchParams({
      text,
      model,
    });
    if (voice) {
      params.set('voice', voice);
    }

    const url = `${endpoint}?${params.toString()}`;

    // 使用 fetch + ReadableStream 处理 SSE（因为 EventSource 不支持自定义 headers）
    if (token) {
      // 使用 fetch 处理带认证的 SSE
      fetchSSE(url, token);
    } else {
      // 使用原生 EventSource
      const eventSource = new EventSource(url);
      eventSourceRef.current = eventSource;

      eventSource.addEventListener('audio', (e) => {
        const data = JSON.parse(e.data) as SSEAudioChunk;
        handleAudioChunk(data);
      });

      eventSource.addEventListener('done', (e) => {
        const data = JSON.parse(e.data) as SSEDoneEvent;
        handleDone(data);
      });

      eventSource.addEventListener('error', (e) => {
        if (e instanceof MessageEvent) {
          const data = JSON.parse(e.data) as SSEErrorEvent;
          handleError(data);
        } else {
          setError('连接失败');
          setStatus('error');
        }
      });

      eventSource.onerror = () => {
        if (status !== 'completed' && status !== 'error') {
          setError('连接中断');
          setStatus('error');
        }
      };
    }
  }, [endpoint, text, model, voice, token, initAudioContext, handleAudioChunk, handleDone, handleError, status]);

  /**
   * 使用 fetch 处理带认证的 SSE
   */
  const fetchSSE = useCallback(async (url: string, authToken: string) => {
    try {
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${authToken}`,
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('无法获取响应流');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // 解析 SSE 事件
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        let currentEvent = '';
        let currentData = '';

        for (const line of lines) {
          if (line.startsWith('event: ')) {
            currentEvent = line.slice(7);
          } else if (line.startsWith('data: ')) {
            currentData = line.slice(6);
          } else if (line === '' && currentEvent && currentData) {
            // 完整事件
            try {
              const data = JSON.parse(currentData);
              switch (currentEvent) {
                case 'audio':
                  await handleAudioChunk(data as SSEAudioChunk);
                  break;
                case 'done':
                  handleDone(data as SSEDoneEvent);
                  break;
                case 'error':
                  handleError(data as SSEErrorEvent);
                  break;
              }
            } catch (parseErr) {
              console.error('解析 SSE 数据失败:', parseErr);
            }
            currentEvent = '';
            currentData = '';
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '连接失败');
      setStatus('error');
    }
  }, [handleAudioChunk, handleDone, handleError]);

  /**
   * 暂停播放
   */
  const pause = useCallback(() => {
    isPlayingRef.current = false;
    if (currentSourceRef.current) {
      currentSourceRef.current.stop();
      currentSourceRef.current = null;
    }
    setStatus('paused');
  }, []);

  /**
   * 恢复播放
   */
  const resume = useCallback(() => {
    isPlayingRef.current = true;
    const audioContext = audioContextRef.current;
    if (audioContext) {
      nextStartTimeRef.current = audioContext.currentTime;
      if (audioBufferQueueRef.current.length > 0) {
        setStatus('playing');
        playNextBuffer();
      } else {
        setStatus('buffering');
      }
    }
  }, [playNextBuffer]);

  /**
   * 停止并重置
   */
  const stop = useCallback(() => {
    isPlayingRef.current = false;

    // 关闭 EventSource
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    // 停止当前播放
    if (currentSourceRef.current) {
      currentSourceRef.current.stop();
      currentSourceRef.current = null;
    }

    // 清空队列
    audioBufferQueueRef.current = [];

    // 重置状态
    setStatus('idle');
    setError(null);
    setChunksReceived(0);
    setDurationMs(0);
    setFirstByteLatency(null);
    setProgress(0);
  }, []);

  /**
   * 自动播放
   */
  useEffect(() => {
    if (autoPlay && text && model) {
      start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay]);

  /**
   * 清理
   */
  useEffect(() => {
    return () => {
      stop();
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
    };
  }, [stop]);

  return {
    status,
    error,
    chunksReceived,
    durationMs,
    firstByteLatency,
    progress,
    start,
    pause,
    resume,
    stop,
  };
}

export default useStreamingAudio;
