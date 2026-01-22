import React, { useState } from 'react';
import { Book, ApiClient, exportBooks, exportBook } from '../src/core.ts';
import { useToastContext } from '../src/components/Toast';
import { useConfirm } from '../src/components/ConfirmDialog';
import {
  RefreshCw,
  Plus,
  BookOpen,
  Trash2,
  Edit3,
  Send,
  MoreVertical,
  Clock,
  User as UserIcon,
  Tag,
  Download,
  Check,
  Wand2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface BooksPageProps {
  books: Book[];
  loading?: boolean;
  adminApi: ApiClient;
  onRefresh: () => void;
  onPublish: (bookId: number) => void;
  onDelete: (bookId: number) => void;
  onBatchDelete?: (bookIds: number[]) => void;
  onBatchPublish?: (bookIds: number[]) => void;
  onBatchCheckFix?: (bookIds: number[]) => void;
  onEdit: (book: Book) => void;
}

// 状态配置
const statusConfigs: Record<string, { label: string; class: string; icon: any }> = {
  draft: { 
    label: '草稿', 
    class: 'bg-slate-100 text-slate-600',
    icon: Edit3 
  },
  reviewing: { 
    label: '审核中', 
    class: 'bg-amber-100 text-amber-700',
    icon: Clock 
  },
  published: { 
    label: '已发布', 
    class: 'bg-emerald-100 text-emerald-700',
    icon: Send 
  },
  archived: { 
    label: '已归档', 
    class: 'bg-rose-100 text-rose-600',
    icon: Trash2 
  },
};

export function BooksPage({ books, loading, adminApi, onRefresh, onPublish, onDelete, onBatchDelete, onBatchPublish, onBatchCheckFix, onEdit }: BooksPageProps) {
  const toast = useToastContext();
  const confirm = useConfirm();
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [fixing, setFixing] = useState(false);

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === books.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(books.map(b => b.id));
    }
  };

  const handleBatchDelete = async () => {
    if (selectedIds.length === 0 || !onBatchDelete) return;
    const confirmed = await confirm({ message: `确定要删除选中的 ${selectedIds.length} 本绘本吗？此操作不可撤销。`, confirmType: 'danger' });
    if (!confirmed) return;

    setDeleting(true);
    try {
      await onBatchDelete(selectedIds);
      setSelectedIds([]);
    } catch (error) {
      console.error('批量删除失败:', error);
      toast.addToast('error', '批量删除失败');
    } finally {
      setDeleting(false);
    }
  };

  const handleBatchPublish = async () => {
    if (selectedIds.length === 0 || !onBatchPublish) return;
    const confirmed = await confirm({ message: `确定要发布选中的 ${selectedIds.length} 本绘本吗？`, confirmType: 'danger' });
    if (!confirmed) return;

    setPublishing(true);
    try {
      await onBatchPublish(selectedIds);
      setSelectedIds([]);
    } catch (error) {
      console.error('批量发布失败:', error);
      toast.addToast('error', '批量发布失败');
    } finally {
      setPublishing(false);
    }
  };

  const handleBatchCheckFix = async () => {
    if (selectedIds.length === 0 || !onBatchCheckFix) return;
    const confirmed = await confirm({ message: `确定要对选中的 ${selectedIds.length} 本绘本执行一键修复吗？这会检查并尝试补全缺失的资源。`, confirmType: 'danger' });
    if (!confirmed) return;

    setFixing(true);
    try {
      await onBatchCheckFix(selectedIds);
      setSelectedIds([]);
    } catch (error) {
      console.error('批量修复失败:', error);
      toast.addToast('error', '批量修复失败');
    } finally {
      setFixing(false);
    }
  };

  const handleExport = async () => {
    if (selectedIds.length === 0) return;
    setExporting(true);
    try {
      let blob: Blob;
      let filename = 'magic_books_export.zip';
      
      if (selectedIds.length === 1) {
        const book = books.find(b => b.id === selectedIds[0]);
        blob = await exportBook(adminApi, selectedIds[0]);
        filename = `book_${book?.title || selectedIds[0]}.zip`;
      } else {
        blob = await exportBooks(adminApi, selectedIds);
      }

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('导出失败:', error);
      toast.addToast('error', '导出失败');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 顶部标题栏 & 工具栏 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">绘本列表</h2>
          <p className="text-sm text-slate-500 mt-1">管理所有绘本、生成任务及发布状态</p>
        </div>

        <div className="flex items-center gap-2">
          {books.length > 0 && (
            <button
              onClick={toggleSelectAll}
              className={cn(
                "btn-ghost text-xs border border-slate-200 bg-white",
                selectedIds.length === books.length && "bg-slate-100 text-slate-900"
              )}
            >
              <div className={cn(
                "w-4 h-4 rounded border transition-colors flex items-center justify-center mr-1",
                selectedIds.length === books.length ? "bg-primary border-primary" : "border-slate-300 bg-white"
              )}>
                {selectedIds.length === books.length && <Check className="w-3 h-3 text-white" />}
              </div>
              全选 ({books.length})
            </button>
          )}

          <div className="w-px h-6 bg-slate-200 mx-1 hidden md:block" />

          <button
            onClick={onRefresh}
            disabled={loading}
            className="btn-ghost bg-white border border-slate-200 shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {/* 批量操作栏 (仅当有选中时显示) */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="sticky top-4 z-20 flex items-center justify-between bg-slate-900 text-white p-3 rounded-lg shadow-xl shadow-slate-900/10"
          >
            <div className="flex items-center gap-3">
              <span className="bg-white/10 px-2 py-1 rounded text-xs font-bold text-white/90">
                已选 {selectedIds.length} 项
              </span>
              <div className="h-4 w-px bg-white/20" />
              <span className="text-xs text-slate-400">批量操作:</span>
            </div>

            <div className="flex items-center gap-2">
               <button
                onClick={handleBatchPublish}
                disabled={publishing}
                className="px-3 py-1.5 rounded text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition-colors flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                发布
              </button>

              <button
                onClick={handleBatchCheckFix}
                disabled={fixing}
                className="px-3 py-1.5 rounded text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white transition-colors flex items-center gap-1.5"
              >
                <Wand2 className="w-3.5 h-3.5" />
                修复
              </button>

              <button
                onClick={handleExport}
                disabled={exporting}
                className="px-3 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                导出
              </button>
              
              <div className="h-4 w-px bg-white/20 mx-1" />

              <button
                onClick={handleBatchDelete}
                disabled={deleting}
                className="px-3 py-1.5 rounded text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white transition-colors flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                删除
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 数据展示区 */}
      {loading && books.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="w-12 h-12 border-4 border-slate-100 border-t-primary rounded-full animate-spin" />
          <p className="mt-4 text-sm text-slate-400 font-medium">加载数据中...</p>
        </div>
      ) : books.length === 0 ? (
        <motion.div 
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center justify-center py-20 bg-white rounded-lg border border-slate-200 border-dashed"
        >
          <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4 border border-slate-100">
            <BookOpen className="text-slate-300 w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 mb-2">暂无绘本</h3>
          <p className="text-slate-500 text-sm mb-6">还没有任何绘本数据，创建一个试试？</p>
          <button className="btn-primary">
            <Plus className="w-4 h-4" />
            创建第一本绘本
          </button>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
          <AnimatePresence mode="popLayout">
            {books.map((book, index) => {
              const status = statusConfigs[book.status || 'draft'];
              const StatusIcon = status.icon;
              const isSelected = selectedIds.includes(book.id);
              
              return (
                <motion.div
                  key={book.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.02 }}
                  className={cn(
                    "group relative flex flex-col bg-white rounded-md border transition-all duration-200 overflow-hidden",
                    isSelected 
                      ? "border-primary ring-1 ring-primary shadow-md z-10" 
                      : "border-slate-200 hover:border-slate-300 hover:shadow-lg"
                  )}
                >
                  {/* 卡片头部：封面与状态 */}
                  <div className="relative aspect-[16/9] overflow-hidden bg-slate-100 border-b border-slate-100">
                     {/* 多选框 */}
                     <div 
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelect(book.id);
                      }}
                      className={cn(
                        "absolute top-2 right-2 z-20 w-5 h-5 rounded border shadow-sm flex items-center justify-center cursor-pointer transition-all",
                        isSelected 
                          ? "bg-primary border-primary" 
                          : "bg-white/90 border-slate-300 opacity-0 group-hover:opacity-100"
                      )}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                    </div>

                    {book.cover_url || book.coverImageUrl ? (
                      <img 
                        src={book.cover_url || book.coverImageUrl} 
                        alt="" 
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-300 bg-slate-50">
                        <BookOpen className="w-8 h-8 opacity-20" />
                      </div>
                    )}
                    
                    <div className="absolute bottom-2 left-2 right-2 flex justify-between items-end">
                      <span className={cn(
                        "px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shadow-sm flex items-center gap-1",
                        status.class,
                        "bg-white/95 backdrop-blur-sm border border-slate-100" // 统一使用白色背景+彩色文字
                      )}>
                        <div className={`w-1.5 h-1.5 rounded-full ${status.class.replace('bg-', 'bg-').replace('text-', 'bg-').split(' ')[1].replace('text-', 'bg-')}`} />
                        {status.label}
                      </span>
                    </div>
                  </div>

                  {/* 内容区域 */}
                  <div className="p-3 flex-1 flex flex-col">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <h3 className="text-sm font-bold text-slate-900 line-clamp-1 group-hover:text-primary transition-colors" title={book.title}>
                        {book.title || '未命名绘本'}
                      </h3>
                    </div>

                    {/* 元数据网格 */}
                    <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-500 mb-3">
                      <div className="flex items-center gap-1.5 bg-slate-50 p-1.5 rounded border border-slate-100">
                        <UserIcon className="w-3 h-3 text-slate-400" />
                        <span className="truncate">{book.child_name || book.childName || '-'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 bg-slate-50 p-1.5 rounded border border-slate-100">
                        <Tag className="w-3 h-3 text-slate-400" />
                        <span className="truncate">{book.theme || '-'}</span>
                      </div>
                    </div>

                    <div className="mt-auto flex items-center justify-between pt-3 border-t border-slate-50">
                      <span className="text-[10px] text-slate-400 font-mono">
                        {book.created_at ? new Date(book.created_at).toLocaleDateString() : '-'}
                      </span>
                      
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                         {book.status !== 'published' && (
                          <button
                            onClick={() => onPublish(book.id)}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded transition-colors"
                            title="发布"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => onEdit(book)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          title="编辑"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onDelete(book.id)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded transition-colors"
                          title="删除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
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
