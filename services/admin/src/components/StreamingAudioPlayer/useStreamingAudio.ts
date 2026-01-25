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
import { getApiBaseUrl } from '../../config';

/**
 * 获取默认 SSE 端点（动态获取 API 基础 URL）
 */
function getDefaultEndpoint(): string {
  return `${getApiBaseUrl()}/api/admin/tts/stream`;
}

/**
 * 流式音频播放 Hook
 */
export function useStreamingAudio(config: StreamingAudioConfig): StreamingAudioState {
  const {
    endpoint = getDefaultEndpoint(),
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
  const statusRef = useRef<StreamingStatus>('idle');
  const durationMsRef = useRef<number>(0);
  const chunksReceivedRef = useRef<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);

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

    // 更新进度（使用 ref 避免依赖循环）
    const elapsed = (now - startTimeRef.current) * 1000;
    if (durationMsRef.current > 0) {
      setProgress(Math.min(elapsed / durationMsRef.current, 1));
    }

    // 播放完成后播放下一个
    source.onended = () => {
      if (audioBufferQueueRef.current.length > 0 && isPlayingRef.current) {
        playNextBuffer();
      } else if (audioBufferQueueRef.current.length === 0) {
        // 检查是否所有数据都播放完成（使用 ref）
        if (statusRef.current === 'completed') {
          setProgress(1);
        }
      }
    };
  }, []);

  /**
   * 处理收到的音频块
   */
  const handleAudioChunk = useCallback(async (chunk: SSEAudioChunk) => {
    const audioContext = initAudioContext();

    // 记录首字节延迟（使用 ref）
    if (chunksReceivedRef.current === 0 && startTimeRef.current > 0) {
      const latency = Date.now() - startTimeRef.current;
      setFirstByteLatency(latency);
    }

    chunksReceivedRef.current += 1;
    setChunksReceived(chunksReceivedRef.current);
    statusRef.current = 'streaming';
    setStatus('streaming');

    try {
      // 解码音频数据
      const arrayBuffer = base64ToArrayBuffer(chunk.chunk);
      const audioBuffer = await audioContext.decodeAudioData(arrayBuffer.slice(0));

      // 添加到队列
      audioBufferQueueRef.current.push(audioBuffer);

      // 如果是第一个块且正在播放，开始播放
      if (isPlayingRef.current && audioBufferQueueRef.current.length === 1) {
        statusRef.current = 'playing';
        setStatus('playing');
        playNextBuffer();
      }
    } catch (err) {
      console.error('解码音频失败:', err);
      // 继续处理后续数据，不中断流
    }
  }, [initAudioContext, base64ToArrayBuffer, playNextBuffer]);

  /**
   * 处理完成事件
   */
  const handleDone = useCallback((event: SSEDoneEvent) => {
    durationMsRef.current = event.duration_ms;
    setDurationMs(event.duration_ms);
    statusRef.current = 'completed';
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
    statusRef.current = 'error';
    setStatus('error');

    // 关闭 EventSource
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  }, []);

  /**
   * 使用 fetch 处理带认证的 SSE
   */
  const fetchSSE = useCallback(async (url: string, authToken: string) => {
    try {
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${authToken}`,
        },
        signal: abortControllerRef.current?.signal,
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
      // 忽略中止错误
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      setError(err instanceof Error ? err.message : '连接失败');
      statusRef.current = 'error';
      setStatus('error');
    }
  }, [handleAudioChunk, handleDone, handleError]);

  /**
   * 开始流式播放
   */
  const start = useCallback(() => {
    // 取消之前的请求
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    // 重置状态
    statusRef.current = 'connecting';
    setStatus('connecting');
    setError(null);
    chunksReceivedRef.current = 0;
    setChunksReceived(0);
    durationMsRef.current = 0;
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
          statusRef.current = 'error';
          setStatus('error');
        }
      });

      eventSource.onerror = () => {
        // 使用 ref 检查状态
        if (statusRef.current !== 'completed' && statusRef.current !== 'error') {
          setError('连接中断');
          statusRef.current = 'error';
          setStatus('error');
        }
      };
    }
  }, [endpoint, text, model, voice, token, initAudioContext, handleAudioChunk, handleDone, handleError, fetchSSE]);

  /**
   * 暂停播放
   */
  const pause = useCallback(() => {
    isPlayingRef.current = false;
    if (currentSourceRef.current) {
      currentSourceRef.current.stop();
      currentSourceRef.current = null;
    }
    statusRef.current = 'paused';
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
        statusRef.current = 'playing';
        setStatus('playing');
        playNextBuffer();
      } else {
        statusRef.current = 'buffering';
        setStatus('buffering');
      }
    }
  }, [playNextBuffer]);

  /**
   * 停止并重置
   */
  const stop = useCallback(() => {
    isPlayingRef.current = false;

    // 取消正在进行的请求
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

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
    statusRef.current = 'idle';
    setStatus('idle');
    setError(null);
    chunksReceivedRef.current = 0;
    setChunksReceived(0);
    durationMsRef.current = 0;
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
