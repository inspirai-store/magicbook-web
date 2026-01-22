/**
 * 音色卡片组件
 * 显示单个音色信息，支持播放预览和删除
 */

import React, { useState, useRef } from 'react';
import { VoiceClone, VoiceStatus } from '../../api/voiceApi';
import { Play, Pause, Trash2, RefreshCw } from 'lucide-react';

interface VoiceCardProps {
  voice: VoiceClone;
  onDelete: () => void;
  onRefresh: () => void;
}

// 状态配置
const statusConfig: Record<VoiceStatus, { label: string; color: string; bgColor: string; borderColor: string }> = {
  active: { label: '可用', color: 'text-emerald-600', bgColor: 'bg-emerald-50', borderColor: 'border-emerald-100' },
  pending: { label: '处理中', color: 'text-amber-600', bgColor: 'bg-amber-50', borderColor: 'border-amber-100' },
  failed: { label: '失败', color: 'text-rose-600', bgColor: 'bg-rose-50', borderColor: 'border-rose-100' },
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
    <div className="group bg-white rounded-md border border-slate-200 shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col h-full">
      {/* 卡片头部 */}
      <div className="p-4 border-b border-slate-100 flex justify-between items-start">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1.5">
            <h3 className="text-sm font-bold text-slate-900 truncate" title={voice.name}>
              {voice.name}
            </h3>
            <span className={`px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded border ${status.bgColor} ${status.color} ${status.borderColor}`}>
              {status.label}
            </span>
          </div>
          {voice.description ? (
            <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
              {voice.description}
            </p>
          ) : (
            <p className="text-xs text-slate-400 italic">暂无描述</p>
          )}
        </div>
      </div>

      {/* 卡片内容 */}
      <div className="p-4 flex-1 flex flex-col gap-4">
        {/* 音频播放按钮 */}
        {voice.audio_url ? (
          <button
            onClick={togglePlay}
            className={`w-full py-2 flex items-center justify-center gap-2 rounded-md text-xs font-bold transition-all border ${
              isPlaying 
                ? 'bg-primary/10 text-primary border-primary/20' 
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? '暂停播放' : '播放样本'}
          </button>
        ) : (
          <div className="w-full py-2 flex items-center justify-center gap-2 rounded-md text-xs font-bold bg-slate-50 text-slate-400 border border-slate-100 border-dashed">
            无音频样本
          </div>
        )}

        {/* 详细信息 */}
        <div className="space-y-2 text-[10px] text-slate-500 font-medium">
          <div className="flex justify-between">
            <span className="text-slate-400">模型</span>
            <span className="text-slate-700 truncate max-w-[150px]">{voice.target_model || '-'}</span>
          </div>
          {voice.voice_id && (
            <div className="flex justify-between">
              <span className="text-slate-400">Voice ID</span>
              <span className="text-slate-700 font-mono truncate max-w-[150px]" title={voice.voice_id}>
                {voice.voice_id}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-400">创建时间</span>
            <span className="text-slate-700">{formatDate(voice.created_at)}</span>
          </div>
          {voice.status === 'failed' && voice.error_message && (
            <div className="mt-2 p-2 bg-rose-50 border border-rose-100 rounded text-rose-600 leading-relaxed">
              {voice.error_message}
            </div>
          )}
        </div>
      </div>

      {/* 卡片底部操作 */}
      <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-2">
        {voice.status === 'pending' && (
          <button
            onClick={onRefresh}
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white hover:shadow-sm rounded transition-all"
            title="刷新"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          onClick={onDelete}
          className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded transition-colors"
          title="删除"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
