/**
 * 导入任务列表页面
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  ImportTask,
  ImportTaskListResponse,
} from '../../types';
import {
  listImportTasks,
  getImportTask,
  cancelImportTask,
  cleanupImportTask,
} from '../../api/importTasksApi';
import { ApiClient } from '../../api/client';
import { ImportButton } from './ImportButton';
import { ImportTaskProgress } from './ImportTaskProgress';
import { ImportTaskDetail } from './ImportTaskDetail';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmDialog';

// 状态标签颜色映射
const STATUS_COLORS: Record<string, string> = {
  pending: '#faad14',
  running: '#1890ff',
  completed: '#52c41a',
  failed: '#ff4d4f',
  cancelled: '#d9d9d9',
  cleaned: '#8c8c8c',
};

// 状态中文映射
const STATUS_LABELS: Record<string, string> = {
  pending: '等待中',
  running: '进行中',
  completed: '已完成',
  failed: '失败',
  cancelled: '已取消',
  cleaned: '已清理',
};

interface ImportTasksPageProps {
  client: ApiClient;
}

export const ImportTasksPage: React.FC<ImportTasksPageProps> = ({ client }) => {
  const toast = useToast();
  const confirm = useConfirm();
  const [tasks, setTasks] = useState<ImportTask[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [loading, setLoading] = useState(false);
  const [selectedTask, setSelectedTask] = useState<ImportTask | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);

  // 加载任务列表
  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const response: ImportTaskListResponse = await listImportTasks(client, {
        page,
        page_size: pageSize,
      });
      setTasks(response.items || []);
      setTotal(response.total);
    } catch (error) {
      console.error('加载任务列表失败:', error);
    } finally {
      setLoading(false);
    }
  }, [client, page, pageSize]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  // 查看任务详情
  const handleViewDetail = async (taskId: number) => {
    try {
      const task = await getImportTask(client, taskId);
      setSelectedTask(task);
      setDetailVisible(true);
    } catch (error) {
      console.error('获取任务详情失败:', error);
    }
  };

  // 取消任务
  const handleCancel = async (taskId: number) => {
    const confirmed = await confirm({ message: '确定要取消此任务吗？', confirmType: 'danger' });
    if (!confirmed) return;
    try {
      await cancelImportTask(client, taskId);
      loadTasks();
    } catch (error) {
      console.error('取消任务失败:', error);
      toast.error('取消任务失败');
    }
  };

  // 清理任务
  const handleCleanup = async (taskId: number) => {
    const confirmed = await confirm({ message: '确定要清理此任务？这将删除已导入的绘本和上传的文件。', confirmType: 'danger' });
    if (!confirmed) return;
    try {
      await cleanupImportTask(client, taskId);
      loadTasks();
    } catch (error) {
      console.error('清理任务失败:', error);
      toast.error('清理任务失败');
    }
  };

  // 创建任务成功回调
  const handleTaskCreated = (task: ImportTask) => {
    setSelectedTask(task);
    setDetailVisible(true);
    loadTasks();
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

  return (
    <div className="import-tasks-page" style={{ padding: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
        <h2 style={{ margin: 0 }}>导入任务管理</h2>
        <ImportButton client={client} onTaskCreated={handleTaskCreated} />
      </div>

      {/* 任务列表 */}
      <div className="task-list">
        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}>加载中...</div>
        ) : tasks.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>
            暂无导入任务，点击右上角按钮创建
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#fafafa' }}>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8' }}>ID</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8' }}>文件名</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8' }}>大小</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8' }}>状态</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8' }}>进度</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8' }}>创建时间</th>
                <th style={{ padding: '12px', textAlign: 'center', borderBottom: '1px solid #e8e8e8' }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => (
                <tr key={task.id} style={{ borderBottom: '1px solid #e8e8e8' }}>
                  <td style={{ padding: '12px' }}>{task.id}</td>
                  <td style={{ padding: '12px' }}>{task.zip_filename}</td>
                  <td style={{ padding: '12px' }}>{formatFileSize(task.zip_size)}</td>
                  <td style={{ padding: '12px' }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: '4px',
                        backgroundColor: STATUS_COLORS[task.status] || '#d9d9d9',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                    >
                      {STATUS_LABELS[task.status] || task.status}
                    </span>
                  </td>
                  <td style={{ padding: '12px' }}>
                    {task.status === 'running' || task.status === 'completed' || task.status === 'failed' ? (
                      <ImportTaskProgress task={task} compact />
                    ) : (
                      '-'
                    )}
                  </td>
                  <td style={{ padding: '12px' }}>{formatTime(task.created_at)}</td>
                  <td style={{ padding: '12px', textAlign: 'center' }}>
                    <button
                      onClick={() => handleViewDetail(task.id)}
                      style={{
                        marginRight: '8px',
                        padding: '4px 12px',
                        cursor: 'pointer',
                        border: '1px solid #1890ff',
                        backgroundColor: '#fff',
                        color: '#1890ff',
                        borderRadius: '4px',
                      }}
                    >
                      详情
                    </button>
                    {(task.status === 'pending' || task.status === 'running') && (
                      <button
                        onClick={() => handleCancel(task.id)}
                        style={{
                          marginRight: '8px',
                          padding: '4px 12px',
                          cursor: 'pointer',
                          border: '1px solid #faad14',
                          backgroundColor: '#fff',
                          color: '#faad14',
                          borderRadius: '4px',
                        }}
                      >
                        取消
                      </button>
                    )}
                    {(task.status === 'cancelled' || task.status === 'failed') && (
                      <button
                        onClick={() => handleCleanup(task.id)}
                        style={{
                          padding: '4px 12px',
                          cursor: 'pointer',
                          border: '1px solid #ff4d4f',
                          backgroundColor: '#fff',
                          color: '#ff4d4f',
                          borderRadius: '4px',
                        }}
                      >
                        清理
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* 分页 */}
      {total > pageSize && (
        <div style={{ marginTop: '16px', textAlign: 'right' }}>
          <button
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
            style={{ marginRight: '8px', padding: '4px 12px', cursor: page <= 1 ? 'not-allowed' : 'pointer' }}
          >
            上一页
          </button>
          <span>
            第 {page} 页 / 共 {Math.ceil(total / pageSize)} 页
          </span>
          <button
            disabled={page >= Math.ceil(total / pageSize)}
            onClick={() => setPage(page + 1)}
            style={{ marginLeft: '8px', padding: '4px 12px', cursor: page >= Math.ceil(total / pageSize) ? 'not-allowed' : 'pointer' }}
          >
            下一页
          </button>
        </div>
      )}

      {/* 任务详情弹窗 */}
      {detailVisible && selectedTask && (
        <ImportTaskDetail
          client={client}
          task={selectedTask}
          onClose={() => {
            setDetailVisible(false);
            setSelectedTask(null);
            loadTasks();
          }}
        />
      )}
    </div>
  );
};

export default ImportTasksPage;
