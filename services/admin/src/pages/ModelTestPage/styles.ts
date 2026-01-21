/**
 * 模型测试页面样式常量
 */
import { CSSProperties } from 'react';

// 颜色主题
export const colors = {
  primary: '#1890ff',
  primaryLight: '#e6f7ff',
  success: '#52c41a',
  error: '#ff4d4f',
  warning: '#faad14',
  border: '#d9d9d9',
  borderLight: '#e8e8e8',
  background: '#fafafa',
  textPrimary: '#333',
  textSecondary: '#666',
  textMuted: '#999',
  white: '#fff',
} as const;

// 状态颜色映射
export const statusColorMap: Record<string, string> = {
  success: colors.success,
  error: colors.error,
  timeout: colors.warning,
  retesting: colors.primary,
};

// 评判标签颜色映射
export const labelColorMap: Record<string, string> = {
  excellent: 'green',
  good: 'blue',
  acceptable: 'orange',
  poor: 'red',
};

// 通用样式
export const baseButton: CSSProperties = {
  padding: '8px 16px',
  border: `1px solid ${colors.border}`,
  borderRadius: '4px',
  cursor: 'pointer',
  backgroundColor: colors.white,
  transition: 'all 0.2s',
};

export const primaryButton: CSSProperties = {
  ...baseButton,
  border: 'none',
  backgroundColor: colors.primary,
  color: colors.white,
};

export const baseInput: CSSProperties = {
  width: '100%',
  padding: '12px',
  border: `1px solid ${colors.border}`,
  borderRadius: '4px',
  boxSizing: 'border-box' as const,
};

export const baseSelect: CSSProperties = {
  width: '100%',
  padding: '8px',
  border: `1px solid ${colors.border}`,
  borderRadius: '4px',
};

export const label: CSSProperties = {
  display: 'block',
  marginBottom: '8px',
  fontWeight: 'bold',
};

export const card: CSSProperties = {
  padding: '16px',
  border: `1px solid ${colors.borderLight}`,
  borderRadius: '8px',
  backgroundColor: colors.white,
};

export const flexRow: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
};

export const flexBetween: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
};

// 页面容器
export const pageContainer: CSSProperties = {
  padding: '24px',
};

export const pageTitle: CSSProperties = {
  margin: '0 0 24px 0',
};

// 场景选择按钮
export const sceneButton = (isActive: boolean): CSSProperties => ({
  marginRight: '8px',
  padding: '8px 16px',
  border: isActive ? `2px solid ${colors.primary}` : `1px solid ${colors.border}`,
  backgroundColor: isActive ? colors.primaryLight : colors.white,
  borderRadius: '4px',
  cursor: 'pointer',
});

// 模型选择项
export const modelCheckbox = (isSelected: boolean): CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  padding: '8px 12px',
  border: isSelected ? `2px solid ${colors.primary}` : `1px solid ${colors.border}`,
  borderRadius: '4px',
  cursor: 'pointer',
  backgroundColor: isSelected ? colors.primaryLight : colors.white,
});

// 状态标签
export const statusBadge = (status: string): CSSProperties => ({
  padding: '2px 8px',
  borderRadius: '4px',
  backgroundColor: statusColorMap[status] || colors.border,
  color: colors.white,
  fontSize: '12px',
});

// 评判按钮
export const evaluateButton = (label: string, isActive: boolean): CSSProperties => ({
  padding: '4px 12px',
  border: isActive ? `2px solid ${labelColorMap[label]}` : `1px solid ${colors.border}`,
  backgroundColor: isActive ? `${labelColorMap[label]}20` : colors.white,
  borderRadius: '4px',
  cursor: 'pointer',
  fontSize: '12px',
});

// Toast 样式
export const toastStyle = (type: 'success' | 'error' | 'warning' | 'info'): CSSProperties => {
  const bgColors = {
    success: colors.success,
    error: colors.error,
    warning: colors.warning,
    info: colors.primary,
  };
  return {
    position: 'fixed' as const,
    top: '20px',
    right: '20px',
    padding: '12px 24px',
    borderRadius: '8px',
    backgroundColor: bgColors[type],
    color: colors.white,
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
    zIndex: 1000,
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  };
};

// Toast 图标
export const toastIcons: Record<string, string> = {
  success: '✓',
  error: '✕',
  warning: '⚠',
  info: 'ℹ',
};

// 错误显示样式
export const errorContainer: CSSProperties = {
  backgroundColor: '#fff2f0',
  border: '1px solid #ffccc7',
  borderRadius: '8px',
  padding: '12px',
};

export const errorTitle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  marginBottom: '8px',
};

export const suggestionBox: CSSProperties = {
  backgroundColor: '#fffbe6',
  border: '1px solid #ffe58f',
  borderRadius: '4px',
  padding: '8px 12px',
  marginBottom: '8px',
  fontSize: '13px',
  color: '#ad6800',
};

export const detailToggle: CSSProperties = {
  background: 'none',
  border: 'none',
  color: colors.primary,
  cursor: 'pointer',
  padding: '4px 0',
  fontSize: '12px',
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
};

export const errorDetail: CSSProperties = {
  marginTop: '8px',
  padding: '8px',
  backgroundColor: colors.background,
  borderRadius: '4px',
  fontSize: '12px',
  color: colors.textSecondary,
  fontFamily: 'monospace',
  whiteSpace: 'pre-wrap' as const,
  wordBreak: 'break-all' as const,
};

// 结果卡片输出区域
export const outputArea: CSSProperties = {
  minHeight: '150px',
  maxHeight: '300px',
  overflow: 'auto',
  padding: '12px',
  backgroundColor: colors.background,
  borderRadius: '4px',
  marginBottom: '12px',
};

// 空状态
export const emptyState: CSSProperties = {
  padding: '60px',
  textAlign: 'center' as const,
  backgroundColor: colors.background,
  borderRadius: '8px',
  color: colors.textMuted,
};

// 结果网格
export const resultsGrid: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, 1fr)',
  gap: '16px',
};

// 主布局
export const mainLayout: CSSProperties = {
  display: 'flex',
  gap: '24px',
};

export const leftPanel: CSSProperties = {
  flex: '1',
  minWidth: '300px',
};

export const rightPanel: CSSProperties = {
  flex: '2',
  minWidth: '600px',
};

// 模型列表容器
export const modelListContainer: CSSProperties = {
  maxHeight: '300px',
  overflow: 'auto',
  border: `1px solid ${colors.border}`,
  borderRadius: '4px',
  padding: '8px',
};

export const providerGroup: CSSProperties = {
  marginBottom: '16px',
};

export const providerName: CSSProperties = {
  fontWeight: 'bold',
  marginBottom: '8px',
  color: colors.textSecondary,
};

export const modelGrid: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap' as const,
  gap: '8px',
};
