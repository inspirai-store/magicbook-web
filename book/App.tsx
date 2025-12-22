/**
 * Magic Book 用户端应用
 * 功能：浏览已发布绘本、阅读、收藏、搜索、筛选
 * 注意：创建功能已迁移到 admin 中台
 */

import React, { useState, useEffect, useCallback } from 'react';
import Layout from './components/Layout';
import BookViewer from './components/BookViewer';
import BookDetailPage from './components/BookDetailPage';
import { 
  Book, 
  CUser,
  getPublishedBooks,
  getPublishedBookContent,
  BookListParams,
  mockWechatAuth,
  favoriteService,
  syncFavorites,
  setAccessToken,
  getAccessToken
} from '@yuni-ai/core';

// 应用状态
enum AppState {
  HOME = 'HOME',
  DETAIL = 'DETAIL',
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
  
  // 筛选和搜索状态
  const [searchKeyword, setSearchKeyword] = useState('');
  const [selectedAgeRange, setSelectedAgeRange] = useState<string>('');
  const [selectedTheme, setSelectedTheme] = useState<string>('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalBooks, setTotalBooks] = useState(0);
  const pageSize = 12;

  // 初始化：加载绘本列表和本地收藏
  useEffect(() => {
    loadBooks();
    loadLocalFavorites();
    checkLoginState();
  }, []);

  // 筛选条件变化时重新加载
  useEffect(() => {
    loadBooks();
  }, [searchKeyword, selectedAgeRange, selectedTheme, currentPage]);

  // 加载已发布绘本列表
  const loadBooks = async () => {
    try {
      setLoading(true);
      const params: BookListParams = {
        page: currentPage,
        page_size: pageSize,
      };
      
      if (searchKeyword) params.keyword = searchKeyword;
      if (selectedAgeRange) params.age_range = selectedAgeRange;
      if (selectedTheme) params.theme = selectedTheme;
      
      const response = await getPublishedBooks(params);
      setBooks(response.books || []);
      setTotalBooks(response.total || 0);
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

  // 打开绘本详情页
  const openBookDetail = (book: Book) => {
    setCurrentBook(book);
    setState(AppState.DETAIL);
  };

  // 开始阅读（从 MinIO 加载内容）
  const startReading = async () => {
    if (!currentBook) return;
    
    try {
      // 如果已经有 pages，直接阅读
      if (currentBook.pages && currentBook.pages.length > 0) {
        setState(AppState.READING);
        return;
      }

      // 从后端加载内容（支持旧格式和新格式）
      setLoading(true);
      const content = await getPublishedBookContent(currentBook.id);
      
      // 直接使用返回的 pages（可能是完整 Page[] 或 PageSlot[]）
      setCurrentBook({
        ...currentBook,
        pages: content.pages
      });
      setState(AppState.READING);
    } catch (error) {
      console.error('加载绘本内容失败:', error);
      alert('加载绘本内容失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  // 重置筛选
  const resetFilters = () => {
    setSearchKeyword('');
    setSelectedAgeRange('');
    setSelectedTheme('');
    setCurrentPage(1);
  };

  // 获取收藏的绘本列表
  const favoriteBooks = (books || []).filter(b => favoriteIds.has(b.id));

  // 年龄段选项
  const ageRanges = ['0-3', '3-6', '6-9', '9+'];
  
  // 主题选项（示例）
  const themes = ['冒险', '教育', '睡前', '寓言', '科普', '童话'];

  return (
    <Layout 
      onGoToFavorites={() => setState(AppState.FAVORITES)} 
      onGoHome={() => { setState(AppState.HOME); setCurrentBook(null); }}
      user={user}
      onLogin={handleLogin}
      onLogout={handleLogout}
    >
      {/* 首页：绘本列表 + 搜索筛选 */}
      {state === AppState.HOME && (
        <div className="py-6">
          {/* 搜索栏 */}
          <div className="mb-6">
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="🔍 搜索绘本标题或简介..."
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                className="flex-1 px-4 py-3 rounded-xl border border-gray-200 focus:border-orange-500 focus:outline-none"
              />
              {(searchKeyword || selectedAgeRange || selectedTheme) && (
                <button
                  onClick={resetFilters}
                  className="px-4 py-3 bg-gray-100 text-gray-600 rounded-xl hover:bg-gray-200"
                >
                  清除
                </button>
              )}
            </div>
          </div>

          {/* 年龄段筛选 */}
          <div className="mb-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-sm font-medium text-gray-600">年龄段：</span>
              <div className="flex gap-2 flex-wrap">
                {ageRanges.map(age => (
                  <button
                    key={age}
                    onClick={() => setSelectedAgeRange(selectedAgeRange === age ? '' : age)}
                    className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                      selectedAgeRange === age
                        ? 'bg-blue-500 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {age}岁
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 主题筛选 */}
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-sm font-medium text-gray-600">主题：</span>
              <div className="flex gap-2 flex-wrap">
                {themes.map(theme => (
                  <button
                    key={theme}
                    onClick={() => setSelectedTheme(selectedTheme === theme ? '' : theme)}
                    className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                      selectedTheme === theme
                        ? 'bg-purple-500 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {theme}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 结果统计和收藏入口 */}
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-gray-800">
              精选绘本 
              {totalBooks > 0 && <span className="text-gray-400 text-lg ml-2">({totalBooks}本)</span>}
            </h2>
            {favoriteIds.size > 0 && (
              <button 
                onClick={() => setState(AppState.FAVORITES)}
                className="text-orange-500 hover:text-orange-600 font-medium"
              >
                我的收藏 ({favoriteIds.size}) →
              </button>
            )}
          </div>

          {/* 绘本列表 */}
          {loading ? (
            <div className="text-center py-12">
              <div className="text-4xl animate-bounce mb-4">📚</div>
              <p className="text-gray-500">加载中...</p>
            </div>
          ) : (books || []).length === 0 ? (
            <div className="text-center py-12 bg-gray-50 rounded-2xl">
              <div className="text-4xl mb-4">📖</div>
              <p className="text-gray-500">
                {searchKeyword || selectedAgeRange || selectedTheme 
                  ? '没有找到符合条件的绘本' 
                  : '暂无绘本，敬请期待'}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {(books || []).map(book => (
                  <BookCard 
                    key={book.id} 
                    book={book} 
                    isFavorite={favoriteIds.has(book.id)}
                    onOpen={() => openBookDetail(book)}
                    onToggleFavorite={() => toggleFavorite(book.id)}
                  />
                ))}
              </div>

              {/* 分页 */}
              {totalBooks > pageSize && (
                <div className="flex justify-center items-center gap-2 mt-8">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-4 py-2 bg-gray-100 rounded-lg disabled:opacity-30"
                  >
                    上一页
                  </button>
                  <span className="text-gray-600">
                    第 {currentPage} / {Math.ceil(totalBooks / pageSize)} 页
                  </span>
                  <button
                    onClick={() => setCurrentPage(p => p + 1)}
                    disabled={currentPage >= Math.ceil(totalBooks / pageSize)}
                    className="px-4 py-2 bg-gray-100 rounded-lg disabled:opacity-30"
                  >
                    下一页
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 详情页 */}
      {state === AppState.DETAIL && currentBook && (
        <BookDetailPage
          book={currentBook}
          isFavorite={favoriteIds.has(currentBook.id)}
          onStartReading={startReading}
          onToggleFavorite={() => toggleFavorite(currentBook.id)}
          onBack={() => { setCurrentBook(null); setState(AppState.HOME); }}
        />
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
                  onOpen={() => openBookDetail(book)}
                  onToggleFavorite={() => toggleFavorite(book.id)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* 阅读页 */}
      {state === AppState.READING && currentBook && currentBook.pages && (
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
        {/* 年龄段标签 */}
        {book.age_range && (
          <div className="absolute bottom-2 left-2 px-2 py-1 bg-blue-500/90 text-white text-xs rounded-full">
            {book.age_range}岁
          </div>
        )}
      </div>
      <div className="p-3">
        <h3 className="font-medium text-gray-800 truncate">{book.title}</h3>
        <p className="text-sm text-gray-500 truncate">{book.childName || book.child_name}</p>
      </div>
    </div>
  );
};

export default App;
