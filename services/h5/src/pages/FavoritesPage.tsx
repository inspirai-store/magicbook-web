import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, BookOpen, Trash2 } from 'lucide-react';
import { getFavorites, removeFavorite, Book } from '../core.ts';
import GlassCard from '@/components/GlassCard';

/**
 * 收藏夹页面
 * 参考：收藏页_我的喜欢.png
 */
export default function FavoritesPage() {
  const navigate = useNavigate();
  const [favorites, setFavorites] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadFavorites();
  }, []);

  const loadFavorites = async () => {
    try {
      setLoading(true);
      const response = await getFavorites();
      setFavorites(response.books);
    } catch (error) {
      console.error('Failed to load favorites:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveFavorite = async (bookId: number) => {
    try {
      await removeFavorite(bookId);
      setFavorites((prev) => prev.filter((book) => book.id !== bookId));
    } catch (error) {
      console.error('Failed to remove favorite:', error);
    }
  };

  const handleClearAll = () => {
    if (window.confirm('确定要清空收藏夹吗？')) {
      favorites.forEach((book) => handleRemoveFavorite(book.id));
    }
  };

  return (
    <div 
      className="min-h-screen bg-cover bg-fixed pb-20"
      style={{ backgroundImage: 'url(/images/page-bg-1.png)' }}
    >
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
            <h1 className="text-xl font-bold text-center bg-gradient-to-r from-pink-600 to-rose-600 bg-clip-text text-transparent">
              我的收藏
            </h1>
            <p className="text-xs text-center text-gray-600">My Favorites</p>
          </GlassCard>
        </div>
      </div>

      {/* 收藏列表 */}
      <div className="px-4 pt-6">
        {loading ? (
          <div className="flex justify-center items-center py-20">
            <div className="w-12 h-12 border-4 border-white/30 border-t-white rounded-full animate-spin"></div>
          </div>
        ) : favorites.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="text-6xl mb-4">💝</div>
            <p className="text-white/70 text-lg mb-2">还没有收藏的绘本</p>
            <p className="text-white/50 text-sm">快去精选绘本中发现喜欢的故事吧！</p>
            <button
              onClick={() => navigate('/gallery')}
              className="mt-6 bg-gradient-to-r from-pink-400 to-rose-400 text-white px-6 py-3 rounded-full active:scale-95 transition-all"
            >
              去探索
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 max-w-4xl mx-auto">
              {favorites.map((book, index) => (
                <motion.div
                  key={book.id}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.3, delay: index * 0.05 }}
                >
                  <FavoriteCard
                    book={book}
                    onRemove={handleRemoveFavorite}
                    onRead={() => navigate(`/reader/${book.id}`)}
                  />
                </motion.div>
              ))}
            </div>

            {/* 清空收藏按钮 */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="flex justify-center mt-8"
            >
              <button
                onClick={handleClearAll}
                className="bg-white/50 backdrop-blur-md text-gray-700 px-6 py-3 rounded-full flex items-center gap-2 active:scale-95 transition-all"
              >
                <Trash2 size={18} />
                清空收藏
              </button>
            </motion.div>
          </>
        )}
      </div>
    </div>
  );
}

interface FavoriteCardProps {
  book: Book;
  onRemove: (bookId: number) => void;
  onRead: () => void;
}

function FavoriteCard({ book, onRemove, onRead }: FavoriteCardProps) {
  const [imageError, setImageError] = useState(false);
  const coverUrl = book.cover_url || book.coverImageUrl || '/placeholder-book.png';

  return (
    <GlassCard gradient className="p-3 relative">
      {/* 收藏心形标记 */}
      <div className="absolute top-2 left-2 z-10 w-10 h-10 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 flex items-center justify-center shadow-soft">
        <span className="text-white text-lg">❤️</span>
      </div>

      {/* 封面图 */}
      <div className="aspect-[3/4] rounded-2xl overflow-hidden bg-white/50 mb-3">
        {!imageError ? (
          <img
            src={coverUrl}
            alt={book.title}
            className="w-full h-full object-cover"
            onError={() => setImageError(true)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-5xl">
            📚
          </div>
        )}
      </div>

      {/* 书名 */}
      <h3 className="text-sm font-bold text-gray-800 line-clamp-2 mb-1">
        {book.title}
      </h3>

      {/* 阅读次数（可选） */}
      <div className="flex items-center gap-1 text-xs text-gray-600 mb-3">
        <BookOpen size={12} />
        <span>已读3次</span>
      </div>

      {/* 操作按钮 */}
      <div className="flex gap-2">
        <button
          onClick={onRead}
          className="flex-1 bg-gradient-to-r from-blue-400 to-purple-400 text-white text-sm font-medium py-2 px-3 rounded-full active:scale-95 transition-all"
        >
          再次阅读
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onRemove(book.id);
          }}
          className="w-10 h-10 rounded-full bg-white/50 flex items-center justify-center active:scale-95 transition-all hover:bg-red-100"
        >
          <Trash2 size={16} className="text-red-500" />
        </button>
      </div>
    </GlassCard>
  );
}

