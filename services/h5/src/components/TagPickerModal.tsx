import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { submitFeedback } from '@yuni-ai/core';
import GlassCard from './GlassCard';
import { cn } from '@/utils/cn';

interface TagPickerModalProps {
  isOpen: boolean;
  bookId: number;
  onClose: () => void;
  onSubmit: () => void;
}

// 喜欢标签（参考：标签选择界面_喜欢选项.png）
const LIKE_TAGS = [
  { emoji: '🦁', label: '喜欢角色' },
  { emoji: '📖', label: '故事有趣' },
  { emoji: '🎨', label: '画面好看' },
  { emoji: '🎵', label: '喜欢音乐' },
  { emoji: '✨', label: '想再看一遍' },
];

// 不喜欢标签（参考：标签选择界面_不喜欢选项.png）
const DISLIKE_TAGS = [
  { emoji: '😴', label: '故事太长了' },
  { emoji: '😕', label: '不太好玩' },
  { emoji: '🔇', label: '跳过' },
];

/**
 * 反馈标签选择弹窗
 */
export default function TagPickerModal({ isOpen, bookId, onClose, onSubmit }: TagPickerModalProps) {
  const [feedbackType, setFeedbackType] = useState<'like' | 'dislike' | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const handleTagToggle = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async () => {
    if (feedbackType === null) return;

    try {
      setSubmitting(true);
      await submitFeedback({
        book_id: bookId,
        is_liked: feedbackType === 'like',
        tags: selectedTags,
      });
      onSubmit();
    } catch (error) {
      console.error('Failed to submit feedback:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setFeedbackType(null);
    setSelectedTags([]);
    onClose();
  };

  const tags = feedbackType === 'like' ? LIKE_TAGS : DISLIKE_TAGS;
  const showTags = feedbackType !== null;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* 背景遮罩 */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40"
            onClick={handleClose}
          />

          {/* 弹窗内容 */}
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed inset-x-4 bottom-4 z-50 max-w-lg mx-auto"
          >
            <GlassCard gradient className="p-6 relative">
              {/* 关闭按钮 */}
              <button
                onClick={handleClose}
                className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/50 flex items-center justify-center active:scale-95 transition-transform"
              >
                <X size={18} />
              </button>

              {/* 第一步：选择喜欢/不喜欢 */}
              {!showTags && (
                <div>
                  <h2 className="text-xl font-bold text-center mb-2 text-gray-800">
                    你喜欢这个故事吗？
                  </h2>
                  <p className="text-sm text-center text-gray-600 mb-6">
                    请告诉我们你的想法 😊
                  </p>

                  <div className="flex gap-4">
                    <button
                      onClick={() => setFeedbackType('like')}
                      className="flex-1 bg-gradient-to-r from-pink-400 to-rose-400 text-white py-4 px-6 rounded-2xl flex items-center justify-center gap-2 active:scale-95 transition-all shadow-soft"
                    >
                      <span className="text-2xl">❤️</span>
                      <span className="font-medium">喜欢</span>
                    </button>
                    <button
                      onClick={() => setFeedbackType('dislike')}
                      className="flex-1 bg-gradient-to-r from-gray-400 to-gray-500 text-white py-4 px-6 rounded-2xl flex items-center justify-center gap-2 active:scale-95 transition-all shadow-soft"
                    >
                      <span className="text-2xl">💔</span>
                      <span className="font-medium">不太喜欢</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 第二步：选择标签 */}
              {showTags && (
                <div>
                  <h2 className="text-lg font-bold text-center mb-2 text-gray-800">
                    {feedbackType === 'like' ? '告诉我们你喜欢什么？' : '我们可以做得更好'}
                    {feedbackType === 'like' ? ' 😄' : ' 😊'}
                  </h2>
                  <p className="text-sm text-center text-gray-600 mb-6">
                    {feedbackType === 'like' ? '可以选择多个哦' : '请告诉我们原因'}
                  </p>

                  <div className="space-y-3 mb-6">
                    {tags.map((tag) => (
                      <button
                        key={tag.label}
                        onClick={() => handleTagToggle(tag.label)}
                        className={cn(
                          'w-full py-4 px-6 rounded-2xl flex items-center gap-4 transition-all active:scale-95',
                          selectedTags.includes(tag.label)
                            ? 'bg-gradient-to-r from-purple-400 to-blue-400 text-white shadow-soft'
                            : 'bg-white/50 text-gray-700 hover:bg-white/70'
                        )}
                      >
                        <span
                          className={cn(
                            'text-3xl w-12 h-12 rounded-full flex items-center justify-center',
                            selectedTags.includes(tag.label)
                              ? 'bg-white/30'
                              : 'bg-gradient-to-br from-pink-300 to-purple-300'
                          )}
                        >
                          {tag.emoji}
                        </span>
                        <span className="font-medium text-lg">{tag.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* 提交按钮 */}
                  <div className="flex gap-3">
                    <button
                      onClick={() => setFeedbackType(null)}
                      className="flex-1 bg-white/50 text-gray-700 py-3 px-6 rounded-full font-medium active:scale-95 transition-all"
                    >
                      返回
                    </button>
                    <button
                      onClick={handleSubmit}
                      disabled={submitting}
                      className="flex-2 bg-gradient-to-r from-orange-400 to-pink-400 text-white py-3 px-8 rounded-full font-medium active:scale-95 transition-all disabled:opacity-50 shadow-soft flex items-center justify-center gap-2"
                    >
                      {submitting ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                          <span>提交中...</span>
                        </>
                      ) : (
                        <>
                          <span className="text-xl">🎉</span>
                          <span>完成</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </GlassCard>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

