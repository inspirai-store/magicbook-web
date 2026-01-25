/**
 * 流式音频播放器组件
 * 支持 SSE 流式接收和实时播放 TTS 音频
 */

import React, { useEffect, useRef } from 'react';
import { StreamingAudioPlayerProps, StreamingStatus } from './types';
import { useStreamingAudio } from './useStreamingAudio';
import { getApiBaseUrl } from '../../config';

/**
 * 获取默认 SSE 端点（动态获取 API 基础 URL）
 */
function getDefaultEndpoint(): string {
  return `${getApiBaseUrl()}/api/admin/tts/stream`;
}

/**
 * 状态显示文本
 */
const STATUS_TEXT: Record<StreamingStatus, string> = {
  idle: '就绪',
  connecting: '连接中...',
  streaming: '接收数据...',
  buffering: '缓冲中...',
  playing: '播放中',
  paused: '已暂停',
  completed: '播放完成',
  error: '错误',
};

/**
 * 状态颜色
 */
const STATUS_COLOR: Record<StreamingStatus, string> = {
  idle: '#666',
  connecting: '#1890ff',
  streaming: '#1890ff',
  buffering: '#faad14',
  playing: '#52c41a',
  paused: '#faad14',
  completed: '#52c41a',
  error: '#ff4d4f',
};

/**
 * 流式音频播放器组件
 */
export const StreamingAudioPlayer: React.FC<StreamingAudioPlayerProps> = ({
  endpoint = getDefaultEndpoint(),
  text,
  model,
  voice,
  token,
  autoStart = false,
  showDebug = false,
  onComplete,
  onError,
  style,
}) => {
  const {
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
  } = useStreamingAudio({
    endpoint,
    text,
    model,
    voice,
    token,
    autoPlay: autoStart,
  });

  // 用于跟踪是否已通知过的 ref
  const notifiedStatusRef = useRef<StreamingStatus | null>(null);

  // 完成/错误回调 - 只在状态首次变为 completed/error 时通知
  useEffect(() => {
    if (status === 'completed' && notifiedStatusRef.current !== 'completed') {
      notifiedStatusRef.current = 'completed';
      onComplete?.(durationMs);
    }
    if (status === 'error' && notifiedStatusRef.current !== 'error') {
      notifiedStatusRef.current = 'error';
      onError?.(error || '未知错误');
    }
    // 状态重置时清除通知标记
    if (status === 'idle') {
      notifiedStatusRef.current = null;
    }
  }, [status, durationMs, error, onComplete, onError]);

  // 是否可以播放
  const canPlay = status === 'idle' || status === 'error';
  const canPause = status === 'playing' || status === 'streaming';
  const canResume = status === 'paused';
  const canStop = status !== 'idle';

  return (
    <div style={{ ...styles.container, ...style }}>
      {/* 状态指示器 */}
      <div style={styles.statusRow}>
        <span
          style={{
            ...styles.statusDot,
            backgroundColor: STATUS_COLOR[status],
          }}
        />
        <span style={{ color: STATUS_COLOR[status], fontWeight: 500 }}>
          {STATUS_TEXT[status]}
        </span>
      </div>

      {/* 进度条 */}
      <div style={styles.progressBar}>
        <div
          style={{
            ...styles.progressFill,
            width: `${progress * 100}%`,
          }}
        />
      </div>

      {/* 控制按钮 */}
      <div style={styles.controls}>
        {canPlay && (
          <button onClick={start} style={styles.playButton}>
            ▶ 开始播放
          </button>
        )}
        {canPause && (
          <button onClick={pause} style={styles.controlButton}>
            ⏸ 暂停
          </button>
        )}
        {canResume && (
          <button onClick={resume} style={styles.playButton}>
            ▶ 继续
          </button>
        )}
        {canStop && (
          <button onClick={stop} style={styles.stopButton}>
            ⏹ 停止
          </button>
        )}
      </div>

      {/* 错误信息 */}
      {error && (
        <div style={styles.errorBox}>
          {error}
        </div>
      )}

      {/* 调试信息 */}
      {showDebug && (
        <div style={styles.debugInfo}>
          <div>音频块: {chunksReceived}</div>
          <div>总耗时: {durationMs}ms</div>
          <div>首字节延迟: {firstByteLatency !== null ? `${firstByteLatency}ms` : '-'}</div>
          <div>进度: {(progress * 100).toFixed(1)}%</div>
        </div>
      )}

      {/* 指标显示（非调试模式也显示关键指标） */}
      {!showDebug && status !== 'idle' && (
        <div style={styles.metrics}>
          {firstByteLatency !== null && (
            <span style={styles.metricItem}>
              首字节: {firstByteLatency}ms
            </span>
          )}
          {chunksReceived > 0 && (
            <span style={styles.metricItem}>
              已接收: {chunksReceived} 块
            </span>
          )}
          {status === 'completed' && (
            <span style={styles.metricItem}>
              总耗时: {durationMs}ms
            </span>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * 样式
 */
const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: '16px',
    backgroundColor: '#f5f5f5',
    borderRadius: '8px',
    border: '1px solid #e8e8e8',
  },
  statusRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginBottom: '12px',
  },
  statusDot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
  },
  progressBar: {
    height: '6px',
    backgroundColor: '#e8e8e8',
    borderRadius: '3px',
    overflow: 'hidden',
    marginBottom: '12px',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#1890ff',
    borderRadius: '3px',
    transition: 'width 0.1s ease-out',
  },
  controls: {
    display: 'flex',
    gap: '8px',
    marginBottom: '8px',
  },
  playButton: {
    padding: '8px 16px',
    backgroundColor: '#1890ff',
    color: '#fff',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 500,
  },
  controlButton: {
    padding: '8px 16px',
    backgroundColor: '#faad14',
    color: '#fff',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 500,
  },
  stopButton: {
    padding: '8px 16px',
    backgroundColor: '#ff4d4f',
    color: '#fff',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 500,
  },
  errorBox: {
    padding: '8px 12px',
    backgroundColor: '#fff2f0',
    border: '1px solid #ffccc7',
    borderRadius: '4px',
    color: '#ff4d4f',
    fontSize: '13px',
    marginTop: '8px',
  },
  debugInfo: {
    marginTop: '12px',
    padding: '8px',
    backgroundColor: '#fff',
    borderRadius: '4px',
    fontSize: '12px',
    color: '#666',
    fontFamily: 'monospace',
  },
  metrics: {
    display: 'flex',
    gap: '16px',
    marginTop: '8px',
    fontSize: '12px',
    color: '#666',
  },
  metricItem: {
    display: 'inline-block',
  },
};

export default StreamingAudioPlayer;
