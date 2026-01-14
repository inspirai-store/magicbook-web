import React from 'react';
import { motion } from 'framer-motion';
import { X, CheckCircle, XCircle, AlertTriangle, Info } from 'lucide-react';
import { ToastMessage, ToastType } from './ToastContext';

interface ToastProps {
  toast: ToastMessage;
  onClose: (id: string) => void;
}

const iconMap: Record<ToastType, React.ReactNode> = {
  success: <CheckCircle size={20} />,
  error: <XCircle size={20} />,
  warning: <AlertTriangle size={20} />,
  info: <Info size={20} />,
};

const colorMap: Record<ToastType, { bg: string; border: string; text: string; icon: string }> = {
  success: {
    bg: '#f6ffed',
    border: '#b7eb8f',
    text: '#389e0d',
    icon: '#52c41a',
  },
  error: {
    bg: '#fff2f0',
    border: '#ffccc7',
    text: '#cf1322',
    icon: '#ff4d4f',
  },
  warning: {
    bg: '#fffbe6',
    border: '#ffe58f',
    text: '#d48806',
    icon: '#faad14',
  },
  info: {
    bg: '#e6f7ff',
    border: '#91d5ff',
    text: '#096dd9',
    icon: '#1890ff',
  },
};

export const Toast: React.FC<ToastProps> = ({ toast, onClose }) => {
  const colors = colorMap[toast.type];

  return (
    <motion.div
      initial={{ opacity: 0, x: 50, scale: 0.9 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 50, scale: 0.9 }}
      transition={{ duration: 0.2 }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '12px 16px',
        backgroundColor: colors.bg,
        border: `1px solid ${colors.border}`,
        borderRadius: '8px',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
        minWidth: '280px',
        maxWidth: '400px',
      }}
    >
      <span style={{ color: colors.icon, flexShrink: 0 }}>{iconMap[toast.type]}</span>
      <span
        style={{
          flex: 1,
          color: colors.text,
          fontSize: '14px',
          lineHeight: '1.5',
          wordBreak: 'break-word',
        }}
      >
        {toast.message}
      </span>
      <button
        onClick={() => onClose(toast.id)}
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          padding: '4px',
          color: '#999',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <X size={16} />
      </button>
    </motion.div>
  );
};
