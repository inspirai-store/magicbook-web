/**
 * 上传音色弹窗
 * 支持录音和文件上传两种方式
 */

import React, { useState, useRef, useCallback } from 'react';
import { ApiClient } from '../../api/client';
import { createVoice, CreateVoiceRequest } from '../../api/voiceApi';
import { useToast } from '../../components/Toast';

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
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          backgroundColor: '#fff',
          borderRadius: '8px',
          width: '500px',
          maxWidth: '90vw',
          maxHeight: '90vh',
          overflow: 'auto',
        }}
      >
        {/* 弹窗头部 */}
        <div style={{
          padding: '16px 24px',
          borderBottom: '1px solid #f0f0f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}>
          <h2 style={{ margin: 0, fontSize: '18px' }}>添加音色</h2>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '20px',
              cursor: 'pointer',
              color: '#999',
            }}
          >
            x
          </button>
        </div>

        {/* 表单内容 */}
        <form onSubmit={handleSubmit}>
          <div style={{ padding: '24px' }}>
            {/* 音色名称 */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: 500 }}>
                音色名称 <span style={{ color: '#ff4d4f' }}>*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="输入音色名称"
                maxLength={100}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  border: '1px solid #d9d9d9',
                  borderRadius: '6px',
                  fontSize: '14px',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* 描述 */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: 500 }}>
                描述
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="可选，描述音色特点"
                maxLength={500}
                rows={3}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  border: '1px solid #d9d9d9',
                  borderRadius: '6px',
                  fontSize: '14px',
                  resize: 'vertical',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* 目标模型 */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: 500 }}>
                目标模型
              </label>
              <select
                value={targetModel}
                onChange={(e) => setTargetModel(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  border: '1px solid #d9d9d9',
                  borderRadius: '6px',
                  fontSize: '14px',
                  boxSizing: 'border-box',
                }}
              >
                <option value="qwen3-tts-vc-realtime-2025-11-27">qwen3-tts-vc-realtime（语音克隆）</option>
              </select>
            </div>

            {/* 音频输入方式切换 */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: 500 }}>
                音频样本 <span style={{ color: '#ff4d4f' }}>*</span>
              </label>
              <div style={{
                display: 'flex',
                gap: '8px',
                marginBottom: '12px',
              }}>
                <button
                  type="button"
                  onClick={() => { setInputMode('upload'); clearAudio(); }}
                  style={{
                    flex: 1,
                    padding: '8px',
                    border: `1px solid ${inputMode === 'upload' ? '#1890ff' : '#d9d9d9'}`,
                    backgroundColor: inputMode === 'upload' ? '#e6f7ff' : '#fff',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    color: inputMode === 'upload' ? '#1890ff' : '#333',
                  }}
                >
                  上传文件
                </button>
                <button
                  type="button"
                  onClick={() => { setInputMode('record'); clearAudio(); }}
                  style={{
                    flex: 1,
                    padding: '8px',
                    border: `1px solid ${inputMode === 'record' ? '#1890ff' : '#d9d9d9'}`,
                    backgroundColor: inputMode === 'record' ? '#e6f7ff' : '#fff',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    color: inputMode === 'record' ? '#1890ff' : '#333',
                  }}
                >
                  录制音频
                </button>
              </div>

              {/* 上传文件模式 */}
              {inputMode === 'upload' && (
                <div>
                  {!audioData ? (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        padding: '32px',
                        border: '2px dashed #d9d9d9',
                        borderRadius: '8px',
                        textAlign: 'center',
                        cursor: 'pointer',
                        backgroundColor: '#fafafa',
                      }}
                    >
                      <div style={{ fontSize: '32px', marginBottom: '8px', opacity: 0.5 }}>
                        &#x1F4E4;
                      </div>
                      <p style={{ margin: 0, color: '#666' }}>点击上传音频文件</p>
                      <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#999' }}>
                        支持 WAV、MP3、OGG、FLAC、M4A，最大 10MB
                      </p>
                    </div>
                  ) : (
                    <div style={{
                      padding: '16px',
                      border: '1px solid #d9d9d9',
                      borderRadius: '8px',
                      backgroundColor: '#fafafa',
                    }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}>
                        <span style={{ fontSize: '14px' }}>{audioFileName || '已选择音频'}</span>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={togglePreview}
                            style={{
                              padding: '4px 12px',
                              backgroundColor: '#fff',
                              border: '1px solid #d9d9d9',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              fontSize: '13px',
                            }}
                          >
                            {isPlaying ? '\u23F8 暂停' : '\u25B6 播放'}
                          </button>
                          <button
                            type="button"
                            onClick={clearAudio}
                            style={{
                              padding: '4px 12px',
                              backgroundColor: '#fff',
                              border: '1px solid #ff4d4f',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              fontSize: '13px',
                              color: '#ff4d4f',
                            }}
                          >
                            移除
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                  />
                </div>
              )}

              {/* 录音模式 */}
              {inputMode === 'record' && (
                <div>
                  {!audioData ? (
                    <div style={{
                      padding: '32px',
                      border: '2px dashed #d9d9d9',
                      borderRadius: '8px',
                      textAlign: 'center',
                      backgroundColor: '#fafafa',
                    }}>
                      {isRecording ? (
                        <>
                          <div style={{
                            fontSize: '48px',
                            marginBottom: '16px',
                            color: '#ff4d4f',
                            animation: 'pulse 1s infinite',
                          }}>
                            &#x1F534;
                          </div>
                          <p style={{ margin: 0, fontSize: '24px', fontWeight: 500 }}>
                            {formatTime(recordingTime)}
                          </p>
                          <p style={{ margin: '8px 0 16px', fontSize: '12px', color: '#999' }}>
                            录制中... (最长 60 秒)
                          </p>
                          <button
                            type="button"
                            onClick={stopRecording}
                            style={{
                              padding: '8px 24px',
                              backgroundColor: '#ff4d4f',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '14px',
                            }}
                          >
                            停止录音
                          </button>
                        </>
                      ) : (
                        <>
                          <div style={{ fontSize: '32px', marginBottom: '8px', opacity: 0.5 }}>
                            &#x1F3A4;
                          </div>
                          <p style={{ margin: '0 0 16px', color: '#666' }}>点击开始录音</p>
                          <button
                            type="button"
                            onClick={startRecording}
                            style={{
                              padding: '8px 24px',
                              backgroundColor: '#1890ff',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '14px',
                            }}
                          >
                            开始录音
                          </button>
                          <p style={{ margin: '16px 0 0', fontSize: '12px', color: '#999' }}>
                            建议录制 10-20 秒清晰语音，最长 60 秒
                          </p>
                        </>
                      )}
                    </div>
                  ) : (
                    <div style={{
                      padding: '16px',
                      border: '1px solid #d9d9d9',
                      borderRadius: '8px',
                      backgroundColor: '#fafafa',
                    }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}>
                        <span style={{ fontSize: '14px' }}>
                          已录制 {formatTime(recordingTime)}
                        </span>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={togglePreview}
                            style={{
                              padding: '4px 12px',
                              backgroundColor: '#fff',
                              border: '1px solid #d9d9d9',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              fontSize: '13px',
                            }}
                          >
                            {isPlaying ? '\u23F8 暂停' : '\u25B6 播放'}
                          </button>
                          <button
                            type="button"
                            onClick={clearAudio}
                            style={{
                              padding: '4px 12px',
                              backgroundColor: '#fff',
                              border: '1px solid #ff4d4f',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              fontSize: '13px',
                              color: '#ff4d4f',
                            }}
                          >
                            重新录制
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#999' }}>
                提示：建议使用 10-20 秒的清晰语音样本，说话内容丰富效果更好
              </p>
            </div>
          </div>

          {/* 弹窗底部 */}
          <div style={{
            padding: '16px 24px',
            borderTop: '1px solid #f0f0f0',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '12px',
          }}>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '8px 16px',
                backgroundColor: '#fff',
                border: '1px solid #d9d9d9',
                borderRadius: '6px',
                cursor: submitting ? 'not-allowed' : 'pointer',
                fontSize: '14px',
              }}
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim() || !audioData}
              style={{
                padding: '8px 16px',
                backgroundColor: submitting || !name.trim() || !audioData ? '#d9d9d9' : '#1890ff',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                cursor: submitting || !name.trim() || !audioData ? 'not-allowed' : 'pointer',
                fontSize: '14px',
              }}
            >
              {submitting ? '创建中...' : '创建音色'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
