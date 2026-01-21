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
    <div className="space-y-3 md:space-y-4">
      {/* 顶部标题栏 */}
      <div className="flex justify-between items-center bg-white p-3 md:px-4 md:py-3 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-lg md:text-xl font-black text-slate-900 tracking-tight">生成任务</h2>
          <p className="hidden md:block text-xs text-slate-500 font-medium">
            管理 AI 绘本生成任务，支持断点续传
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* 状态筛选 */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary/30"
          >
            {filterOptions.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <button
            onClick={loadTasks}
            disabled={loading}
            className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {/* 统计信息 */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 md:gap-3">
        {filterOptions.slice(1).map(opt => {
          const count = tasks.filter(t => t.status === opt.value).length;
          const config = statusConfigs[opt.value];
          const Icon = config?.icon || ListChecks;
          return (
            <button
              key={opt.value}
              onClick={() => setStatusFilter(statusFilter === opt.value ? '' : opt.value)}
              className={`p-2 md:p-3 rounded-xl border transition-all ${
                statusFilter === opt.value 
                  ? config?.bgClass + ' ring-1 ring-current/20' 
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <Icon className={`w-4 h-4 ${config?.class || 'text-slate-400'} ${opt.value === 'running' ? 'animate-pulse' : ''}`} />
                <span className="text-xl font-black text-slate-900">{count}</span>
              </div>
              <p className="text-[10px] font-bold text-slate-500 mt-1 text-left">{opt.label}</p>
            </button>
          );
        })}
      </div>

      {/* 任务列表 */}
      {loading && tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 md:py-16 space-y-3">
          <div className="w-10 h-10 md:w-12 md:h-12 bg-primary/5 rounded-xl flex items-center justify-center animate-pulse border border-primary/10">
            <ListChecks className="text-primary w-5 h-5 md:w-6 md:h-6" />
          </div>
          <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">加载中</p>
        </div>
      ) : tasks.length === 0 ? (
        <motion.div 
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center justify-center py-12 md:py-16 bg-white rounded-xl border border-slate-200 border-dashed"
        >
          <div className="w-12 h-12 bg-slate-50 rounded-lg flex items-center justify-center mb-3 border border-slate-100">
            <ListChecks className="text-slate-300 w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-1">暂无任务</h3>
          <p className="text-slate-500 text-xs">创建绘本时会自动生成任务</p>
        </motion.div>
      ) : (
        <div className="space-y-2 md:space-y-3">
          <AnimatePresence mode="popLayout">
            {tasks.map((task, index) => {
              const status = statusConfigs[task.status] || statusConfigs.pending;
              const StatusIcon = status.icon;
              const step = stepConfigs[task.current_step] || null;
              const StepIcon = step?.icon || FileText;
              
              return (
                <motion.div
                  key={task.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.02 }}
                  className="magic-card p-3 md:p-4"
                >
                  <div className="flex items-start gap-3 md:gap-4">
                    {/* 左侧状态图标 */}
                    <div className={`w-10 h-10 md:w-12 md:h-12 rounded-xl flex items-center justify-center shrink-0 border ${status.bgClass}`}>
                      <StatusIcon className={`w-5 h-5 md:w-6 md:h-6 ${status.class} ${task.status === 'running' ? 'animate-pulse' : ''}`} />
                    </div>

                    {/* 中间内容 */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-sm font-black text-slate-900 truncate">
                          {task.theme || `任务 #${task.id}`}
                        </h3>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${status.bgClass} ${status.class}`}>
                          {status.label}
                        </span>
                      </div>

                      {/* 进度信息 */}
                      {(task.status === 'running' || task.status === 'failed') && task.current_step && (
                        <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                          <StepIcon className="w-3.5 h-3.5" />
                          <span className="font-medium">
                            {step?.label || task.current_step}
                            {task.total_pages > 0 && ` (${task.current_page + 1}/${task.total_pages})`}
                          </span>
                        </div>
                      )}

                      {/* 进度条 */}
                      {(task.status === 'running' || task.status === 'failed') && (
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mb-2">
                          <motion.div 
                            className={`h-full rounded-full ${task.status === 'failed' ? 'bg-rose-400' : 'bg-primary'}`}
                            initial={{ width: 0 }}
                            animate={{ width: `${task.progress}%` }}
                            transition={{ duration: 0.3 }}
                          />
                        </div>
                      )}

                      {/* 错误信息 */}
                      {task.error_message && (
                        <div className="flex items-start gap-1.5 p-2 bg-rose-50 rounded-lg border border-rose-100 mb-2">
                          <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                          <p className="text-[11px] text-rose-600 font-medium leading-relaxed">{task.error_message}</p>
                        </div>
                      )}

                      {/* 时间信息 */}
                      <div className="flex items-center gap-3 text-[10px] text-slate-400">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          创建: {new Date(task.created_at).toLocaleString()}
                        </span>
                        {task.book_id && (
                          <span className="flex items-center gap-1 text-emerald-600">
                            <BookOpen className="w-3 h-3" />
                            书籍 #{task.book_id}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 右侧操作按钮 */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* 查看书籍（已完成） */}
                      {task.status === 'completed' && task.book_id && onViewBook && (
                        <button
                          onClick={() => onViewBook(task.book_id!)}
                          className="p-2 text-primary bg-primary/5 rounded-lg hover:bg-primary/10 transition-colors border border-primary/10"
                          title="查看书籍"
                        >
                          <BookOpen className="w-4 h-4" />
                        </button>
                      )}

                      {/* 继续/重试（失败或取消） */}
                      {(task.status === 'failed' || task.status === 'cancelled') && (
                        <button
                          onClick={() => handleResume(task.id)}
                          className="p-2 text-emerald-600 bg-emerald-50 rounded-lg hover:bg-emerald-100 transition-colors border border-emerald-100"
                          title="继续生成"
                        >
                          <Play className="w-4 h-4" />
                        </button>
                      )}

                      {/* 取消（等待或运行中） */}
                      {(task.status === 'pending' || task.status === 'running') && (
                        <button
                          onClick={() => handleCancel(task.id)}
                          className="p-2 text-amber-600 bg-amber-50 rounded-lg hover:bg-amber-100 transition-colors border border-amber-100"
                          title="取消任务"
                        >
                          <Pause className="w-4 h-4" />
                        </button>
                      )}

                      {/* 删除（非运行中） */}
                      {task.status !== 'running' && (
                        <button
                          onClick={() => handleDelete(task.id)}
                          className="p-2 text-rose-600 bg-rose-50 rounded-lg hover:bg-rose-100 transition-colors border border-rose-100"
                          title="删除任务"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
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

