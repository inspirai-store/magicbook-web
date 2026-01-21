/**
 * 音色卡片组件
 * 显示单个音色信息，支持播放预览和删除
 */

import React, { useState, useRef } from 'react';
import { VoiceClone, VoiceStatus } from '../../api/voiceApi';

interface VoiceCardProps {
  voice: VoiceClone;
  onDelete: () => void;
  onRefresh: () => void;
}

// 状态配置
const statusConfig: Record<VoiceStatus, { label: string; color: string; bgColor: string }> = {
  active: { label: '可用', color: '#52c41a', bgColor: '#f6ffed' },
  pending: { label: '处理中', color: '#faad14', bgColor: '#fffbe6' },
  failed: { label: '失败', color: '#ff4d4f', bgColor: '#fff2f0' },
};

export const VoiceCard: React.FC<VoiceCardProps> = ({ voice, onDelete, onRefresh }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const status = statusConfig[voice.status] || statusConfig.pending;

  // 格式化时间
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // 播放/暂停音频
  const togglePlay = () => {
    if (!voice.audio_url) return;

    if (!audioRef.current) {
      audioRef.current = new Audio(voice.audio_url);
      audioRef.current.onended = () => setIsPlaying(false);
      audioRef.current.onerror = () => {
        setIsPlaying(false);
        console.error('音频加载失败');
      };
    }

    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().catch(err => {
        console.error('播放失败:', err);
        setIsPlaying(false);
      });
      setIsPlaying(true);
    }
  };

  // 组件卸载时清理音频
  React.useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  return (
    <div
      style={{
        backgroundColor: '#fff',
        borderRadius: '8px',
        border: '1px solid #f0f0f0',
        overflow: 'hidden',
        transition: 'box-shadow 0.2s',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {/* 卡片头部 */}
      <div style={{
        padding: '16px',
        borderBottom: '1px solid #f0f0f0',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
      }}>
        <div style={{ flex: 1 }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            marginBottom: '8px',
          }}>
            <h3 style={{
              margin: 0,
              fontSize: '16px',
              fontWeight: 600,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}>
              {voice.name}
            </h3>
            <span style={{
              fontSize: '12px',
              padding: '2px 8px',
              borderRadius: '4px',
              backgroundColor: status.bgColor,
              color: status.color,
              flexShrink: 0,
            }}>
              {status.label}
            </span>
          </div>
          {voice.description && (
            <p style={{
              margin: 0,
              fontSize: '13px',
              color: '#666',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
            }}>
              {voice.description}
            </p>
          )}
        </div>
      </div>

      {/* 卡片内容 */}
      <div style={{ padding: '16px' }}>
        {/* 音频播放按钮 */}
        {voice.audio_url && (
          <button
            onClick={togglePlay}
            style={{
              width: '100%',
              padding: '12px',
              marginBottom: '12px',
              backgroundColor: isPlaying ? '#e6f7ff' : '#fafafa',
              border: '1px solid #d9d9d9',
              borderRadius: '6px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              fontSize: '14px',
              color: '#333',
              transition: 'all 0.2s',
            }}
          >
            <span style={{ fontSize: '18px' }}>
              {isPlaying ? '\u23F8' : '\u25B6'}
            </span>
            {isPlaying ? '暂停播放' : '播放原始音频'}
          </button>
        )}

        {/* 详细信息 */}
        <div style={{ fontSize: '13px', color: '#666' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span>目标模型</span>
            <span style={{ color: '#333' }}>{voice.target_model || '-'}</span>
          </div>
          {voice.voice_id && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
              <span>Voice ID</span>
              <span style={{
                color: '#333',
                maxWidth: '150px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }} title={voice.voice_id}>
                {voice.voice_id}
              </span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span>创建时间</span>
            <span style={{ color: '#333' }}>{formatDate(voice.created_at)}</span>
          </div>
          {voice.status === 'failed' && voice.error_message && (
            <div style={{
              marginTop: '8px',
              padding: '8px',
              backgroundColor: '#fff2f0',
              borderRadius: '4px',
              color: '#ff4d4f',
              fontSize: '12px',
            }}>
              {voice.error_message}
            </div>
          )}
        </div>
      </div>

      {/* 卡片底部操作 */}
      <div style={{
        padding: '12px 16px',
        borderTop: '1px solid #f0f0f0',
        display: 'flex',
        justifyContent: 'flex-end',
        gap: '8px',
      }}>
        {voice.status === 'pending' && (
          <button
            onClick={onRefresh}
            style={{
              padding: '6px 12px',
              backgroundColor: '#fff',
              border: '1px solid #d9d9d9',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '13px',
              color: '#666',
            }}
          >
            刷新状态
          </button>
        )}
        <button
          onClick={onDelete}
          style={{
            padding: '6px 12px',
            backgroundColor: '#fff',
            border: '1px solid #ff4d4f',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '13px',
            color: '#ff4d4f',
          }}
        >
          删除
        </button>
      </div>
    </div>
  );
};
