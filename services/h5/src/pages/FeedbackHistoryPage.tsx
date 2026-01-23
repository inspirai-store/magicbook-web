import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Heart, HeartCrack, Calendar } from 'lucide-react';
import { getFeedbackHistory, FeedbackRecord } from '../core.ts';
import GlassCard from '@/components/GlassCard';

/**
 * 反馈历史页面
 */
export default function FeedbackHistoryPage() {
  const navigate = useNavigate();
  const [feedbacks, setFeedbacks] = useState<FeedbackRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadFeedbacks();
  }, []);

  const loadFeedbacks = async () => {
    try {
      setLoading(true);
      const response = await getFeedbackHistory();
      setFeedbacks(response.feedbacks);
    } catch (error) {
      console.error('Failed to load feedbacks:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-dream-gradient pb-20">
      {/* 顶部标题栏 */}
      <div 
        className="sticky top-0 z-10 bg-white/20 backdrop-blur-md border-b border-white/30 px-6 py-4"
        style={{ paddingTop: 'calc(1rem + env(safe-area-inset-top))' }}
      >
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/')}
            className="w-10 h-10 rounded-full bg-white/50 flex items-center justify-center active:scale-95 transition-transform"
          >
            <ArrowLeft size={20} />
          </button>
          <GlassCard gradient className="flex-1 px-6 py-2">
            <h1 className="text-xl font-bold text-center bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              我的反馈
            </h1>
          </GlassCard>
        </div>
      </div>

      {/* 反馈列表 */}
      <div className="px-4 pt-6">
        {loading ? (
          <div className="flex justify-center items-center py-20">
            <div className="w-12 h-12 border-4 border-white/30 border-t-white rounded-full animate-spin"></div>
          </div>
        ) : feedbacks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="text-6xl mb-4">💬</div>
            <p className="text-white/70 text-lg mb-2">还没有反馈记录</p>
            <p className="text-white/50 text-sm">阅读绘本后可以分享你的想法哦！</p>
          </div>
        ) : (
          <div className="space-y-4 max-w-2xl mx-auto">
            {feedbacks.map((feedback, index) => (
              <motion.div
                key={feedback.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.05 }}
              >
                <FeedbackCard feedback={feedback} />
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface FeedbackCardProps {
  feedback: FeedbackRecord;
}

function FeedbackCard({ feedback }: FeedbackCardProps) {
  const date = new Date(feedback.created_at).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <GlassCard gradient className="p-4">
      <div className="flex items-start gap-3 mb-3">
        <div
          className={`w-12 h-12 rounded-full flex items-center justify-center ${
            feedback.is_liked
              ? 'bg-gradient-to-r from-pink-400 to-rose-400'
              : 'bg-gradient-to-r from-gray-400 to-gray-500'
          }`}
        >
          {feedback.is_liked ? (
            <Heart className="text-white fill-white" size={24} />
          ) : (
            <HeartCrack className="text-white" size={24} />
          )}
        </div>
        <div className="flex-1">
          <h3 className="font-bold text-gray-800 mb-1">
            {feedback.is_liked ? '喜欢这个故事' : '还可以更好'}
          </h3>
          <div className="flex items-center gap-1 text-xs text-gray-500">
            <Calendar size={12} />
            <span>{date}</span>
          </div>
        </div>
      </div>

      {/* 标签 */}
      {feedback.tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {feedback.tags.map((tag) => (
            <span
              key={tag}
              className="px-3 py-1 rounded-full bg-white/50 text-xs text-gray-700 font-medium"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
    </GlassCard>
  );
}

