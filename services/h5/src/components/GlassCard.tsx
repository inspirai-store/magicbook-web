import { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  gradient?: boolean;
  onClick?: () => void;
}

/**
 * 毛玻璃卡片组件
 * 用于创建具有毛玻璃效果的容器
 */
export default function GlassCard({ children, className, gradient = false, onClick }: GlassCardProps) {
  return (
    <div
      onClick={onClick}
      className={cn(
        'backdrop-blur-md rounded-3xl shadow-glass border border-white/30',
        gradient ? 'bg-card-gradient' : 'bg-white/20',
        onClick && 'cursor-pointer active:scale-95 transition-transform duration-200',
        className
      )}
    >
      {children}
    </div>
  );
}

