/**
 * 生成任务管理页面
 * 显示任务列表、进度、支持重试和取消操作
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  GenerationTask,
  ApiClient,
  listTasks,
  resumeTask,
  cancelTask,
  deleteTask
} from '../src/core.ts';
import { useToastContext } from '../src/components/Toast';
import { useConfirm } from '../src/components/ConfirmDialog';
import { 
  RefreshCw, 
  Play,
  Pause,
  Trash2, 
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Sparkles,
  ListChecks,
  BookOpen,
  Image as ImageIcon,
  Volume2,
  FileText
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface TasksPageProps {
  adminApi: ApiClient;
  onViewBook?: (bookId: number) => void;
}

// 任务状态配置
const statusConfigs: Record<string, { label: string; class: string; icon: any; bgClass: string }> = {
  pending: { 
    label: '等待中', 
    class: 'text-slate-600',
    bgClass: 'bg-slate-100 border-slate-200',
    icon: Clock 
  },
  running: { 
    label: '生成中', 
    class: 'text-blue-600',
    bgClass: 'bg-blue-50 border-blue-200',
    icon: Sparkles 
  },
  completed: { 
    label: '已完成', 
    class: 'text-emerald-600',
    bgClass: 'bg-emerald-50 border-emerald-200',
    icon: CheckCircle2 
  },
  failed: { 
    label: '失败', 
    class: 'text-rose-600',
    bgClass: 'bg-rose-50 border-rose-200',
    icon: XCircle 
  },
  cancelled: { 
    label: '已取消', 
    class: 'text-amber-600',
    bgClass: 'bg-amber-50 border-amber-200',
    icon: Pause 
  },
};

// 步骤配置
const stepConfigs: Record<string, { label: string; icon: any }> = {
  story: { label: '生成故事', icon: FileText },
  image: { label: '生成插图', icon: ImageIcon },
  audio: { label: '生成配音', icon: Volume2 },
};

export function TasksPage({ adminApi, onViewBook }: TasksPageProps) {
  const toast = useToastContext();
  const confirm = useConfirm();
  const [tasks, setTasks] = useState<GenerationTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>('');

  // 加载任务列表
  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const params: { page?: number; page_size?: number; status?: string } = { 
        page: 1, 
        page_size: 50 
      };
      if (statusFilter) {
        params.status = statusFilter;
      }
      const resp = await listTasks(adminApi, params);
      setTasks(resp.tasks || []);
      setTotal(resp.total);
    } catch (err) {
      console.error('加载任务列表失败:', err);
    } finally {
      setLoading(false);
    }
  }, [adminApi, statusFilter]);

  // 初始加载
  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  // 自动刷新（当有进行中的任务时，每 3 秒刷新）
  useEffect(() => {
    const hasRunning = tasks.some(t => t.status === 'running' || t.status === 'pending');
    if (!hasRunning) return;

    const timer = setInterval(loadTasks, 3000);
    return () => clearInterval(timer);
  }, [tasks, loadTasks]);

  // 继续/重试任务
  const handleResume = async (taskId: number) => {
    try {
      await resumeTask(adminApi, taskId);
      await loadTasks();
    } catch (err) {
      console.error('重试任务失败:', err);
    }
  };

  // 取消任务
  const handleCancel = async (taskId: number) => {
    try {
      await cancelTask(adminApi, taskId);
      await loadTasks();
    } catch (err) {
      console.error('取消任务失败:', err);
    }
  };

  // 删除任务
  const handleDelete = async (taskId: number) => {
    const confirmed = await confirm({ message: '确定要删除这个任务吗？', confirmType: 'danger' });
    if (!confirmed) return;
    try {
      await deleteTask(adminApi, taskId);
      await loadTasks();
    } catch (err) {
      console.error('删除任务失败:', err);
    }
  };

  // 状态筛选选项
  const filterOptions = [
    { value: '', label: '全部' },
    { value: 'pending', label: '等待中' },
    { value: 'running', label: '生成中' },
    { value: 'completed', label: '已完成' },
    { value: 'failed', label: '失败' },
    { value: 'cancelled', label: '已取消' },
  ];

  return (
    <div className="space-y-4">
      {/* 顶部标题栏 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-md border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">生成任务</h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            监控和管理 AI 绘本生成进度
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* 状态筛选 */}
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="appearance-none pl-3 pr-8 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary transition-all cursor-pointer hover:bg-slate-100"
            >
              {filterOptions.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
            </div>
          </div>
          
          <div className="w-px h-6 bg-slate-200 mx-1" />

          <button
            onClick={loadTasks}
            disabled={loading}
            className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white border border-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {/* 统计概览 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
        {filterOptions.slice(1).map(opt => {
          const count = tasks.filter(t => t.status === opt.value).length;
          const config = statusConfigs[opt.value];
          const Icon = config?.icon || ListChecks;
          const isActive = statusFilter === opt.value;
          
          return (
            <button
              key={opt.value}
              onClick={() => setStatusFilter(isActive ? '' : opt.value)}
              className={`relative overflow-hidden p-3 rounded-md border transition-all duration-200 text-left group ${
                isActive 
                  ? config?.bgClass + ' ring-1 ring-current shadow-sm' 
                  : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${isActive ? 'text-slate-900' : 'text-slate-500'}`}>
                  {opt.label}
                </span>
                <Icon className={`w-4 h-4 ${config?.class || 'text-slate-400'} ${opt.value === 'running' ? 'animate-pulse' : ''}`} />
              </div>
              <span className={`text-2xl font-black ${isActive ? 'text-slate-900' : 'text-slate-700'}`}>
                {count}
              </span>
              {isActive && (
                <div className={`absolute bottom-0 left-0 right-0 h-1 ${config?.class.replace('text-', 'bg-')}`} />
              )}
            </button>
          );
        })}
      </div>

      {/* 任务列表 (Data-Dense List) */}
      {loading && tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 space-y-3">
          <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin" />
          <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">加载任务中</p>
        </div>
      ) : tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-md border border-slate-200 border-dashed">
          <ListChecks className="text-slate-300 w-10 h-10 mb-3" />
          <h3 className="text-sm font-bold text-slate-900">暂无任务</h3>
          <p className="text-xs text-slate-500 mt-1">当前没有生成任务</p>
        </div>
      ) : (
        <div className="bg-white rounded-md border border-slate-200 shadow-sm divide-y divide-slate-100">
          <AnimatePresence mode="popLayout">
            {tasks.map((task, index) => {
              const status = statusConfigs[task.status] || statusConfigs.pending;
              const StatusIcon = status.icon;
              const step = stepConfigs[task.current_step] || null;
              
              return (
                <motion.div
                  key={task.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ delay: index * 0.01 }}
                  className="group flex flex-col md:flex-row md:items-center gap-3 md:gap-4 p-3 md:px-4 md:py-3 hover:bg-slate-50 transition-colors"
                >
                  {/* Status Icon */}
                  <div className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 border ${status.bgClass}`}>
                    <StatusIcon className={`w-4 h-4 ${status.class} ${task.status === 'running' ? 'animate-pulse' : ''}`} />
                  </div>

                  {/* Main Info */}
                  <div className="flex-1 min-w-0 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-center">
                    
                    {/* Title & Badge */}
                    <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider shrink-0 border ${status.bgClass} ${status.class}`}>
                        {status.label}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900 truncate" title={task.theme}>
                        {task.theme || `Task #${task.id}`}
                      </h3>
                    </div>

                    {/* Progress / Step / Error */}
                    <div className="md:col-span-5 flex flex-col justify-center min-w-0">
                       {task.error_message ? (
                        <div className="flex items-center gap-1.5 text-rose-600 truncate" title={task.error_message}>
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span className="text-xs font-medium truncate">{task.error_message}</span>
                        </div>
                      ) : (task.status === 'running' || task.status === 'pending') ? (
                        <div className="space-y-1.5 w-full max-w-xs">
                           <div className="flex justify-between items-center text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                            <span>{step?.label || task.current_step || 'Processing'}</span>
                            <span>{Math.round(task.progress)}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <motion.div 
                              className="h-full bg-primary rounded-full"
                              initial={{ width: 0 }}
                              animate={{ width: `${task.progress}%` }}
                              transition={{ duration: 0.5 }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 font-medium">
                          {task.status === 'completed' ? '任务已完成' : '任务已停止'}
                        </span>
                      )}
                    </div>

                    {/* Metadata */}
                    <div className="md:col-span-3 flex items-center gap-3 text-[10px] text-slate-400 font-medium">
                      <div className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(task.created_at).toLocaleTimeString()}</span>
                      </div>
                      {task.book_id && (
                        <div className="flex items-center gap-1 text-slate-500">
                          <BookOpen className="w-3 h-3" />
                          <span>ID: {task.book_id}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions (Always visible on desktop row hover, or consistent) */}
                  <div className="flex items-center gap-1 shrink-0 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                    {task.status === 'completed' && task.book_id && onViewBook && (
                      <button
                        onClick={() => onViewBook(task.book_id!)}
                        className="p-1.5 text-primary bg-primary/5 rounded hover:bg-primary/10 border border-primary/10 transition-colors"
                        title="查看绘本"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {(task.status === 'failed' || task.status === 'cancelled') && (
                      <button
                        onClick={() => handleResume(task.id)}
                        className="p-1.5 text-emerald-600 bg-emerald-50 rounded hover:bg-emerald-100 border border-emerald-100 transition-colors"
                        title="重试"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {(task.status === 'pending' || task.status === 'running') && (
                      <button
                        onClick={() => handleCancel(task.id)}
                        className="p-1.5 text-amber-600 bg-amber-50 rounded hover:bg-amber-100 border border-amber-100 transition-colors"
                        title="停止"
                      >
                        <Pause className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      onClick={() => handleDelete(task.id)}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded transition-colors"
                      title="删除记录"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
