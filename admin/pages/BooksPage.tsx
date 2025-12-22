import React from 'react';
import { Book } from '@yuni-ai/core';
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
  Tag
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface BooksPageProps {
  books: Book[];
  loading?: boolean;
  onRefresh: () => void;
  onPublish: (bookId: number) => void;
  onDelete: (bookId: number) => void;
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

export function BooksPage({ books, loading, onRefresh, onPublish, onDelete, onEdit }: BooksPageProps) {
  return (
    <div className="space-y-3 md:space-y-4">
      {/* 顶部标题栏 */}
      <div className="flex justify-between items-center bg-white p-3 md:px-4 md:py-3 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-lg md:text-xl font-black text-slate-900 tracking-tight">绘本管理</h2>
          <p className="hidden md:block text-xs text-slate-500 font-medium">管理和创作属于孩子们的魔法绘本</p>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          刷新
        </button>
      </div>

      {/* 数据展示区 */}
      {loading && books.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 md:py-16 space-y-3">
          <div className="w-10 h-10 md:w-12 md:h-12 bg-primary/5 rounded-xl flex items-center justify-center animate-pulse border border-primary/10">
            <BookOpen className="text-primary w-5 h-5 md:w-6 md:h-6" />
          </div>
          <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">魔法正在加载</p>
        </div>
      ) : books.length === 0 ? (
        <motion.div 
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center justify-center py-12 md:py-16 bg-white rounded-xl border border-slate-200 border-dashed"
        >
          <div className="w-12 h-12 bg-slate-50 rounded-lg flex items-center justify-center mb-3 border border-slate-100">
            <BookOpen className="text-slate-300 w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-1">书架空空如也</h3>
          <p className="text-slate-500 text-xs mb-4">开始创作您的第一本魔法绘本吧</p>
          <button className="btn-primary py-2 text-xs flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            立即创建
          </button>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 md:gap-4">
          <AnimatePresence mode="popLayout">
            {books.map((book, index) => {
              const status = statusConfigs[book.status || 'draft'];
              const StatusIcon = status.icon;
              
              return (
                <motion.div
                  key={book.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.02 }}
                  className="group magic-card p-3 flex flex-col h-full"
                >
                  <div className="flex items-center gap-3 mb-3">
                    {/* 封面图 */}
                    <div className="relative w-14 h-14 flex-shrink-0 overflow-hidden rounded-lg bg-slate-100 border border-slate-200">
                      {book.cover_url || book.coverImageUrl ? (
                        <img 
                          src={book.cover_url || book.coverImageUrl} 
                          alt="" 
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xl">📖</div>
                      )}
                    </div>

                    {/* 核心信息 */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <h3 className="text-sm font-black text-slate-900 truncate group-hover:text-primary transition-colors">
                          {book.title}
                        </h3>
                      </div>
                      <span className={`inline-flex px-1.5 py-0.5 rounded text-[9px] font-black items-center gap-1 shrink-0 border ${status.class} border-current/10`}>
                        <StatusIcon className="w-2.5 h-2.5" />
                        {status.label}
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-400 mb-3 border-t border-slate-50 pt-2">
                    <div className="flex items-center gap-1.5">
                      <UserIcon className="w-3 h-3" />
                      {book.child_name || book.childName || '宝贝'}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Tag className="w-3 h-3" />
                      {book.theme || '主题'}
                    </div>
                    <div className="flex items-center gap-1.5 ml-auto">
                      <Clock className="w-3 h-3" />
                      {book.created_at ? new Date(book.created_at).toLocaleDateString() : '-'}
                    </div>
                  </div>

                  {/* 操作按钮 */}
                  <div className="flex items-center gap-1.5 mt-auto pt-2 border-t border-slate-100">
                    {book.status !== 'published' && (
                      <button
                        onClick={() => onPublish(book.id)}
                        className="flex-1 py-1.5 text-[11px] font-bold text-emerald-600 bg-emerald-50/50 rounded hover:bg-emerald-50 transition-colors border border-emerald-100"
                      >
                        发布
                      </button>
                    )}
                    <button
                      onClick={() => onEdit(book)}
                      className="flex-1 py-1.5 text-[11px] font-bold text-primary bg-primary/5 rounded hover:bg-primary/10 transition-colors border border-primary/10"
                    >
                      编辑
                    </button>
                    <button
                      onClick={() => onDelete(book.id)}
                      className="p-1.5 text-rose-600 bg-rose-50/50 rounded hover:bg-rose-50 transition-colors border border-rose-100"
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
