/**
 * PageMetadataPanel - 页面生成元数据面板
 * 显示和编辑页面生成过程中使用的提示词、模型和配置信息
 */

import React, { useState } from 'react';
import { GenerationMetadata, CharacterRef, ApiClient } from '../src/core.ts';
import { 
  ChevronDown, 
  ChevronUp, 
  Settings2, 
  Sparkles,
  Image as ImageIcon,
  Volume2,
  RefreshCw,
  Users,
  X
} from 'lucide-react';

interface PageMetadataPanelProps {
  metadata?: GenerationMetadata;
  pageNum: number;
  bookId: number;
  adminApi: ApiClient;
  onRegenerate?: (contentType: 'image' | 'audio_cn' | 'audio_en', prompt: string, options?: any) => Promise<void>;
  isRegenerating?: boolean;
}

export function PageMetadataPanel({ 
  metadata, 
  pageNum, 
  bookId, 
  adminApi,
  onRegenerate,
  isRegenerating 
}: PageMetadataPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [editingType, setEditingType] = useState<'image' | 'audio_cn' | 'audio_en' | null>(null);
  const [editPrompt, setEditPrompt] = useState('');

  if (!metadata) {
    return (
      <div className="text-xs text-slate-400 italic p-2 text-center">
        暂无生成元数据
      </div>
    );
  }

  const handleStartEdit = (type: 'image' | 'audio_cn' | 'audio_en') => {
    setEditingType(type);
    switch (type) {
      case 'image':
        setEditPrompt(metadata.image_prompt || '');
        break;
      case 'audio_cn':
        setEditPrompt(metadata.audio_prompt_cn || '');
        break;
      case 'audio_en':
        setEditPrompt(metadata.audio_prompt_en || '');
        break;
    }
  };

  const handleRegenerate = async () => {
    if (editingType && onRegenerate) {
      await onRegenerate(editingType, editPrompt);
      setEditingType(null);
    }
  };

  const handleCancel = () => {
    setEditingType(null);
    setEditPrompt('');
  };

  return (
    <div className="bg-slate-50 rounded-lg border border-slate-200 overflow-hidden">
      {/* 头部 - 可折叠 */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between p-2 hover:bg-slate-100 transition-colors"
      >
        <div className="flex items-center gap-1.5">
          <Settings2 className="w-3.5 h-3.5 text-slate-500" />
          <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">
            生成元数据
          </span>
        </div>
        {expanded ? (
          <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        )}
      </button>

      {/* 展开的内容 */}
      {expanded && (
        <div className="p-3 border-t border-slate-200 space-y-3">
          {/* 图片提示词 */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <ImageIcon className="w-3 h-3 text-purple-500" />
                <span className="text-[9px] font-bold text-slate-500 uppercase">
                  图片提示词
                </span>
              </div>
              {onRegenerate && (
                <button
                  onClick={() => handleStartEdit('image')}
                  disabled={isRegenerating}
                  className="text-[8px] text-primary hover:underline disabled:opacity-50"
                >
                  编辑重新生成
                </button>
              )}
            </div>
            <p className="text-[10px] text-slate-600 leading-relaxed bg-white p-2 rounded border border-slate-100">
              {metadata.image_prompt || '暂无'}
            </p>
            {metadata.image_model && (
              <span className="text-[8px] text-slate-400">
                模型: {metadata.image_model}
              </span>
            )}
          </div>

          {/* 角色参考图 */}
          {metadata.character_refs && metadata.character_refs.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center gap-1">
                <Users className="w-3 h-3 text-amber-500" />
                <span className="text-[9px] font-bold text-slate-500 uppercase">
                  角色参考
                </span>
              </div>
              <div className="flex gap-2 flex-wrap">
                {metadata.character_refs.map((char: CharacterRef, idx: number) => (
                  <div key={idx} className="flex items-center gap-1 bg-white px-2 py-1 rounded-full border border-slate-100">
                    {char.image_url && (
                      <img 
                        src={char.image_url} 
                        alt={char.character_name}
                        className="w-4 h-4 rounded-full object-cover"
                      />
                    )}
                    <span className="text-[9px] text-slate-600">
                      {char.character_name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 中文配音提示词 */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <Volume2 className="w-3 h-3 text-amber-500" />
                <span className="text-[9px] font-bold text-slate-500 uppercase">
                  中文配音
                </span>
              </div>
              {onRegenerate && (
                <button
                  onClick={() => handleStartEdit('audio_cn')}
                  disabled={isRegenerating}
                  className="text-[8px] text-primary hover:underline disabled:opacity-50"
                >
                  重新生成
                </button>
              )}
            </div>
            <p className="text-[10px] text-slate-600 leading-relaxed bg-white p-2 rounded border border-slate-100">
              {metadata.audio_prompt_cn || '暂无'}
            </p>
            {metadata.config?.voice_cn && (
              <span className="text-[8px] text-slate-400">
                声音: {metadata.config.voice_cn}
              </span>
            )}
          </div>

          {/* 英文配音提示词 */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <Volume2 className="w-3 h-3 text-blue-500" />
                <span className="text-[9px] font-bold text-slate-500 uppercase">
                  英文配音
                </span>
              </div>
              {onRegenerate && (
                <button
                  onClick={() => handleStartEdit('audio_en')}
                  disabled={isRegenerating}
                  className="text-[8px] text-primary hover:underline disabled:opacity-50"
                >
                  重新生成
                </button>
              )}
            </div>
            <p className="text-[10px] text-slate-600 leading-relaxed bg-white p-2 rounded border border-slate-100">
              {metadata.audio_prompt_en || '暂无'}
            </p>
            {metadata.config?.voice_en && (
              <span className="text-[8px] text-slate-400">
                声音: {metadata.config.voice_en}
              </span>
            )}
          </div>

          {/* 生成时间 */}
          {metadata.generated_at && (
            <div className="text-[8px] text-slate-400 text-right pt-2 border-t border-slate-100">
              生成于: {new Date(metadata.generated_at).toLocaleString('zh-CN')}
            </div>
          )}
        </div>
      )}

      {/* 编辑弹窗 */}
      {editingType && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">
                {editingType === 'image' && '编辑图片提示词'}
                {editingType === 'audio_cn' && '编辑中文配音'}
                {editingType === 'audio_en' && '编辑英文配音'}
              </h3>
              <button onClick={handleCancel}>
                <X className="w-4 h-4 text-slate-400 hover:text-slate-600" />
              </button>
            </div>

            <textarea
              value={editPrompt}
              onChange={(e) => setEditPrompt(e.target.value)}
              className="w-full h-32 p-3 text-sm border border-slate-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-primary/30"
              placeholder="输入提示词..."
            />

            <div className="flex gap-2">
              <button
                onClick={handleCancel}
                className="flex-1 py-2 text-sm text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                取消
              </button>
              <button
                onClick={handleRegenerate}
                disabled={isRegenerating || !editPrompt.trim()}
                className="flex-1 py-2 text-sm text-white bg-primary rounded-lg hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isRegenerating ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                重新生成
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

