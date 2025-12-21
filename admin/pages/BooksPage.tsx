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
    <div className="space-y-8">
      {/* 顶部标题栏 */}
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-4xl font-black text-slate-900 tracking-tight mb-2">绘本管理</h2>
          <p className="text-slate-500 font-medium">管理、发布和创作属于孩子们的魔法绘本</p>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 hover:border-slate-300 transition-all active:scale-95 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          刷新数据
        </button>
      </div>

      {/* 数据展示区 */}
      {loading && books.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 space-y-4">
          <div className="w-16 h-16 bg-primary/10 rounded-3xl flex items-center justify-center animate-bounce">
            <BookOpen className="text-primary w-8 h-8" />
          </div>
          <p className="text-slate-400 font-bold">魔法正在加载...</p>
        </div>
      ) : books.length === 0 ? (
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center justify-center py-24 bg-white rounded-[32px] border-2 border-dashed border-slate-200"
        >
          <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-6">
            <BookOpen className="text-slate-300 w-10 h-10" />
          </div>
          <h3 className="text-xl font-bold text-slate-900 mb-2">书架空空如也</h3>
          <p className="text-slate-500 mb-8">开始创作您的第一本魔法绘本吧</p>
          <button className="btn-primary flex items-center gap-2">
            <Plus className="w-5 h-5" />
            立即创建
          </button>
        </motion.div>
      ) : (
        <div className="space-y-4">
          <AnimatePresence mode="popLayout">
            {books.map((book, index) => {
              const status = statusConfigs[book.status || 'draft'];
              const StatusIcon = status.icon;
              
              return (
                <motion.div
                  key={book.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className="group bg-white p-4 rounded-[24px] shadow-magic hover:shadow-magic-hover border border-transparent hover:border-primary/10 transition-all flex items-center gap-6"
                >
                  {/* 封面图 */}
                  <div className="relative w-24 h-24 flex-shrink-0 overflow-hidden rounded-2xl bg-slate-100 shadow-inner">
                    {book.cover_url || book.coverImageUrl ? (
                      <img 
                        src={book.cover_url || book.coverImageUrl} 
                        alt="" 
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-3xl">📖</div>
                    )}
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
                  </div>

                  {/* 核心信息 */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-1">
                      <h3 className="text-lg font-black text-slate-900 truncate group-hover:text-primary transition-colors">
                        {book.title}
                      </h3>
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-black flex items-center gap-1.5 ${status.class}`}>
                        <StatusIcon className="w-3 h-3" />
                        {status.label}
                      </span>
                    </div>
                    
                    <div className="flex items-center gap-4 text-sm font-medium text-slate-500">
                      <div className="flex items-center gap-1.5">
                        <UserIcon className="w-3.5 h-3.5" />
                        {book.child_name || book.childName || '未命名宝贝'}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5" />
                        {book.theme || '通用主题'}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        {book.created_at ? new Date(book.created_at).toLocaleDateString() : '未知时间'}
                      </div>
                    </div>
                  </div>

                  {/* 操作按钮 */}
                  <div className="flex items-center gap-2 pr-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    {book.status !== 'published' && (
                      <button
                        onClick={() => onPublish(book.id)}
                        className="p-3 text-emerald-600 bg-emerald-50 rounded-xl hover:bg-emerald-100 transition-colors"
                        title="发布绘本"
                      >
                        <Send className="w-5 h-5" />
                      </button>
                    )}
                    <button
                      onClick={() => onEdit(book)}
                      className="p-3 text-primary bg-primary/5 rounded-xl hover:bg-primary/10 transition-colors"
                      title="编辑内容"
                    >
                      <Edit3 className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => onDelete(book.id)}
                      className="p-3 text-rose-600 bg-rose-50 rounded-xl hover:bg-rose-100 transition-colors"
                      title="删除绘本"
                    >
                      <Trash2 className="w-5 h-5" />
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
