/**
 * 导入任务详情弹窗
 * 显示任务详细信息、子项列表、支持重试失败子项
 */

import React, { useEffect, useState, useCallback } from 'react';
import { ImportTask, ImportTaskItem } from '../../types';
import {
  getImportTask,
  cancelImportTask,
  retryImportTaskItem,
} from '../../api/importTasksApi';
import { ApiClient } from '../../api/client';
import { ImportTaskProgress } from './ImportTaskProgress';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmDialog';

// 子项状态颜色映射
const ITEM_STATUS_COLORS: Record<string, string> = {
  pending: '#faad14',
  running: '#1890ff',
  completed: '#52c41a',
  failed: '#ff4d4f',
};

// 子项状态中文映射
const ITEM_STATUS_LABELS: Record<string, string> = {
  pending: '等待中',
  running: '处理中',
  completed: '成功',
  failed: '失败',
};

interface ImportTaskDetailProps {
  client: ApiClient;
  task: ImportTask;
  onClose: () => void;
}

export const ImportTaskDetail: React.FC<ImportTaskDetailProps> = ({
  client,
  task: initialTask,
  onClose,
}) => {
  const toast = useToast();
  const confirm = useConfirm();
  const [task, setTask] = useState<ImportTask>(initialTask);
  const [retrying, setRetrying] = useState<number | null>(null);

  // 轮询更新任务状态
  const pollTask = useCallback(async () => {
    try {
      const updatedTask = await getImportTask(client, task.id);
      setTask(updatedTask);
      return updatedTask;
    } catch (error) {
      console.error('获取任务详情失败:', error);
      return null;
    }
  }, [client, task.id]);

  useEffect(() => {
    // 如果任务正在运行，每 2 秒轮询一次
    if (task.status === 'pending' || task.status === 'running') {
      const interval = setInterval(async () => {
        const updated = await pollTask();
        if (updated && updated.status !== 'pending' && updated.status !== 'running') {
          clearInterval(interval);
        }
      }, 2000);

      return () => clearInterval(interval);
    }
  }, [task.status, pollTask]);

  // 取消任务
  const handleCancel = async () => {
    const confirmed = await confirm({ message: '确定要取消此任务吗？', confirmType: 'danger' });
    if (!confirmed) return;
    try {
      await cancelImportTask(client, task.id);
      await pollTask();
    } catch (error) {
      console.error('取消任务失败:', error);
      toast.error('取消任务失败');
    }
  };

  // 重试失败子项
  const handleRetryItem = async (itemId: number) => {
    setRetrying(itemId);
    try {
      await retryImportTaskItem(client, task.id, itemId);
      await pollTask();
    } catch (error) {
      console.error('重试子项失败:', error);
      toast.error('重试失败');
    } finally {
      setRetrying(null);
    }
  };

  // 格式化文件大小
  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  // 格式化时间
  const formatTime = (timeStr: string): string => {
    return new Date(timeStr).toLocaleString('zh-CN');
  };

  const items: ImportTaskItem[] = task.items || [];

  return (
    <div
      className="import-task-detail-overlay"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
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
        className="import-task-detail-modal"
        style={{
          backgroundColor: '#fff',
          borderRadius: '8px',
          width: '90%',
          maxWidth: '800px',
          maxHeight: '90vh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* 标题栏 */}
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid #e8e8e8',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <h3 style={{ margin: 0 }}>导入任务详情 #{task.id}</h3>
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
            ×
          </button>
        </div>

        {/* 内容区域 */}
        <div style={{ padding: '24px', overflow: 'auto', flex: 1 }}>
          {/* 基本信息 */}
          <div style={{ marginBottom: '24px' }}>
            <h4 style={{ marginTop: 0, marginBottom: '12px' }}>基本信息</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <span style={{ color: '#666' }}>文件名:</span>{' '}
                <span style={{ fontWeight: 500 }}>{task.zip_filename}</span>
              </div>
              <div>
                <span style={{ color: '#666' }}>文件大小:</span>{' '}
                <span>{formatFileSize(task.zip_size)}</span>
              </div>
              <div>
                <span style={{ color: '#666' }}>创建时间:</span>{' '}
                <span>{formatTime(task.created_at)}</span>
              </div>
              <div>
                <span style={{ color: '#666' }}>更新时间:</span>{' '}
                <span>{formatTime(task.updated_at)}</span>
              </div>
            </div>
          </div>

          {/* 进度信息 */}
          <div style={{ marginBottom: '24px' }}>
            <h4 style={{ marginTop: 0, marginBottom: '12px' }}>处理进度</h4>
            <ImportTaskProgress
              task={task}
              onCancel={task.status === 'running' ? handleCancel : undefined}
            />
          </div>

          {/* 子项列表 */}
          {items.length > 0 && (
            <div>
              <h4 style={{ marginTop: 0, marginBottom: '12px' }}>
                绘本列表 ({items.length})
              </h4>
              <div
                style={{
                  maxHeight: '300px',
                  overflow: 'auto',
                  border: '1px solid #e8e8e8',
                  borderRadius: '4px',
                }}
              >
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#fafafa', position: 'sticky', top: 0 }}>
                      <th style={{ padding: '8px 12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8' }}>
                        序号
                      </th>
                      <th style={{ padding: '8px 12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8' }}>
                        标题
                      </th>
                      <th style={{ padding: '8px 12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8' }}>
                        状态
                      </th>
                      <th style={{ padding: '8px 12px', textAlign: 'center', borderBottom: '1px solid #e8e8e8' }}>
                        操作
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, index) => (
                      <tr key={item.id} style={{ borderBottom: '1px solid #e8e8e8' }}>
                        <td style={{ padding: '8px 12px' }}>{index + 1}</td>
                        <td style={{ padding: '8px 12px' }}>
                          <div>{item.book_title || item.book_folder}</div>
                          {item.book_id && (
                            <div style={{ fontSize: '12px', color: '#999' }}>
                              绘本 ID: {item.book_id}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '8px 12px' }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: '4px',
                              backgroundColor: ITEM_STATUS_COLORS[item.status] || '#d9d9d9',
                              color: '#fff',
                              fontSize: '12px',
                            }}
                          >
                            {ITEM_STATUS_LABELS[item.status] || item.status}
                          </span>
                          {item.error_message && (
                            <div
                              style={{
                                marginTop: '4px',
                                fontSize: '12px',
                                color: '#ff4d4f',
                                maxWidth: '200px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                              title={item.error_message}
                            >
                              {item.error_message}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                          {item.status === 'failed' && task.status !== 'cleaned' && (
                            <button
                              onClick={() => handleRetryItem(item.id)}
                              disabled={retrying === item.id}
                              style={{
                                padding: '4px 12px',
                                backgroundColor: retrying === item.id ? '#d9d9d9' : '#fff',
                                border: '1px solid #1890ff',
                                color: '#1890ff',
                                borderRadius: '4px',
                                cursor: retrying === item.id ? 'not-allowed' : 'pointer',
                                fontSize: '12px',
                              }}
                            >
                              {retrying === item.id ? '重试中...' : '重试'}
                            </button>
                          )}
                          {item.status === 'completed' && item.book_id && (
                            <span style={{ color: '#52c41a', fontSize: '12px' }}>
                              ✓ 已导入
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* 底部操作栏 */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid #e8e8e8',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: '8px 24px',
              backgroundColor: '#fff',
              border: '1px solid #d9d9d9',
              borderRadius: '4px',
              cursor: 'pointer',
            }}
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
};

export default ImportTaskDetail;
