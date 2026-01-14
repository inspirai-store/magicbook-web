/**
 * 导入任务进度组件
 * 显示任务进度条、阶段指示器、成功/失败计数
 */

import React from 'react';
import { ImportTask } from '../../types';

// 阶段中文映射
const PHASE_LABELS: Record<string, string> = {
  parsing: '解析文件',
  processing: '处理绘本',
};

interface ImportTaskProgressProps {
  task: ImportTask;
  compact?: boolean; // 紧凑模式（用于列表）
  onCancel?: () => void;
}

export const ImportTaskProgress: React.FC<ImportTaskProgressProps> = ({
  task,
  compact = false,
  onCancel,
}) => {
  // 计算进度百分比
  const getProgressPercent = (): number => {
    if (task.total_items === 0) return 0;
    if (task.status === 'completed') return 100;
    return Math.round((task.current_index / task.total_items) * 100);
  };

  const percent = getProgressPercent();
  const isRunning = task.status === 'running';

  // 紧凑模式
  if (compact) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div
          style={{
            width: '60px',
            height: '6px',
            backgroundColor: '#e8e8e8',
            borderRadius: '3px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${percent}%`,
              height: '100%',
              backgroundColor: task.status === 'failed' ? '#ff4d4f' : '#1890ff',
              transition: 'width 0.3s',
            }}
          />
        </div>
        <span style={{ fontSize: '12px', color: '#666' }}>
          {task.success_count}/{task.total_items}
        </span>
      </div>
    );
  }

  // 完整模式
  return (
    <div className="import-task-progress" style={{ padding: '16px', backgroundColor: '#fafafa', borderRadius: '8px' }}>
      {/* 阶段指示器 */}
      <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ fontWeight: 500 }}>当前阶段:</span>
        <span
          style={{
            padding: '2px 8px',
            backgroundColor: isRunning ? '#e6f7ff' : '#f5f5f5',
            border: isRunning ? '1px solid #91d5ff' : '1px solid #d9d9d9',
            borderRadius: '4px',
            fontSize: '12px',
          }}
        >
          {task.phase ? PHASE_LABELS[task.phase] || task.phase : '-'}
        </span>
        {isRunning && (
          <span style={{ fontSize: '12px', color: '#1890ff' }}>
            ⏳ 处理中...
          </span>
        )}
      </div>

      {/* 进度条 */}
      <div style={{ marginBottom: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
          <span style={{ fontSize: '12px', color: '#666' }}>
            进度: {task.current_index} / {task.total_items}
          </span>
          <span style={{ fontSize: '12px', color: '#666' }}>{percent}%</span>
        </div>
        <div
          style={{
            height: '8px',
            backgroundColor: '#e8e8e8',
            borderRadius: '4px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${percent}%`,
              height: '100%',
              backgroundColor: task.status === 'failed' ? '#ff4d4f' : '#1890ff',
              transition: 'width 0.3s',
            }}
          />
        </div>
      </div>

      {/* 成功/失败计数 */}
      <div style={{ display: 'flex', gap: '24px', marginBottom: onCancel ? '12px' : 0 }}>
        <div>
          <span style={{ color: '#52c41a', marginRight: '4px' }}>✓</span>
          <span>成功: </span>
          <span style={{ fontWeight: 500, color: '#52c41a' }}>{task.success_count}</span>
        </div>
        <div>
          <span style={{ color: '#ff4d4f', marginRight: '4px' }}>✗</span>
          <span>失败: </span>
          <span style={{ fontWeight: 500, color: '#ff4d4f' }}>{task.failed_count}</span>
        </div>
      </div>

      {/* 取消按钮 */}
      {onCancel && isRunning && (
        <button
          onClick={onCancel}
          style={{
            padding: '6px 16px',
            backgroundColor: '#fff',
            border: '1px solid #faad14',
            color: '#faad14',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          取消任务
        </button>
      )}

      {/* 错误信息 */}
      {task.error_message && (
        <div
          style={{
            marginTop: '12px',
            padding: '8px 12px',
            backgroundColor: '#fff2f0',
            border: '1px solid #ffccc7',
            borderRadius: '4px',
            color: '#ff4d4f',
            fontSize: '12px',
          }}
        >
          ❌ {task.error_message}
        </div>
      )}
    </div>
  );
};

export default ImportTaskProgress;
