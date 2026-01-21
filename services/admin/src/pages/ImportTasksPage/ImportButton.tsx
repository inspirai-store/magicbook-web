/**
 * 导入按钮组件
 * 用于选择 ZIP 文件并上传创建导入任务
 */

import React, { useRef, useState } from 'react';
import { ImportTask } from '../../types';
import { createImportTask } from '../../api/importTasksApi';
import { ApiClient } from '../../api/client';
import { useToast } from '../../components/Toast';

interface ImportButtonProps {
  client: ApiClient;
  onTaskCreated: (task: ImportTask) => void;
}

export const ImportButton: React.FC<ImportButtonProps> = ({ client, onTaskCreated }) => {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 验证文件类型
    if (!file.name.endsWith('.zip')) {
      toast.error('请选择 ZIP 文件');
      return;
    }

    // 验证文件大小（最大 500MB）
    const maxSize = 500 * 1024 * 1024;
    if (file.size > maxSize) {
      toast.error('文件大小不能超过 500MB');
      return;
    }

    setUploading(true);
    setProgress(0);

    try {
      // 模拟上传进度
      const progressInterval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return prev;
          }
          return prev + 10;
        });
      }, 200);

      const task = await createImportTask(client, file);

      clearInterval(progressInterval);
      setProgress(100);

      // 通知父组件任务已创建
      onTaskCreated(task);

      // 重置状态
      setTimeout(() => {
        setProgress(0);
        setUploading(false);
      }, 500);
    } catch (error) {
      console.error('创建导入任务失败:', error);
      toast.error('创建导入任务失败');
      setUploading(false);
      setProgress(0);
    }

    // 清空文件选择
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div style={{ position: 'relative' }}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".zip"
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />
      <button
        onClick={handleClick}
        disabled={uploading}
        style={{
          padding: '8px 16px',
          backgroundColor: uploading ? '#d9d9d9' : '#1890ff',
          color: '#fff',
          border: 'none',
          borderRadius: '4px',
          cursor: uploading ? 'not-allowed' : 'pointer',
          minWidth: '120px',
        }}
      >
        {uploading ? (
          <span>上传中 {progress}%</span>
        ) : (
          <span>📦 导入绘本</span>
        )}
      </button>
      {uploading && (
        <div
          style={{
            position: 'absolute',
            bottom: '-4px',
            left: 0,
            right: 0,
            height: '3px',
            backgroundColor: '#e8e8e8',
            borderRadius: '2px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${progress}%`,
              height: '100%',
              backgroundColor: '#1890ff',
              transition: 'width 0.2s',
            }}
          />
        </div>
      )}
    </div>
  );
};

export default ImportButton;
