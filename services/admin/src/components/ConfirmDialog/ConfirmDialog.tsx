/**
 * 确认对话框组件
 * 替代浏览器原生 confirm()
 */
import React from 'react';

export interface ConfirmDialogProps {
  visible: boolean;
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  confirmType?: 'primary' | 'danger';
  onConfirm: () => void;
  onCancel: () => void;
}

const colors = {
  primary: '#1890ff',
  danger: '#ff4d4f',
  border: '#d9d9d9',
  borderLight: '#e8e8e8',
  background: '#fafafa',
  white: '#fff',
  textPrimary: '#333',
  textSecondary: '#666',
};

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  visible,
  title = '确认',
  message,
  confirmText = '确定',
  cancelText = '取消',
  confirmType = 'primary',
  onConfirm,
  onCancel,
}) => {
  if (!visible) return null;

  const confirmBgColor = confirmType === 'danger' ? colors.danger : colors.primary;

  return (
    <div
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
        zIndex: 10000,
      }}
      onClick={onCancel}
    >
      <div
        style={{
          backgroundColor: colors.white,
          borderRadius: '8px',
          padding: '24px',
          minWidth: '320px',
          maxWidth: '480px',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.15)',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* 标题 */}
        <h3 style={{
          margin: '0 0 12px 0',
          fontSize: '16px',
          fontWeight: 600,
          color: colors.textPrimary,
        }}>
          {title}
        </h3>

        {/* 消息内容 */}
        <p style={{
          margin: '0 0 24px 0',
          fontSize: '14px',
          color: colors.textSecondary,
          lineHeight: '1.6',
        }}>
          {message}
        </p>

        {/* 按钮 */}
        <div style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '12px',
        }}>
          <button
            onClick={onCancel}
            style={{
              padding: '8px 20px',
              border: `1px solid ${colors.border}`,
              backgroundColor: colors.white,
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '14px',
              color: colors.textSecondary,
            }}
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            style={{
              padding: '8px 20px',
              border: 'none',
              backgroundColor: confirmBgColor,
              color: colors.white,
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: 500,
            }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
