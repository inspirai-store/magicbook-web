/**
 * Magic Book 用户端应用
 * 功能：浏览已发布绘本、阅读、收藏
 * 注意：创建功能已迁移到 admin 中台
 */

import React, { useState, useEffect, useCallback } from 'react';
import Layout from './components/Layout';
import BookViewer from './components/BookViewer';
import { 
  Book, 
  CUser,
  getPublishedBooks, 
  getPublishedBook,
  mockWechatAuth,
  favoriteService,
  syncFavorites,
  setAccessToken,
  getAccessToken
} from '@yuni-ai/core';

// 应用状态
enum AppState {
  HOME = 'HOME',
  READING = 'READING',
  FAVORITES = 'FAVORITES',
}

const App: React.FC = () => {
  const [state, setState] = useState<AppState>(AppState.HOME);
  const [books, setBooks] = useState<Book[]>([]);
  const [currentBook, setCurrentBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<CUser | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<number>>(new Set());

  // 初始化：加载绘本列表和本地收藏
  useEffect(() => {
    loadBooks();
    loadLocalFavorites();
    checkLoginState();
  }, []);

  // 加载已发布绘本列表
  const loadBooks = async () => {
    try {
      setLoading(true);
      const data = await getPublishedBooks();
      setBooks(data);
    } catch (error) {
      console.error('加载绘本失败:', error);
    } finally {
      setLoading(false);
    }
  };

  // 加载本地收藏
  const loadLocalFavorites = async () => {
    try {
      const ids = await favoriteService.getFavoriteBookIds();
      setFavoriteIds(new Set(ids));
    } catch (error) {
      console.error('加载本地收藏失败:', error);
    }
  };

  // 检查登录状态
  const checkLoginState = () => {
    const token = getAccessToken();
    if (token) {
      // 可以进一步验证 token 有效性
      // 这里简单假设有 token 就是已登录
    }
  };

  // Mock 微信登录
  const handleLogin = async () => {
    try {
      const response = await mockWechatAuth();
      setAccessToken(response.token);
      setUser(response.user);
      
      // 登录后同步本地收藏到服务器
      const localIds = await favoriteService.getFavoriteBookIds();
      if (localIds.length > 0) {
        const syncResult = await syncFavorites(localIds);
        // 用服务器返回的数据更新本地
        const serverIds = syncResult.favorites.map(f => f.book_id);
        await favoriteService.replaceWithServerData(serverIds);
        setFavoriteIds(new Set(serverIds));
      }
    } catch (error) {
      console.error('登录失败:', error);
      alert('登录失败，请重试');
    }
  };

  // 退出登录
  const handleLogout = () => {
    setAccessToken(null);
    setUser(null);
  };

  // 切换收藏状态
  const toggleFavorite = useCallback(async (bookId: number) => {
    const isFav = favoriteIds.has(bookId);
    
    if (isFav) {
      await favoriteService.removeFavorite(bookId);
      setFavoriteIds(prev => {
        const next = new Set(prev);
        next.delete(bookId);
        return next;
      });
    } else {
      await favoriteService.addFavorite(bookId);
      setFavoriteIds(prev => new Set(prev).add(bookId));
    }
  }, [favoriteIds]);

  // 打开绘本阅读
  const openBook = async (bookId: number) => {
    try {
      const book = await getPublishedBook(bookId);
      setCurrentBook(book);
      setState(AppState.READING);
    } catch (error) {
      console.error('打开绘本失败:', error);
      alert('绘本加载失败');
    }
  };

  // 获取收藏的绘本列表
  const favoriteBooks = books.filter(b => favoriteIds.has(b.id));

  return (
    <Layout 
      onGoToFavorites={() => setState(AppState.FAVORITES)} 
      onGoHome={() => setState(AppState.HOME)}
      user={user}
      onLogin={handleLogin}
      onLogout={handleLogout}
    >
      {/* 首页：绘本列表 */}
      {state === AppState.HOME && (
        <div className="py-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-gray-800">精选绘本</h2>
            {favoriteIds.size > 0 && (
              <button 
                onClick={() => setState(AppState.FAVORITES)}
                className="text-orange-500 hover:text-orange-600 font-medium"
              >
                我的收藏 ({favoriteIds.size}) →
              </button>
            )}
          </div>

          {loading ? (
            <div className="text-center py-12">
              <div className="text-4xl animate-bounce mb-4">📚</div>
              <p className="text-gray-500">加载中...</p>
            </div>
          ) : books.length === 0 ? (
            <div className="text-center py-12 bg-gray-50 rounded-2xl">
              <div className="text-4xl mb-4">📖</div>
              <p className="text-gray-500">暂无绘本，敬请期待</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {books.map(book => (
                <BookCard 
                  key={book.id} 
                  book={book} 
                  isFavorite={favoriteIds.has(book.id)}
                  onOpen={() => openBook(book.id)}
                  onToggleFavorite={() => toggleFavorite(book.id)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* 收藏页 */}
      {state === AppState.FAVORITES && (
        <div className="py-6">
          <div className="flex items-center mb-6">
            <button 
              onClick={() => setState(AppState.HOME)}
              className="mr-4 text-gray-500 hover:text-gray-700"
            >
              ← 返回
            </button>
            <h2 className="text-2xl font-bold text-gray-800">我的收藏</h2>
          </div>

          {favoriteBooks.length === 0 ? (
            <div className="text-center py-12 bg-gray-50 rounded-2xl">
              <div className="text-4xl mb-4">💝</div>
              <p className="text-gray-500">还没有收藏的绘本</p>
              <button 
                onClick={() => setState(AppState.HOME)}
                className="mt-4 text-orange-500 hover:text-orange-600"
              >
                去看看精选绘本 →
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {favoriteBooks.map(book => (
                <BookCard 
                  key={book.id} 
                  book={book} 
                  isFavorite={true}
                  onOpen={() => openBook(book.id)}
                  onToggleFavorite={() => toggleFavorite(book.id)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* 阅读页 */}
      {state === AppState.READING && currentBook && (
        <BookViewer 
          book={currentBook} 
          onRestart={() => { setCurrentBook(null); setState(AppState.HOME); }}
          isFavorite={favoriteIds.has(currentBook.id)}
          onToggleFavorite={() => toggleFavorite(currentBook.id)}
        />
      )}
    </Layout>
  );
};

// 绘本卡片组件
interface BookCardProps {
  book: Book;
  isFavorite: boolean;
  onOpen: () => void;
  onToggleFavorite: () => void;
}

const BookCard: React.FC<BookCardProps> = ({ book, isFavorite, onOpen, onToggleFavorite }) => {
  return (
    <div 
      className="bg-white rounded-xl shadow-md overflow-hidden cursor-pointer hover:shadow-lg transition-shadow"
      onClick={onOpen}
    >
      <div className="relative aspect-square bg-gray-100">
        {book.coverImageUrl || book.cover_url ? (
          <img 
            src={book.coverImageUrl || book.cover_url} 
            alt={book.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-4xl">📖</div>
        )}
        {/* 收藏按钮 */}
        <button
          onClick={(e) => { e.stopPropagation(); onToggleFavorite(); }}
          className={`absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
            isFavorite ? 'bg-red-500 text-white' : 'bg-white/80 text-gray-500 hover:bg-white'
          }`}
        >
          {isFavorite ? '❤️' : '🤍'}
        </button>
      </div>
      <div className="p-3">
        <h3 className="font-medium text-gray-800 truncate">{book.title}</h3>
        <p className="text-sm text-gray-500 truncate">{book.childName || book.child_name}</p>
      </div>
    </div>
  );
};

export default App;
