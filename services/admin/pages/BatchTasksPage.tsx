/**
 * 批任务管理页面
 * 支持批量生成角色形象/批量生成随机绘本，并查看执行进度
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ApiClient,
  BatchTask,
  BatchTaskDetailResponse,
  BatchTaskItem,
  Tag,
  CharacterProfile,
  createBatchTask,
  getBatchTask,
  listBatchTasks,
  listTags,
  listCharacters,
  resumeBatchTask,
  cancelBatchTask,
  deleteBatchTask,
  retryBatchTaskItem,
  skipBatchTaskItem,
} from '../src/core.ts';
import { useToastContext } from '../src/components/Toast';
import { useConfirm } from '../src/components/ConfirmDialog';
import {
  RefreshCw,
  Layers,
  Clock,
  CheckCircle2,
  XCircle,
  Pause,
  Sparkles,
  Users,
  BookOpen,
  ChevronRight,
  Palette,
  Play,
  Trash2,
  AlertCircle,
  RotateCcw,
  SkipForward,
  Copy,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

interface BatchTasksPageProps {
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
};

function progressText(t: BatchTask) {
  const done = Math.min(t.current_index, t.total_items || 0);
  const total = t.total_items || 0;
  return `${done}/${total}`;
}

function percent(t: BatchTask) {
  if (!t.total_items) return 0;
  return Math.min(100, Math.max(0, (t.current_index / t.total_items) * 100));
}

export function BatchTasksPage({ adminApi, onViewBook }: BatchTasksPageProps) {
  const toast = useToastContext();
  const confirm = useConfirm();
  const [tab, setTab] = useState<'list' | 'create'>('list');
  const [loading, setLoading] = useState(false);
  const [tasks, setTasks] = useState<BatchTask[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<BatchTaskDetailResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [expandedItemId, setExpandedItemId] = useState<number | null>(null);
  const [operatingItemId, setOperatingItemId] = useState<number | null>(null);
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);
  const [availableCharacters, setAvailableCharacters] = useState<CharacterProfile[]>([]);
  const [selectedCharIds, setSelectedCharIds] = useState<number[]>([]);

  // 创建 - 角色批任务表单
  const [charTheme, setCharTheme] = useState('');
  const [charType, setCharType] = useState<'animal' | 'human' | 'fantasy' | 'robot' | ''>('');
  const [charArtStyle, setCharArtStyle] = useState('');
  const [charCount, setCharCount] = useState(10);

  // 创建 - 绘本批任务表单（固定参数 + 随机主题）
  const [bookCount, setBookCount] = useState(5);
  const [themePrompt, setThemePrompt] = useState('适合 3-6 岁的温暖冒险主题');
  const [bookAge, setBookAge] = useState('3-6');
  const [bookArtStyle, setBookArtStyle] = useState('温暖水彩风');
  const [bookPageCount, setBookPageCount] = useState<'5' | '8' | '10' | '12'>('8');

  const artStyleTags = availableTags.filter((t) => t.category === 'art_style');

  const filterOptions = useMemo(
    () => [
      { value: '', label: '全部' },
      { value: 'pending', label: '等待中' },
      { value: 'running', label: '执行中' },
      { value: 'completed', label: '已完成' },
      { value: 'failed', label: '失败' },
      { value: 'cancelled', label: '已取消' },
    ],
    []
  );

  const typeOptions = useMemo(
    () => [
      { value: '', label: '全部类型' },
      { value: 'characters', label: '角色批任务' },
      { value: 'books', label: '绘本批任务' },
    ],
    []
  );

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await listBatchTasks(adminApi, {
        page: 1,
        page_size: 50,
        status: statusFilter || undefined,
        type: typeFilter || undefined,
      });
      setTasks(resp.tasks || []);
    } catch (e) {
      console.error('加载批任务失败:', e);
    } finally {
      setLoading(false);
    }
  }, [adminApi, statusFilter, typeFilter]);

  const loadDetail = useCallback(
    async (id: number) => {
      try {
        const d = await getBatchTask(adminApi, id);
        setDetail(d);
      } catch (e) {
        console.error('加载批任务详情失败:', e);
      }
    },
    [adminApi]
  );

  const loadTags = useCallback(async () => {
    try {
      const resp = await listTags(adminApi);
      setAvailableTags(resp.tags || []);

      // 设置初始值
      if (resp.tags.length > 0) {
        const firstArt = resp.tags.find((t) => t.category === 'art_style');
        if (firstArt) {
          if (!charArtStyle) setCharArtStyle(firstArt.name);
          if (!bookArtStyle) setBookArtStyle(firstArt.name);
        }
      }
    } catch (e) {
      console.error('加载标签失败:', e);
    }
  }, [adminApi, charArtStyle, bookArtStyle]);

  const loadCharacters = useCallback(async () => {
    try {
      const resp = await listCharacters(adminApi, { page: 1, page_size: 100 });
      setAvailableCharacters(resp.characters || []);
    } catch (e) {
      console.error('加载角色失败:', e);
    }
  }, [adminApi]);

  const handleResume = async (id: number) => {
    try {
      await resumeBatchTask(adminApi, id);
      await loadTasks();
      if (selectedId === id) await loadDetail(id);
    } catch (e) {
      console.error('恢复任务失败:', e);
      toast.addToast('error', '恢复失败');
    }
  };

  const handleCancel = async (id: number) => {
    try {
      await cancelBatchTask(adminApi, id);
      await loadTasks();
      if (selectedId === id) await loadDetail(id);
    } catch (e) {
      console.error('取消任务失败:', e);
      toast.addToast('error', '取消失败');
    }
  };

  const handleDelete = async (id: number) => {
    const confirmed = await confirm({ message: '确定要删除这个批任务及其所有子项记录吗？', confirmType: 'danger' });
    if (!confirmed) return;
    try {
      await deleteBatchTask(adminApi, id);
      if (selectedId === id) setSelectedId(null);
      await loadTasks();
    } catch (e) {
      console.error('删除任务失败:', e);
      toast.addToast('error', '删除失败');
    }
  };

  // 重试单个子项
  const handleRetryItem = async (batchTaskId: number, itemId: number) => {
    setOperatingItemId(itemId);
    try {
      await retryBatchTaskItem(adminApi, batchTaskId, itemId);
      await loadDetail(batchTaskId);
      await loadTasks();
    } catch (e) {
      console.error('重试子项失败:', e);
      toast.addToast('error', '重试失败');
    } finally {
      setOperatingItemId(null);
    }
  };

  // 跳过失败子项
  const handleSkipItem = async (batchTaskId: number, itemId: number) => {
    const confirmed = await confirm({ message: '确定要跳过这个失败的子项吗？跳过后不会再重试。', confirmType: 'danger' });
    if (!confirmed) return;
    setOperatingItemId(itemId);
    try {
      await skipBatchTaskItem(adminApi, batchTaskId, itemId);
      await loadDetail(batchTaskId);
      await loadTasks();
    } catch (e) {
      console.error('跳过子项失败:', e);
      toast.addToast('error', '跳过失败');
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
    loadTags();
    loadCharacters();
  }, [loadTasks, loadTags, loadCharacters]);

  // 自动刷新：有进行中的批任务时刷新
  useEffect(() => {
    const hasRunning = tasks.some((t) => t.status === 'running' || t.status === 'pending');
    if (!hasRunning) return;
    const timer = setInterval(loadTasks, 3000);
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

  const handleCreateCharacters = async () => {
    if (!charTheme.trim()) {
      toast.addToast('warning', '请填写主题');
      return;
    }
    try {
      await createBatchTask(adminApi, {
        type: 'characters',
        config: {
          theme: charTheme.trim(),
          character_type: charType || undefined,
          art_style: charArtStyle || undefined,
          count: Math.max(1, Math.min(50, charCount || 10)),
        },
      });
      setTab('list');
      await loadTasks();
    } catch (e) {
      console.error('创建角色批任务失败:', e);
      toast.addToast('error', '创建失败');
    }
  };

  const handleCreateBooks = async () => {
    try {
      await createBatchTask(adminApi, {
        type: 'books',
        config: {
          count: Math.max(1, Math.min(50, bookCount || 5)),
          theme_prompt: themePrompt || undefined,
          character_ids: selectedCharIds.length > 0 ? selectedCharIds : undefined,
          base_request: {
            age: bookAge || undefined,
            art_style: bookArtStyle || undefined,
            page_count: bookPageCount || undefined,
          },
        },
      });
      setTab('list');
      await loadTasks();
    } catch (e) {
      console.error('创建绘本批任务失败:', e);
      toast.addToast('error', '创建失败');
    }
  };

  const selectedTask = detail?.task || tasks.find((t) => t.id === selectedId) || null;
  const selectedItems: BatchTaskItem[] = detail?.items || [];

  return (
    <div className="space-y-4">
      {/* 顶部栏 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-md border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">批任务</h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            批量生成角色形象 / 批量生成随机绘本（顺序执行）
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-50 border border-slate-200 rounded-md overflow-hidden p-0.5">
            <button
              onClick={() => setTab('list')}
              className={`px-3 py-1.5 text-xs font-bold rounded-sm transition-all ${
                tab === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              列表
            </button>
            <button
              onClick={() => setTab('create')}
              className={`px-3 py-1.5 text-xs font-bold rounded-sm transition-all ${
                tab === 'create' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              创建
            </button>
          </div>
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

      {tab === 'create' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* 角色批任务 */}
          <div className="bg-white rounded-md border border-slate-200 shadow-sm p-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-md bg-primary/5 border border-primary/10 flex items-center justify-center">
                <Users className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">批量生成角色形象</h3>
                <p className="text-xs text-slate-500">AI 自动推荐多个角色，然后逐个生成参考图</p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-600 mb-1.5 block">主题</label>
                <input
                  value={charTheme}
                  onChange={(e) => setCharTheme(e.target.value)}
                  placeholder="例如：森林里的动物朋友"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-600 mb-1.5 block">角色类型</label>
                  <select
                    value={charType}
                    onChange={(e) => setCharType(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none"
                  >
                    <option value="">不限</option>
                    <option value="animal">动物</option>
                    <option value="human">小朋友</option>
                    <option value="fantasy">奇幻</option>
                    <option value="robot">机器人</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 mb-1.5 block">数量</label>
                  <input
                    type="number"
                    value={charCount}
                    onChange={(e) => setCharCount(parseInt(e.target.value || '10', 10))}
                    min={1}
                    max={50}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 mb-1.5 flex items-center gap-1">
                  <Palette className="w-3.5 h-3.5" /> 画风偏好
                </label>
                <div className="flex flex-wrap gap-2">
                  {artStyleTags.map((tag) => (
                    <button
                      key={tag.id}
                      onClick={() => setCharArtStyle(tag.name)}
                      className={`px-2.5 py-1.5 rounded-md border text-xs font-bold transition-all ${
                        charArtStyle === tag.name
                          ? 'bg-primary text-white border-primary shadow-sm'
                          : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700'
                      }`}
                    >
                      {tag.name}
                    </button>
                  ))}
                  {artStyleTags.length === 0 && (
                    <p className="text-xs text-slate-400 py-1">暂无画风标签</p>
                  )}
                </div>
              </div>

              <div className="pt-2">
                <button onClick={handleCreateCharacters} className="btn-primary w-full py-2.5 text-sm">
                  创建角色批任务
                </button>
              </div>
            </div>
          </div>

          {/* 绘本批任务 */}
          <div className="bg-white rounded-md border border-slate-200 shadow-sm p-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-md bg-primary/5 border border-primary/10 flex items-center justify-center">
                <BookOpen className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">批量生成随机绘本</h3>
                <p className="text-xs text-slate-500">固定生成参数，AI 先生成主题列表，再逐本生成</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-600 mb-1.5 block">数量</label>
                  <input
                    type="number"
                    value={bookCount}
                    onChange={(e) => setBookCount(parseInt(e.target.value || '5', 10))}
                    min={1}
                    max={50}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 mb-1.5 block">页数</label>
                  <select
                    value={bookPageCount}
                    onChange={(e) => setBookPageCount(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none"
                  >
                    <option value="5">5</option>
                    <option value="8">8</option>
                    <option value="10">10</option>
                    <option value="12">12</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 mb-1.5 block">主题生成提示词</label>
                <textarea
                  value={themePrompt}
                  onChange={(e) => setThemePrompt(e.target.value)}
                  rows={3}
                  placeholder="例如：适合 3-6 岁的温暖冒险主题，包含友情与勇气"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-600 mb-1.5 block">年龄段（可选）</label>
                  <input
                    value={bookAge}
                    onChange={(e) => setBookAge(e.target.value)}
                    placeholder="例如：3-6"
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 mb-1.5 flex items-center gap-1">
                    <Palette className="w-3.5 h-3.5" /> 画风偏好
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {artStyleTags.map((tag) => (
                      <button
                        key={tag.id}
                        onClick={() => setBookArtStyle(tag.name)}
                        className={`px-2.5 py-1.5 rounded-md border text-xs font-bold transition-all ${
                          bookArtStyle === tag.name
                            ? 'bg-primary text-white border-primary shadow-sm'
                            : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700'
                        }`}
                      >
                        {tag.name}
                      </button>
                    ))}
                    {artStyleTags.length === 0 && (
                      <p className="text-xs text-slate-400 py-1">暂无画风标签</p>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 mb-1.5 flex items-center justify-between">
                  <span>选择角色（可选，每个绘本随机选 1-3 个）</span>
                  <span className="text-primary">{selectedCharIds.length} 已选</span>
                </label>
                <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2 border border-slate-200 bg-slate-50 rounded-md">
                  {availableCharacters.map((char) => (
                    <button
                      key={char.id}
                      onClick={() => {
                        setSelectedCharIds((prev) =>
                          prev.includes(char.id) ? prev.filter((id) => id !== char.id) : [...prev, char.id]
                        );
                      }}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-bold transition-all ${
                        selectedCharIds.includes(char.id)
                          ? 'bg-white border-primary text-primary shadow-sm ring-1 ring-primary/10'
                          : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                      }`}
                    >
                      <img
                        src={char.image_url}
                        alt={char.name}
                        className="w-4 h-4 rounded-full object-cover"
                      />
                      <span>{char.name}</span>
                    </button>
                  ))}
                  {availableCharacters.length === 0 && (
                    <p className="text-xs text-slate-400 w-full text-center py-2">暂无可用角色</p>
                  )}
                </div>
              </div>

              <div className="pt-2">
                <button onClick={handleCreateBooks} className="btn-primary w-full py-2.5 text-sm">
                  创建绘本批任务
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="max-w-5xl mx-auto space-y-4">
          {/* 过滤栏 */}
          <div className="flex flex-wrap items-center gap-3 bg-white p-3 rounded-md border border-slate-200 shadow-sm">
            <div className="flex items-center gap-2 px-2">
              <Layers className="w-4 h-4 text-slate-400" />
              <span className="text-xs font-bold text-slate-500">筛选</span>
            </div>
            <div className="h-4 w-px bg-slate-200" />
            <div className="relative">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="appearance-none pl-3 pr-8 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary transition-all cursor-pointer hover:bg-slate-100"
              >
                {typeOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
            </div>
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="appearance-none pl-3 pr-8 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary transition-all cursor-pointer hover:bg-slate-100"
              >
                {filterOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
            </div>
            <div className="flex-1" />
            {selectedId && (
              <button onClick={() => setSelectedId(null)} className="btn-ghost px-3 py-1.5 text-xs bg-slate-50 border border-slate-200">
                收起所有
              </button>
            )}
          </div>

          {/* 列表 */}
          {loading && tasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-3">
              <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin" />
              <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">加载中</p>
            </div>
          ) : tasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 bg-white rounded-md border border-slate-200 border-dashed">
              <div className="w-12 h-12 bg-slate-50 rounded-lg flex items-center justify-center mb-3 border border-slate-100">
                <Layers className="text-slate-300 w-10 h-10 mb-3" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">暂无批任务</h3>
              <p className="text-xs text-slate-500 mt-1">点击上方“创建”开始批量生成</p>
            </div>
          ) : (
            <div className="space-y-3">
              <AnimatePresence mode="popLayout">
                {tasks.map((t, idx) => {
                  const status = statusConfigs[t.status] || statusConfigs.pending;
                  const Icon = status.icon;
                  const isActive = selectedId === t.id;
                  const typeLabel = t.type === 'characters' ? '角色批任务' : '绘本批任务';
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
                        className={`group w-full text-left p-4 rounded-md border transition-all hover:bg-slate-50 ${
                          isActive 
                            ? 'bg-white border-primary shadow-md ring-1 ring-primary/10' 
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start gap-4">
                          <div className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 border ${status.bgClass}`}>
                            <Icon className={`w-5 h-5 ${status.class} ${t.status === 'running' ? 'animate-pulse' : ''}`} />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1.5">
                              <h3 className="text-sm font-bold text-slate-900 truncate">
                                {typeLabel} #{t.id}
                              </h3>
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border ${status.bgClass} ${status.class}`}>
                                {status.label}
                              </span>
                            </div>

                            <div className="flex items-center gap-3 text-xs text-slate-500 mb-2">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold">进度:</span>
                                <span className="font-mono">{progressText(t)}</span>
                              </div>
                              <span className="w-px h-3 bg-slate-200" />
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-emerald-600">成功:</span>
                                <span className="font-mono">{t.success_count}</span>
                              </div>
                              <span className="w-px h-3 bg-slate-200" />
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-rose-500">失败:</span>
                                <span className="font-mono">{t.failed_count}</span>
                              </div>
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

                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-[10px] text-slate-400">
                                <Clock className="w-3 h-3" />
                                <span>{new Date(t.created_at).toLocaleString()}</span>
                              </div>
                              <div className="flex items-center gap-1 text-slate-400 group-hover:text-primary transition-colors">
                                <span className="text-[10px] font-bold">
                                  {isActive ? '收起详情' : '查看详情'}
                                </span>
                                <ChevronRight className={`w-3 h-3 transition-transform ${isActive ? 'rotate-90' : ''}`} />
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
                            <div className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-4 shadow-inner">
                              {/* 操作按钮 */}
                              <div className="flex flex-wrap gap-2 pb-4 border-b border-slate-200">
                                {(t.status === 'failed' || t.status === 'cancelled') && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleResume(t.id);
                                    }}
                                    className="btn-primary py-1.5 px-3 text-xs flex items-center gap-1.5"
                                  >
                                    <Play className="w-3.5 h-3.5" />
                                    继续执行
                                  </button>
                                )}
                                {t.status === 'running' && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCancel(t.id);
                                    }}
                                    className="px-3 py-1.5 rounded-md bg-amber-100 text-amber-700 hover:bg-amber-200 text-xs font-bold flex items-center gap-1.5 transition-colors border border-amber-200"
                                  >
                                    <Pause className="w-3.5 h-3.5" />
                                    暂停执行
                                  </button>
                                )}
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    loadDetail(t.id);
                                  }}
                                  className="px-3 py-1.5 rounded-md bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-bold flex items-center gap-1.5 transition-colors"
                                >
                                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                                  刷新状态
                                </button>
                                <div className="flex-1" />
                                {(t.status === 'completed' || t.status === 'failed' || t.status === 'cancelled') && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDelete(t.id);
                                    }}
                                    className="px-3 py-1.5 rounded-md bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-bold flex items-center gap-1.5 transition-colors border border-rose-100"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    删除记录
                                  </button>
                                )}
                              </div>

                              {/* 错误信息 */}
                              {t.error_message && (
                                <div className="p-3 rounded-md bg-rose-50 border border-rose-100 flex items-start gap-2">
                                  <AlertCircle className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
                                  <div className="flex-1">
                                    <span className="text-xs font-bold text-rose-700 block mb-1">执行错误</span>
                                    <p className="text-xs text-rose-600 leading-relaxed font-mono">
                                      {t.error_message}
                                    </p>
                                  </div>
                                </div>
                              )}

                              {/* 子项列表 */}
                              <div className="space-y-3">
                                <h4 className="text-xs font-black text-slate-500 uppercase tracking-widest">任务子项详情</h4>
                                {selectedItems.length === 0 ? (
                                  <div className="text-center py-8 border-2 border-dashed border-slate-200 rounded-md">
                                    <p className="text-xs text-slate-400 font-medium">暂无子项数据</p>
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-1 gap-2">
                                    {selectedItems.map((it) => {
                                      const isExpanded = expandedItemId === it.id;
                                      const isOperating = operatingItemId === it.id;
                                      const isFailed = it.status === 'failed';
                                      const isSkipped = it.status === 'skipped';

                                      return (
                                        <div
                                          key={it.id}
                                          className={`rounded-md border bg-white shadow-sm overflow-hidden transition-all ${
                                            isFailed ? 'border-rose-200 ring-1 ring-rose-100' :
                                            isSkipped ? 'border-amber-200' : 'border-slate-200'
                                          }`}
                                        >
                                          {/* 主行 */}
                                          <div className="flex items-center justify-between px-3 py-2.5">
                                            <div className="min-w-0 flex-1 flex items-center gap-3">
                                              <span className="text-xs font-mono font-bold text-slate-400 w-8">
                                                #{it.item_index + 1}
                                              </span>
                                              
                                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border ${
                                                it.status === 'completed' ? 'bg-emerald-50 border-emerald-100 text-emerald-600' :
                                                it.status === 'failed' ? 'bg-rose-50 border-rose-100 text-rose-600' :
                                                it.status === 'running' ? 'bg-blue-50 border-blue-100 text-blue-600' :
                                                it.status === 'skipped' ? 'bg-amber-50 border-amber-100 text-amber-600' :
                                                'bg-slate-50 border-slate-100 text-slate-500'
                                              }`}>
                                                {it.status === 'completed' ? 'Success' :
                                                 it.status === 'failed' ? 'Failed' :
                                                 it.status === 'running' ? 'Running' :
                                                 it.status === 'skipped' ? 'Skipped' : 'Pending'}
                                              </span>

                                              {/* 错误预览 */}
                                              {it.error_message && !isExpanded && (
                                                <p className="text-xs text-rose-500 truncate max-w-[200px] md:max-w-md">
                                                  {it.error_message}
                                                </p>
                                              )}
                                            </div>

                                            {/* 右侧操作按钮组 */}
                                            <div className="flex items-center gap-2 shrink-0">
                                              {/* 关联实体链接 */}
                                              {it.character_profile_id && (
                                                <span className="hidden md:inline-flex px-2 py-0.5 rounded bg-slate-100 text-[10px] font-medium text-slate-600 border border-slate-200">
                                                  Role #{it.character_profile_id}
                                                </span>
                                              )}
                                              {it.book_id && (
                                                <button
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    onViewBook?.(it.book_id!);
                                                  }}
                                                  className="px-2 py-0.5 rounded bg-primary/5 text-[10px] font-bold text-primary hover:bg-primary/10 transition-colors border border-primary/10 flex items-center gap-1"
                                                >
                                                  <BookOpen className="w-3 h-3" />
                                                  Book #{it.book_id}
                                                </button>
                                              )}

                                              {/* 失败项操作按钮 */}
                                              {isFailed && (
                                                <div className="flex items-center gap-1 border-l border-slate-100 pl-2 ml-1">
                                                  <button
                                                    onClick={(e) => {
                                                      e.stopPropagation();
                                                      handleRetryItem(selectedId!, it.id);
                                                    }}
                                                    disabled={isOperating}
                                                    className="p-1.5 rounded-md bg-white border border-slate-200 text-slate-500 hover:text-primary hover:border-primary/30 transition-colors disabled:opacity-50 shadow-sm"
                                                    title="重试"
                                                  >
                                                    <RotateCcw className={`w-3.5 h-3.5 ${isOperating ? 'animate-spin' : ''}`} />
                                                  </button>
                                                  <button
                                                    onClick={(e) => {
                                                      e.stopPropagation();
                                                      handleSkipItem(selectedId!, it.id);
                                                    }}
                                                    disabled={isOperating}
                                                    className="p-1.5 rounded-md bg-white border border-slate-200 text-slate-500 hover:text-amber-600 hover:border-amber-200 transition-colors disabled:opacity-50 shadow-sm"
                                                    title="跳过"
                                                  >
                                                    <SkipForward className="w-3.5 h-3.5" />
                                                  </button>
                                                </div>
                                              )}

                                              {/* 详情切换 */}
                                              {it.error_message && (
                                                <button
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    toggleItemExpand(it.id);
                                                  }}
                                                  className={`p-1 rounded-md transition-colors ${isExpanded ? 'bg-slate-100 text-slate-900' : 'text-slate-400 hover:text-slate-600'}`}
                                                >
                                                  {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                                </button>
                                              )}
                                            </div>
                                          </div>

                                          {/* 展开的错误详情 */}
                                          <AnimatePresence>
                                            {isExpanded && it.error_message && (
                                              <motion.div
                                                initial={{ height: 0 }}
                                                animate={{ height: 'auto' }}
                                                exit={{ height: 0 }}
                                                className="overflow-hidden"
                                              >
                                                <div className="px-4 py-3 bg-rose-50/50 border-t border-rose-100 flex flex-col gap-2">
                                                  <div className="flex items-start gap-2">
                                                    <AlertCircle className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
                                                    <div className="flex-1 min-w-0">
                                                      <span className="text-xs font-bold text-rose-700 block mb-1">错误详情</span>
                                                      <p className="text-xs text-rose-600 font-mono break-all whitespace-pre-wrap leading-relaxed bg-white/50 p-2 rounded border border-rose-100">
                                                        {it.error_message}
                                                      </p>
                                                    </div>
                                                  </div>
                                                  <div className="flex justify-end">
                                                    <button
                                                      onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleCopyError(it.error_message!);
                                                      }}
                                                      className="text-[10px] font-bold text-slate-500 hover:text-slate-700 flex items-center gap-1"
                                                    >
                                                      <Copy className="w-3 h-3" />
                                                      复制错误信息
                                                    </button>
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
      )}
    </div>
  );
}

