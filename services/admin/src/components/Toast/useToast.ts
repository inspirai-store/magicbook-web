import { useCallback, useMemo } from 'react';
import { useToastContext, ToastType } from './ToastContext';

export interface Toast {
  success: (message: string, duration?: number) => void;
  error: (message: string, duration?: number) => void;
  warning: (message: string, duration?: number) => void;
  info: (message: string, duration?: number) => void;
  show: (type: ToastType, message: string, duration?: number) => void;
}

export const useToast = (): Toast => {
  const { addToast } = useToastContext();

  const show = useCallback(
    (type: ToastType, message: string, duration?: number) => {
      addToast(type, message, duration);
    },
    [addToast]
  );

  const success = useCallback(
    (message: string, duration?: number) => show('success', message, duration),
    [show]
  );

  const error = useCallback(
    (message: string, duration?: number) => show('error', message, duration),
    [show]
  );

  const warning = useCallback(
    (message: string, duration?: number) => show('warning', message, duration),
    [show]
  );

  const info = useCallback(
    (message: string, duration?: number) => show('info', message, duration),
    [show]
  );

  // 使用 useMemo 确保返回的对象引用稳定，避免无限循环
  return useMemo(
    () => ({ success, error, warning, info, show }),
    [success, error, warning, info, show]
  );
};
