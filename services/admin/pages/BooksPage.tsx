import React, { useState, useRef } from 'react';
import { Book, ApiClient, exportBooks, exportBook, importBooks } from '../src/core.ts';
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
  Upload,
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
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    if (!confirm(`确定要删除选中的 ${selectedIds.length} 本绘本吗？此操作不可撤销。`)) return;
    
    setDeleting(true);
    try {
      await onBatchDelete(selectedIds);
      setSelectedIds([]);
    } catch (error) {
      console.error('批量删除失败:', error);
      alert('批量删除失败');
    } finally {
      setDeleting(false);
    }
  };

  const handleBatchPublish = async () => {
    if (selectedIds.length === 0 || !onBatchPublish) return;
    if (!confirm(`确定要发布选中的 ${selectedIds.length} 本绘本吗？`)) return;
    
    setPublishing(true);
    try {
      await onBatchPublish(selectedIds);
      setSelectedIds([]);
    } catch (error) {
      console.error('批量发布失败:', error);
      alert('批量发布失败');
    } finally {
      setPublishing(false);
    }
  };

  const handleBatchCheckFix = async () => {
    if (selectedIds.length === 0 || !onBatchCheckFix) return;
    if (!confirm(`确定要对选中的 ${selectedIds.length} 本绘本执行一键修复吗？这会检查并尝试补全缺失的资源。`)) return;
    
    setFixing(true);
    try {
      await onBatchCheckFix(selectedIds);
      setSelectedIds([]);
    } catch (error) {
      console.error('批量修复失败:', error);
      alert('批量修复失败');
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
      alert('导出失败');
    } finally {
      setExporting(false);
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    try {
      const resp = await importBooks(adminApi, file);
      alert(resp.message);
      onRefresh();
    } catch (error) {
      console.error('导入失败:', error);
      alert('导入失败');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      {/* 顶部标题栏 */}
      <div className="flex flex-wrap gap-2 justify-between items-center bg-white p-2 md:px-3 md:py-2 rounded-lg border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div>
            <h2 className="text-base font-black text-slate-900 tracking-tight">绘本管理</h2>
            <p className="hidden md:block text-[10px] text-slate-500 font-medium">管理和创作属于孩子们的魔法绘本</p>
          </div>
          
          {books.length > 0 && (
            <button
              onClick={toggleSelectAll}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 hover:text-primary rounded-lg transition-all border border-slate-200 shadow-sm bg-white active:scale-95"
            >
              <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center transition-all ${selectedIds.length === books.length ? 'bg-primary border-primary' : 'border-slate-300'}`}>
                {selectedIds.length === books.length && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
              </div>
              {selectedIds.length === books.length ? '取消全选' : '全选'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          {selectedIds.length > 0 && (
            <div className="flex items-center gap-1.5 p-1 bg-slate-50 rounded-lg border border-slate-200 shadow-sm animate-in fade-in slide-in-from-right-2 duration-300">
              <span className="text-[9px] font-black text-slate-400 px-1 uppercase tracking-wider">批量操作</span>
              
              <button
                onClick={handleBatchPublish}
                disabled={publishing}
                className="btn-ghost flex items-center gap-1 px-2 py-1 text-[10px] text-emerald-600 bg-white border-emerald-100 hover:bg-emerald-50 hover:border-emerald-200 shadow-sm"
              >
                <Send className={`w-3 h-3 ${publishing ? 'animate-pulse' : ''}`} />
                发布 ({selectedIds.length})
              </button>

              <button
                onClick={handleBatchCheckFix}
                disabled={fixing}
                className="btn-ghost flex items-center gap-1 px-2 py-1 text-[10px] text-amber-600 bg-white border-amber-100 hover:bg-amber-50 hover:border-amber-200 shadow-sm"
              >
                <Wand2 className={`w-3 h-3 ${fixing ? 'animate-pulse' : ''}`} />
                修复 ({selectedIds.length})
              </button>

              <button
                onClick={handleExport}
                disabled={exporting}
                className="btn-ghost flex items-center gap-1 px-2 py-1 text-[10px] text-primary bg-white border-primary/10 hover:bg-primary/5 shadow-sm"
              >
                <Download className={`w-3 h-3 ${exporting ? 'animate-pulse' : ''}`} />
                导出 ({selectedIds.length})
              </button>

              <div className="w-px h-4 bg-slate-200 mx-0.5" />

              <button
                onClick={handleBatchDelete}
                disabled={deleting}
                className="btn-ghost flex items-center gap-1 px-2 py-1 text-[10px] text-rose-600 bg-white border-rose-100 hover:bg-rose-50 hover:border-rose-200 shadow-sm"
              >
                <Trash2 className={`w-3 h-3 ${deleting ? 'animate-pulse' : ''}`} />
                删除 ({selectedIds.length})
              </button>
            </div>
          )}

          <div className="w-px h-4 bg-slate-200 mx-1" />

          <button
            onClick={handleImportClick}
            disabled={importing}
            className="btn-ghost flex items-center gap-1 px-2 py-1 text-[10px] text-slate-600 border-slate-200"
          >
            <Upload className={`w-3 h-3 ${importing ? 'animate-pulse' : ''}`} />
            导入
          </button>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            accept=".zip" 
            className="hidden" 
          />

          <button
            onClick={onRefresh}
            disabled={loading}
            className="btn-ghost flex items-center gap-1 px-2 py-1 text-[10px]"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {/* 数据展示区 */}
      {loading && books.length === 0 ? (
// ... (rest remains mostly same, but I need to add checkbox to cards)
        <div className="flex flex-col items-center justify-center py-10 md:py-12 space-y-2">
          <div className="w-8 h-8 md:w-10 md:h-10 bg-primary/5 rounded-lg flex items-center justify-center animate-pulse border border-primary/10">
            <BookOpen className="text-primary w-4 h-4 md:w-5 h-5" />
          </div>
          <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest">魔法正在加载</p>
        </div>
      ) : books.length === 0 ? (
        <motion.div 
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center justify-center py-10 md:py-12 bg-white rounded-lg border border-slate-200 border-dashed"
        >
          <div className="w-10 h-10 bg-slate-50 rounded-lg flex items-center justify-center mb-2 border border-slate-100">
            <BookOpen className="text-slate-300 w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 mb-0.5">书架空空如也</h3>
          <p className="text-slate-500 text-[10px] mb-3">开始创作您的第一本魔法绘本吧</p>
          <button className="btn-primary py-1.5 px-3 text-[10px] flex items-center gap-1">
            <Plus className="w-3 h-3" />
            立即创建
          </button>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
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
                  className={`group magic-card p-2 flex flex-col h-full relative transition-all ${isSelected ? 'ring-2 ring-primary ring-inset bg-primary/5 border-primary/20' : ''}`}
                >
                  <div className="flex items-center gap-2.5 mb-2 relative">
                    {/* 多选框 */}
                    <div 
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelect(book.id);
                      }}
                      className={cn(
                        "absolute top-0.5 right-0.5 z-10 w-5 h-5 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer shadow-sm border",
                        isSelected 
                          ? "bg-primary border-primary scale-100" 
                          : "bg-white border-slate-200 opacity-0 group-hover:opacity-100 scale-75 group-hover:scale-100"
                      )}
                    >
                      {isSelected ? (
                        <Check className="w-3 h-3 text-white stroke-[3]" />
                      ) : (
                        <div className="w-2 h-2 rounded-full bg-slate-300" />
                      )}
                    </div>

                    {/* 封面图 */}
                    <div className="relative w-10 h-10 flex-shrink-0 overflow-hidden rounded-md bg-slate-100 border border-slate-200">
                      {book.cover_url || book.coverImageUrl ? (
                        <img 
                          src={book.cover_url || book.coverImageUrl} 
                          alt="" 
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-lg">📖</div>
                      )}
                    </div>

                    {/* 核心信息 */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <h3 className="text-xs font-black text-slate-900 truncate group-hover:text-primary transition-colors">
                          {book.title}
                        </h3>
                      </div>
                      <span className={`inline-flex px-1 py-0.5 rounded text-[8px] font-black items-center gap-0.5 shrink-0 border ${status.class} border-current/10`}>
                        <StatusIcon className="w-2 h-2" />
                        {status.label}
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-medium text-slate-400 mb-2 border-t border-slate-50 pt-1.5">
                    <div className="flex items-center gap-1">
                      <UserIcon className="w-2.5 h-2.5" />
                      {book.child_name || book.childName || '宝贝'}
                    </div>
                    <div className="flex items-center gap-1">
                      <Tag className="w-2.5 h-2.5" />
                      {book.theme || '主题'}
                    </div>
                    <div className="flex items-center gap-1 ml-auto">
                      <Clock className="w-2.5 h-2.5" />
                      {book.created_at ? new Date(book.created_at).toLocaleDateString() : '-'}
                    </div>
                  </div>

                  {/* 操作按钮 */}
                  <div className="flex items-center gap-1 mt-auto pt-1.5 border-t border-slate-100">
                    {book.status !== 'published' && (
                      <button
                        onClick={() => onPublish(book.id)}
                        className="flex-1 py-1 text-[10px] font-bold text-emerald-600 bg-emerald-50/50 rounded hover:bg-emerald-50 transition-colors border border-emerald-100"
                      >
                        发布
                      </button>
                    )}
                    <button
                      onClick={() => onEdit(book)}
                      className="flex-1 py-1 text-[10px] font-bold text-primary bg-primary/5 rounded hover:bg-primary/10 transition-colors border border-primary/10"
                    >
                      编辑
                    </button>
                    <button
                      onClick={() => onDelete(book.id)}
                      className="p-1 text-rose-600 bg-rose-50/50 rounded hover:bg-rose-50 transition-colors border border-rose-100"
                    >
                      <Trash2 className="w-3 h-3" />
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
