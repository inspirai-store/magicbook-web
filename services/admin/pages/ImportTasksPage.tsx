/**
 * 导入任务管理页面
 * 支持 ZIP 批量导入绘本，并查看执行进度
 */

import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import {
  ApiClient,
  ImportTask,
  ImportTaskItem,
  createImportTask,
  listImportTasks,
  getImportTask,
  cancelImportTask,
  cleanupImportTask,
  retryImportTaskItem,
} from '../src/core.ts';
import { useToastContext } from '../src/components/Toast';
import { useConfirm } from '../src/components/ConfirmDialog';
import {
  RefreshCw,
  Upload,
  Clock,
  CheckCircle2,
  XCircle,
  Pause,
  Sparkles,
  FileArchive,
  ChevronRight,
  Trash2,
  AlertCircle,
  RotateCcw,
  Copy,
  ChevronDown,
  ChevronUp,
  Package,
  BookOpen,
  Loader2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

interface ImportTasksPageProps {
  adminApi: ApiClient;
  onViewBook?: (bookId: number) => void;
}

// 状态配置
const statusConfigs: Record<
  string,
  { label: string; class: string; bgClass: string; icon: any }
> = {
  pending: {
    label: '等待中',
    class: 'text-slate-600',
    bgClass: 'bg-slate-100 border-slate-200',
    icon: Clock,
  },
  running: {
    label: '执行中',
    class: 'text-blue-600',
    bgClass: 'bg-blue-50 border-blue-200',
    icon: Sparkles,
  },
  completed: {
    label: '已完成',
    class: 'text-emerald-600',
    bgClass: 'bg-emerald-50 border-emerald-200',
    icon: CheckCircle2,
  },
  failed: {
    label: '失败',
    class: 'text-rose-600',
    bgClass: 'bg-rose-50 border-rose-200',
    icon: XCircle,
  },
  cancelled: {
    label: '已取消',
    class: 'text-amber-600',
    bgClass: 'bg-amber-50 border-amber-200',
    icon: Pause,
  },
  cleaned: {
    label: '已清理',
    class: 'text-slate-500',
    bgClass: 'bg-slate-50 border-slate-200',
    icon: Trash2,
  },
};

// 阶段配置
const phaseLabels: Record<string, string> = {
  parsing: '解析中',
  processing: '导入中',
};

function progressText(t: ImportTask) {
  const done = Math.min(t.current_index, t.total_items || 0);
  const total = t.total_items || 0;
  return `${done}/${total}`;
}

function percent(t: ImportTask) {
  if (!t.total_items) return 0;
  return Math.min(100, Math.max(0, (t.current_index / t.total_items) * 100));
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ImportTasksPage({ adminApi, onViewBook }: ImportTasksPageProps) {
  const toast = useToastContext();
  const confirm = useConfirm();
  const [loading, setLoading] = useState(false);
  const [tasks, setTasks] = useState<ImportTask[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ImportTask | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [expandedItemId, setExpandedItemId] = useState<number | null>(null);
  const [operatingItemId, setOperatingItemId] = useState<number | null>(null);

  // 上传相关状态
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filterOptions = useMemo(
    () => [
      { value: '', label: '全部' },
      { value: 'pending', label: '等待中' },
      { value: 'running', label: '执行中' },
      { value: 'completed', label: '已完成' },
      { value: 'failed', label: '失败' },
      { value: 'cancelled', label: '已取消' },
      { value: 'cleaned', label: '已清理' },
    ],
    []
  );

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await listImportTasks(adminApi, {
        page: 1,
        page_size: 50,
      });
      // 如果有 statusFilter，在前端过滤
      let filteredTasks = resp.items || [];
      if (statusFilter) {
        filteredTasks = filteredTasks.filter((t) => t.status === statusFilter);
      }
      setTasks(filteredTasks);
    } catch (e) {
      console.error('加载导入任务失败:', e);
    } finally {
      setLoading(false);
    }
  }, [adminApi, statusFilter]);

  const loadDetail = useCallback(
    async (id: number) => {
      try {
        const d = await getImportTask(adminApi, id);
        setDetail(d);
      } catch (e) {
        console.error('加载导入任务详情失败:', e);
      }
    },
    [adminApi]
  );

  const handleUpload = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.zip')) {
      toast.addToast('warning', '请上传 ZIP 文件');
      return;
    }

    setUploading(true);
    try {
      await createImportTask(adminApi, file);
      await loadTasks();
    } catch (e) {
      console.error('创建导入任务失败:', e);
      toast.addToast('error', '创建导入任务失败');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleUpload(file);
    }
    // 清空 input 以便再次选择同一文件
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleUpload(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
  };

  const handleCancel = async (id: number) => {
    try {
      await cancelImportTask(adminApi, id);
      await loadTasks();
      if (selectedId === id) await loadDetail(id);
    } catch (e) {
      console.error('取消任务失败:', e);
      toast.addToast('error', '取消失败');
    }
  };

  const handleCleanup = async (id: number) => {
    const confirmed = await confirm({ message: '确定要清理这个导入任务吗？这将删除所有已导入的绘本数据和对象存储文件。', confirmType: 'danger' });
    if (!confirmed) return;
    try {
      const resp = await cleanupImportTask(adminApi, id);
      toast.addToast('success', `清理完成：删除了 ${resp.deleted_books} 本绘本，${resp.deleted_oss_objects} 个 OSS 文件`);
      await loadTasks();
      if (selectedId === id) await loadDetail(id);
    } catch (e) {
      console.error('清理任务失败:', e);
      toast.addToast('error', '清理失败');
    }
  };

  // 重试单个子项
  const handleRetryItem = async (taskId: number, itemId: number) => {
    setOperatingItemId(itemId);
    try {
      await retryImportTaskItem(adminApi, taskId, itemId);
      await loadDetail(taskId);
      await loadTasks();
    } catch (e) {
      console.error('重试子项失败:', e);
      toast.addToast('error', '重试失败');
    } finally {
      setOperatingItemId(null);
    }
  };

  // 复制错误信息到剪贴板
  const handleCopyError = async (errorMessage: string) => {
    try {
      await navigator.clipboard.writeText(errorMessage);
    } catch (e) {
      console.error('复制失败:', e);
    }
  };

  // 切换错误详情展开
  const toggleItemExpand = (itemId: number) => {
    setExpandedItemId((prev) => (prev === itemId ? null : itemId));
  };

  // 初始加载
  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  // 自动刷新：有进行中的任务时每 2 秒刷新
  useEffect(() => {
    const hasRunning = tasks.some((t) => t.status === 'running' || t.status === 'pending');
    if (!hasRunning) return;
    const timer = setInterval(loadTasks, 2000);
    return () => clearInterval(timer);
  }, [tasks, loadTasks]);

  // 选中任务时加载详情
  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  // 自动刷新选中任务详情
  useEffect(() => {
    if (!selectedId) return;
    const selectedTask = tasks.find((t) => t.id === selectedId);
    if (!selectedTask || (selectedTask.status !== 'running' && selectedTask.status !== 'pending')) return;
    const timer = setInterval(() => loadDetail(selectedId), 2000);
    return () => clearInterval(timer);
  }, [selectedId, tasks, loadDetail]);

  const selectedTask = detail || tasks.find((t) => t.id === selectedId) || null;
  const selectedItems: ImportTaskItem[] = detail?.items || [];

  return (
    <div className="space-y-3 md:space-y-4">
      {/* 顶部栏 */}
      <div className="flex justify-between items-center bg-white p-3 md:px-4 md:py-3 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-lg md:text-xl font-black text-slate-900 tracking-tight">导入任务</h2>
          <p className="hidden md:block text-xs text-slate-500 font-medium">
            上传 ZIP 文件批量导入绘本（支持多级文件夹结构）
          </p>
        </div>
        <div className="flex items-center gap-2">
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

      {/* 上传区域 */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => !uploading && fileInputRef.current?.click()}
        className={`
          magic-card p-6 md:p-8 cursor-pointer transition-all
          ${dragOver ? 'ring-2 ring-primary border-primary/20 bg-primary/5' : 'hover:border-primary/30'}
          ${uploading ? 'opacity-50 pointer-events-none' : ''}
        `}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".zip"
          onChange={handleFileChange}
          className="hidden"
        />
        <div className="flex flex-col items-center justify-center text-center">
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-4 border
            ${dragOver ? 'bg-primary/10 border-primary/20' : 'bg-slate-50 border-slate-200'}
          `}>
            {uploading ? (
              <Loader2 className="w-7 h-7 text-primary animate-spin" />
            ) : (
              <Upload className={`w-7 h-7 ${dragOver ? 'text-primary' : 'text-slate-400'}`} />
            )}
          </div>
          <h3 className="text-sm font-black text-slate-900 mb-1">
            {uploading ? '正在上传...' : dragOver ? '松开上传' : '点击或拖拽上传 ZIP 文件'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md">
            支持包含多本绘本的 ZIP 文件，每本绘本为一个文件夹（需包含 story.json 和图片）
          </p>
        </div>
      </div>

      <div className="max-w-4xl mx-auto space-y-2 md:space-y-3">
        {/* 过滤栏 */}
        <div className="flex items-center gap-2 bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
          <FileArchive className="w-4 h-4 text-slate-400" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary/30"
          >
            {filterOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <div className="flex-1" />
          <button onClick={() => setSelectedId(null)} className="btn-ghost px-3 py-1.5 text-xs">
            收起所有
          </button>
        </div>

        {/* 列表 */}
        {loading && tasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 md:py-16 space-y-3 bg-white rounded-xl border border-slate-200">
            <div className="w-10 h-10 md:w-12 md:h-12 bg-primary/5 rounded-xl flex items-center justify-center animate-pulse border border-primary/10">
              <FileArchive className="text-primary w-5 h-5 md:w-6 md:h-6" />
            </div>
            <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">加载中</p>
          </div>
        ) : tasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 md:py-16 bg-white rounded-xl border border-slate-200 border-dashed">
            <div className="w-12 h-12 bg-slate-50 rounded-lg flex items-center justify-center mb-3 border border-slate-100">
              <Package className="text-slate-300 w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">暂无导入任务</h3>
            <p className="text-slate-500 text-xs">上传 ZIP 文件开始批量导入</p>
          </div>
        ) : (
          <div className="space-y-3 md:space-y-4">
            <AnimatePresence mode="popLayout">
              {tasks.map((t, idx) => {
                const status = statusConfigs[t.status] || statusConfigs.pending;
                const Icon = status.icon;
                const isActive = selectedId === t.id;
                const phaseLabel = t.phase ? phaseLabels[t.phase] || t.phase : '';

                return (
                  <div key={t.id} className="space-y-2">
                    <motion.button
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.02 }}
                      onClick={() => {
                        const nextId = selectedId === t.id ? null : t.id;
                        setSelectedId(nextId);
                      }}
                      className={`magic-card w-full text-left p-3 md:p-4 transition-all hover:ring-1 hover:ring-primary/10 ${
                        isActive ? 'ring-2 ring-primary border-primary/20 shadow-lg scale-[1.01]' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className={`w-10 h-10 md:w-12 md:h-12 rounded-xl flex items-center justify-center shrink-0 border ${status.bgClass}`}>
                          <Icon className={`w-5 h-5 md:w-6 md:h-6 ${status.class} ${t.status === 'running' ? 'animate-pulse' : ''}`} />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="text-sm font-black text-slate-900 truncate">
                              {t.zip_filename || `导入任务 #${t.id}`}
                            </h3>
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${status.bgClass} ${status.class}`}>
                              {status.label}
                            </span>
                            {phaseLabel && t.status === 'running' && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-100 border border-blue-200 text-blue-600">
                                {phaseLabel}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                            <span className="font-medium">进度: {progressText(t)}</span>
                            <span className="text-slate-300">•</span>
                            <span className="font-medium">成功: {t.success_count}</span>
                            <span className="text-slate-300">•</span>
                            <span className="font-medium">失败: {t.failed_count}</span>
                            <span className="text-slate-300">•</span>
                            <span className="font-medium text-slate-400">{formatFileSize(t.zip_size)}</span>
                          </div>

                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mb-2">
                            <motion.div
                              className={`h-full rounded-full ${
                                t.status === 'failed' ? 'bg-rose-400' : 'bg-primary'
                              }`}
                              initial={{ width: 0 }}
                              animate={{ width: `${percent(t)}%` }}
                              transition={{ duration: 0.3 }}
                            />
                          </div>

                          <div className="flex items-center justify-between mt-1">
                            <div className="flex items-center gap-2 text-[10px] text-slate-400">
                              <Clock className="w-3 h-3" />
                              <span>创建: {new Date(t.created_at).toLocaleString()}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {isActive ? (
                                <span className="text-[10px] font-bold text-primary flex items-center gap-0.5">
                                  收起详情 <ChevronRight className="w-3 h-3 rotate-90" />
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold text-slate-400 flex items-center gap-0.5">
                                  查看详情 <ChevronRight className="w-3 h-3" />
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </motion.button>

                    <AnimatePresence>
                      {isActive && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="magic-card bg-slate-50/50 border-dashed p-3 md:p-4 space-y-4">
                            {/* 操作按钮 */}
                            <div className="flex flex-wrap gap-2">
                              {(t.status === 'running' || t.status === 'pending') && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCancel(t.id);
                                  }}
                                  className="flex-1 px-3 py-1.5 rounded-lg bg-amber-100 text-amber-600 hover:bg-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  取消任务
                                </button>
                              )}
                              {(t.status === 'completed' || t.status === 'failed' || t.status === 'cancelled') && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCleanup(t.id);
                                  }}
                                  className="flex-1 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors border border-rose-100"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  清理数据
                                </button>
                              )}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  loadDetail(t.id);
                                }}
                                className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                                刷新
                              </button>
                            </div>

                            {/* 错误信息 */}
                            {t.error_message && (
                              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-100">
                                <div className="flex items-center gap-1.5 text-rose-600 mb-1">
                                  <AlertCircle className="w-3.5 h-3.5" />
                                  <span className="text-[11px] font-bold">错误信息</span>
                                </div>
                                <p className="text-[11px] text-rose-500 font-medium leading-relaxed">
                                  {t.error_message}
                                </p>
                              </div>
                            )}

                            {/* 清理信息 */}
                            {t.cleaned_at && (
                              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                                <div className="flex items-center gap-1.5 text-slate-600 mb-1">
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span className="text-[11px] font-bold">已清理</span>
                                </div>
                                <p className="text-[11px] text-slate-500 font-medium">
                                  清理时间: {new Date(t.cleaned_at).toLocaleString()}
                                </p>
                              </div>
                            )}

                            {/* 子项列表 */}
                            <div className="space-y-2">
                              <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-wider px-1">
                                导入子项 {selectedItems.length > 0 && `(${selectedItems.length})`}
                              </h4>
                              {selectedItems.length === 0 ? (
                                <div className="text-center py-6 bg-white/50 rounded-xl border border-slate-200 border-dashed">
                                  <p className="text-xs text-slate-500">
                                    {t.phase === 'parsing' ? '正在解析 ZIP 文件...' : '暂无子项'}
                                  </p>
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  {selectedItems.map((it) => {
                                    const isExpanded = expandedItemId === it.id;
                                    const isOperating = operatingItemId === it.id;
                                    const isFailed = it.status === 'failed';

                                    return (
                                      <div
                                        key={it.id}
                                        className={`rounded-xl border bg-white shadow-sm overflow-hidden ${
                                          isFailed ? 'border-rose-200' : 'border-slate-200'
                                        }`}
                                      >
                                        {/* 主行 */}
                                        <div className="flex items-center justify-between px-3 py-2">
                                          <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2">
                                              <p className="text-[11px] font-black text-slate-900">
                                                #{it.item_index + 1}
                                              </p>
                                              <span className={`px-1.5 py-0.5 rounded-[4px] text-[9px] font-bold border ${
                                                it.status === 'completed' ? 'bg-emerald-50 border-emerald-100 text-emerald-600' :
                                                it.status === 'failed' ? 'bg-rose-50 border-rose-100 text-rose-600' :
                                                it.status === 'running' ? 'bg-blue-50 border-blue-100 text-blue-600' :
                                                'bg-slate-50 border-slate-100 text-slate-500'
                                              }`}>
                                                {it.status === 'completed' ? '已完成' :
                                                 it.status === 'failed' ? '失败' :
                                                 it.status === 'running' ? '进行中' : '等待中'}
                                              </span>
                                            </div>
                                            {/* 文件夹和书名 */}
                                            <p className="text-[10px] text-slate-600 font-medium mt-1 truncate">
                                              {it.book_title || it.book_folder}
                                            </p>
                                            {/* 错误预览（单行截断） */}
                                            {it.error_message && !isExpanded && (
                                              <p className="text-[10px] text-rose-500 font-medium mt-1 leading-tight truncate">
                                                {it.error_message}
                                              </p>
                                            )}
                                          </div>

                                          {/* 右侧操作按钮组 */}
                                          <div className="flex items-center gap-1.5 shrink-0 ml-2">
                                            {/* 关联绘本链接 */}
                                            {it.book_id && (
                                              <button
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  onViewBook?.(it.book_id!);
                                                }}
                                                className="px-1.5 py-0.5 rounded-lg bg-primary/10 border border-primary/20 text-[10px] font-bold text-primary hover:bg-primary/20 transition-colors flex items-center gap-1"
                                              >
                                                <BookOpen className="w-3 h-3" />
                                                #{it.book_id}
                                              </button>
                                            )}

                                            {/* 失败项操作按钮 */}
                                            {isFailed && t.status !== 'cleaned' && (
                                              <button
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  handleRetryItem(selectedId!, it.id);
                                                }}
                                                disabled={isOperating}
                                                className="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
                                                title="重试"
                                              >
                                                <RotateCcw className={`w-3.5 h-3.5 ${isOperating ? 'animate-spin' : ''}`} />
                                              </button>
                                            )}

                                            {/* 有错误信息时显示复制/展开按钮 */}
                                            {it.error_message && (
                                              <>
                                                <button
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleCopyError(it.error_message!);
                                                  }}
                                                  className="p-1.5 rounded-lg bg-slate-50 text-slate-500 hover:bg-slate-100 transition-colors"
                                                  title="复制错误信息"
                                                >
                                                  <Copy className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    toggleItemExpand(it.id);
                                                  }}
                                                  className="p-1.5 rounded-lg bg-slate-50 text-slate-500 hover:bg-slate-100 transition-colors"
                                                  title={isExpanded ? '收起详情' : '查看详情'}
                                                >
                                                  {isExpanded ? (
                                                    <ChevronUp className="w-3.5 h-3.5" />
                                                  ) : (
                                                    <ChevronDown className="w-3.5 h-3.5" />
                                                  )}
                                                </button>
                                              </>
                                            )}
                                          </div>
                                        </div>

                                        {/* 展开的错误详情 */}
                                        <AnimatePresence>
                                          {isExpanded && it.error_message && (
                                            <motion.div
                                              initial={{ height: 0, opacity: 0 }}
                                              animate={{ height: 'auto', opacity: 1 }}
                                              exit={{ height: 0, opacity: 0 }}
                                              className="overflow-hidden"
                                            >
                                              <div className="px-3 py-2 bg-rose-50/50 border-t border-rose-100">
                                                <div className="flex items-start gap-2">
                                                  <AlertCircle className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
                                                  <p className="text-[11px] text-rose-600 font-medium leading-relaxed whitespace-pre-wrap break-all">
                                                    {it.error_message}
                                                  </p>
                                                </div>
                                              </div>
                                            </motion.div>
                                          )}
                                        </AnimatePresence>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
