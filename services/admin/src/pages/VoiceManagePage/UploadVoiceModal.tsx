/**
 * 上传音色弹窗
 * 支持录音和文件上传两种方式
 */

import React, { useState, useRef, useCallback } from 'react';
import { ApiClient } from '../../api/client';
import { createVoice, CreateVoiceRequest } from '../../api/voiceApi';
import { useToast } from '../../components/Toast';
import { X, Mic, Upload, Play, Pause, Trash2, StopCircle, RefreshCw } from 'lucide-react';

interface UploadVoiceModalProps {
  client: ApiClient;
  onClose: () => void;
  onSuccess: () => void;
}

type InputMode = 'record' | 'upload';

export const UploadVoiceModal: React.FC<UploadVoiceModalProps> = ({
  client,
  onClose,
  onSuccess,
}) => {
  const toast = useToast();

  // 表单状态
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetModel, setTargetModel] = useState('qwen3-tts-vc-realtime-2025-11-27');
  const [inputMode, setInputMode] = useState<InputMode>('upload');
  const [audioData, setAudioData] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // 录音状态
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // 预览音频
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // 文件输入引用
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 开始录音
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        processAudioBlob(audioBlob);
        // 释放麦克风
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);

      // 开始计时
      timerRef.current = window.setInterval(() => {
        setRecordingTime(prev => {
          // 最长 60 秒自动停止
          if (prev >= 60) {
            stopRecording();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (error) {
      console.error('获取麦克风权限失败:', error);
      toast.error('无法访问麦克风，请检查权限设置');
    }
  };

  // 停止录音
  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  // 处理音频 Blob
  const processAudioBlob = useCallback((blob: Blob) => {
    // 验证文件大小（最大 10MB）
    if (blob.size > 10 * 1024 * 1024) {
      toast.error('音频文件过大，最大支持 10MB');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = reader.result as string;
      setAudioData(base64);
      setPreviewUrl(URL.createObjectURL(blob));
    };
    reader.readAsDataURL(blob);
  }, [toast]);

  // 处理文件上传
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // 验证文件类型
    const validTypes = ['audio/wav', 'audio/mp3', 'audio/mpeg', 'audio/ogg', 'audio/webm', 'audio/flac', 'audio/m4a', 'audio/mp4'];
    if (!validTypes.includes(file.type) && !file.name.match(/\.(wav|mp3|ogg|webm|flac|m4a)$/i)) {
      toast.error('不支持的音频格式，请上传 WAV、MP3、OGG、FLAC 或 M4A 文件');
      return;
    }

    setAudioFileName(file.name);
    processAudioBlob(file);
  };

  // 播放/暂停预览
  const togglePreview = () => {
    if (!previewUrl) return;

    if (!audioPreviewRef.current) {
      audioPreviewRef.current = new Audio(previewUrl);
      audioPreviewRef.current.onended = () => setIsPlaying(false);
    }

    if (isPlaying) {
      audioPreviewRef.current.pause();
      setIsPlaying(false);
    } else {
      audioPreviewRef.current.play();
      setIsPlaying(true);
    }
  };

  // 清除音频
  const clearAudio = () => {
    setAudioData(null);
    setAudioFileName(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current = null;
    }
    setIsPlaying(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // 提交表单
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error('请输入音色名称');
      return;
    }

    if (!audioData) {
      toast.error('请录制或上传音频');
      return;
    }

    setSubmitting(true);
    try {
      const request: CreateVoiceRequest = {
        name: name.trim(),
        description: description.trim(),
        audio_base64: audioData,
        target_model: targetModel,
      };

      await createVoice(client, request);
      onSuccess();
    } catch (error) {
      console.error('创建音色失败:', error);
      toast.error('创建音色失败');
    } finally {
      setSubmitting(false);
    }
  };

  // 格式化录音时间
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // 清理资源
  React.useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      if (audioPreviewRef.current) {
        audioPreviewRef.current.pause();
      }
    };
  }, [previewUrl]);

  return (
    <div
      className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200">
        {/* 弹窗头部 */}
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <h2 className="text-base font-bold text-slate-900">添加音色</h2>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 表单内容 */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* 音色名称 */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              音色名称 <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="输入音色名称"
              maxLength={100}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            />
          </div>

          {/* 描述 */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              描述
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="可选，描述音色特点"
              maxLength={500}
              rows={3}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none"
            />
          </div>

          {/* 目标模型 */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              目标模型
            </label>
            <select
              value={targetModel}
              onChange={(e) => setTargetModel(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none"
            >
              <option value="qwen3-tts-vc-realtime-2025-11-27">qwen3-tts-vc-realtime（语音克隆）</option>
            </select>
          </div>

          {/* 音频输入方式切换 */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              音频样本 <span className="text-rose-500">*</span>
            </label>
            <div className="flex gap-2 mb-3">
              <button
                type="button"
                onClick={() => { setInputMode('upload'); clearAudio(); }}
                className={`flex-1 py-2 flex items-center justify-center gap-2 rounded-md text-xs font-bold transition-all border ${
                  inputMode === 'upload'
                    ? 'bg-primary/5 border-primary text-primary'
                    : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                上传文件
              </button>
              <button
                type="button"
                onClick={() => { setInputMode('record'); clearAudio(); }}
                className={`flex-1 py-2 flex items-center justify-center gap-2 rounded-md text-xs font-bold transition-all border ${
                  inputMode === 'record'
                    ? 'bg-primary/5 border-primary text-primary'
                    : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                录制音频
              </button>
            </div>

            {/* 上传文件模式 */}
            {inputMode === 'upload' && (
              <div>
                {!audioData ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="p-8 border-2 border-dashed border-slate-200 rounded-md text-center cursor-pointer hover:border-primary/50 hover:bg-slate-50 transition-all bg-slate-50/50"
                  >
                    <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-2 text-slate-400">
                      <Upload className="w-5 h-5" />
                    </div>
                    <p className="text-xs text-slate-600 font-bold mb-1">点击上传音频文件</p>
                    <p className="text-[10px] text-slate-400">
                      支持 WAV、MP3、OGG、FLAC、M4A，最大 10MB
                    </p>
                  </div>
                ) : (
                  <div className="p-3 border border-slate-200 rounded-md bg-slate-50 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700 truncate flex-1 mr-2">{audioFileName || '已选择音频'}</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={togglePreview}
                        className="p-1.5 bg-white border border-slate-200 rounded hover:text-primary transition-colors"
                        title={isPlaying ? '暂停' : '播放'}
                      >
                        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={clearAudio}
                        className="p-1.5 bg-white border border-slate-200 rounded hover:text-rose-500 transition-colors"
                        title="移除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            )}

            {/* 录音模式 */}
            {inputMode === 'record' && (
              <div>
                {!audioData ? (
                  <div className="p-8 border-2 border-dashed border-slate-200 rounded-md text-center bg-slate-50/50">
                    {isRecording ? (
                      <div className="flex flex-col items-center">
                        <div className="mb-4 relative">
                          <div className="w-12 h-12 bg-rose-500 rounded-full flex items-center justify-center text-white animate-pulse">
                            <Mic className="w-6 h-6" />
                          </div>
                          <div className="absolute -inset-1 bg-rose-500/20 rounded-full animate-ping" />
                        </div>
                        <p className="text-xl font-mono font-bold text-slate-900 mb-2">
                          {formatTime(recordingTime)}
                        </p>
                        <p className="text-[10px] text-slate-400 mb-4">
                          录制中... (最长 60 秒)
                        </p>
                        <button
                          type="button"
                          onClick={stopRecording}
                          className="px-4 py-2 bg-rose-500 text-white text-xs font-bold rounded-md hover:bg-rose-600 transition-colors flex items-center gap-2"
                        >
                          <StopCircle className="w-3.5 h-3.5" />
                          停止录音
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center">
                        <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center mb-2 text-slate-400">
                          <Mic className="w-5 h-5" />
                        </div>
                        <p className="text-xs text-slate-600 font-bold mb-4">点击开始录音</p>
                        <button
                          type="button"
                          onClick={startRecording}
                          className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-md hover:bg-primary-dark transition-colors flex items-center gap-2"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          开始录音
                        </button>
                        <p className="text-[10px] text-slate-400 mt-3">
                          建议录制 10-20 秒清晰语音
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3 border border-slate-200 rounded-md bg-slate-50 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700">
                      已录制 {formatTime(recordingTime)}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={togglePreview}
                        className="p-1.5 bg-white border border-slate-200 rounded hover:text-primary transition-colors"
                        title={isPlaying ? '暂停' : '播放'}
                      >
                        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={clearAudio}
                        className="p-1.5 bg-white border border-slate-200 rounded hover:text-rose-500 transition-colors"
                        title="重录"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <p className="text-[10px] text-slate-400 mt-2">
              提示：建议使用 10-20 秒的清晰语音样本，说话内容丰富效果更好
            </p>
          </div>

          <div className="p-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/50">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-white hover:shadow-sm border border-transparent hover:border-slate-200 rounded-md transition-all"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim() || !audioData}
              className="btn-primary px-4 py-2 text-xs flex items-center gap-2 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  创建中...
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  创建音色
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
