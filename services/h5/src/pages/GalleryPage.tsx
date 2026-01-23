import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { getPublishedBooks, Book } from '../core.ts';
import { favoriteService } from '../core.ts';
import H5BookCard from '@/components/H5BookCard';

/**
 * 绘本展示柜页面
 * 参考：封面页_绘本列表.png
 */
export default function GalleryPage() {
  const navigate = useNavigate();
  const [books, setBooks] = useState<Book[]>([]);
  const [favorites, setFavorites] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  useEffect(() => {
    loadBooks();
  }, [page]);

  useEffect(() => {
    // 加载收藏状态
    const loadFavorites = async () => {
      const favSet = new Set<number>();
      for (const book of books) {
        if (await favoriteService.isFavorite(book.id)) {
          favSet.add(book.id);
        }
      }
      setFavorites(favSet);
    };
    if (books.length > 0) {
      loadFavorites();
    }
  }, [books]);

  const loadBooks = async () => {
    try {
      setLoading(true);
      const response = await getPublishedBooks({ page, page_size: 4 });
      if (page === 1) {
        setBooks(response.books);
      } else {
        setBooks((prev) => [...prev, ...response.books]);
      }
      setHasMore(response.books.length === 4);
    } catch (error) {
      console.error('Failed to load books:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleFavorite = async (bookId: number) => {
    try {
      if (favorites.has(bookId)) {
        await favoriteService.removeFavorite(bookId);
        setFavorites((prev) => {
          const newSet = new Set(prev);
          newSet.delete(bookId);
          return newSet;
        });
      } else {
        await favoriteService.addFavorite(bookId);
        setFavorites((prev) => new Set([...prev, bookId]));
      }
    } catch (error) {
      console.error('Failed to toggle favorite:', error);
    }
  };

  const handleLoadMore = () => {
    setPage((prev) => prev + 1);
  };

  return (
    <div 
      className="min-h-screen pb-20 relative bg-cover bg-center bg-fixed"
      style={{
        backgroundImage: 'url(/images/gallery-bg.jpg)',
      }}
    >
      {/* 顶部标题 - 居中大标题 */}
      <div 
        className="pb-8 px-4"
        style={{ paddingTop: 'calc(2.5rem + env(safe-area-inset-top))' }}
      >
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="max-w-xl mx-auto"
        >
          <div 
            className="backdrop-blur-2xl bg-white/25 border border-white/50 rounded-[2.5rem] px-12 py-7 shadow-[0_8px_32px_rgba(0,0,0,0.1)]"
          >
            <h1 className="text-5xl font-extrabold text-center text-white tracking-wide drop-shadow-md">
              精选绘本
            </h1>
          </div>
        </motion.div>
      </div>

      {/* 绘本网格 - 2x2 布局 */}
      <div className="px-8 pt-2">
        <div className="grid grid-cols-2 gap-6 max-w-3xl mx-auto">
          {books.map((book, index) => (
            <motion.div
              key={book.id}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3, delay: index * 0.05 }}
            >
              <H5BookCard
                book={book}
                isFavorited={favorites.has(book.id)}
                onToggleFavorite={handleToggleFavorite}
              />
            </motion.div>
          ))}
        </div>

        {/* 加载更多按钮 */}
        {hasMore && !loading && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex justify-center mt-10 mb-6"
          >
            <button
              onClick={handleLoadMore}
              className="backdrop-blur-xl bg-white/40 border border-white/50 text-white text-lg font-medium px-10 py-3.5 rounded-full flex items-center gap-3 shadow-xl hover:bg-white/50 transition-all active:scale-95"
            >
              更多绘本
              <ArrowRight size={22} strokeWidth={2.5} />
            </button>
          </motion.div>
        )}

        {/* 加载状态 */}
        {loading && (
          <div className="flex justify-center items-center py-12">
            <div className="w-10 h-10 border-4 border-white/40 border-t-white rounded-full animate-spin"></div>
          </div>
        )}

        {/* 无更多内容 */}
        {!hasMore && books.length > 0 && (
          <div className="text-center py-8 text-white/80 text-sm">
            已经到底啦 ✨
          </div>
        )}

        {/* 空状态 */}
        {!loading && books.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="text-6xl mb-4">📚</div>
            <p className="text-white/70">暂无绘本</p>
          </div>
        )}
      </div>
    </div>
  );
}

