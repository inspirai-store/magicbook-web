
import React, { useEffect, useState } from 'react';
import { Book } from '@yuni-ai/core';
// Fixed: Removed non-existent IndexedDBProvider import
import { storageManager } from '../services/storageService';

interface LibraryProps {
  onSelectBook: (book: Book) => void;
  onBack: () => void;
}

const Library: React.FC<LibraryProps> = ({ onSelectBook, onBack }) => {
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [storageType, setStorageType] = useState(storageManager.getStorageType());
  const isGDriveConnected = !!localStorage.getItem('gdrive_connected');

  useEffect(() => {
    loadBooks();
  }, [storageType]);

  const loadBooks = async () => {
    setLoading(true);
    const provider = storageManager.getProvider();
    try {
      const savedBooks = await provider.getBooks();
      setBooks(savedBooks);
    } catch (err) {
      console.error("Load failed", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchStorage = (type: 'local' | 'gdrive') => {
    // Fixed: Changed setProvider to setStorageType
    storageManager.setStorageType(type);
    setStorageType(type);
  };

  const handleConnectGDrive = () => {
    // Fixed: Changed getGDriveProvider to getGDrive
    storageManager.getGDrive().connect();
  };

  const handleDisconnectGDrive = () => {
    if (confirm("确定断开 Google Drive 连接吗？")) {
      // Fixed: Changed getGDriveProvider to getGDrive
      storageManager.getGDrive().disconnect();
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirm("确定要从书架移除这本书吗？")) {
      await storageManager.getProvider().deleteBook(id);
      loadBooks();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
          📖 我的书架 <span className="text-sm font-normal text-gray-400">({books.length} 本)</span>
        </h2>
        
        {/* 存储选择器 */}
        <div className="flex bg-gray-100 p-1 rounded-xl">
          <button
            onClick={() => handleSwitchStorage('local')}
            className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${storageType === 'local' ? 'bg-white shadow-sm text-orange-600' : 'text-gray-500 hover:text-gray-700'}`}
          >
            本地存储
          </button>
          <button
            onClick={() => handleSwitchStorage('gdrive')}
            className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${storageType === 'gdrive' ? 'bg-white shadow-sm text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
          >
            Google Drive
          </button>
        </div>

        <button 
          onClick={onBack}
          className="text-orange-500 font-bold hover:underline"
        >
          返回首页
        </button>
      </div>

      {/* Google Drive 状态卡片 */}
      {storageType === 'gdrive' && !isGDriveConnected && (
        <div className="bg-blue-50 border-2 border-blue-100 p-6 rounded-3xl flex flex-col items-center text-center">
          <div className="text-4xl mb-2">☁️</div>
          <h3 className="text-lg font-bold text-blue-800 mb-1">连接 Google Drive</h3>
          <p className="text-blue-600/80 mb-4 text-sm max-w-sm">
            将您的绘本安全地存储在云端，在任何设备上都能随时开启阅读。
          </p>
          <button 
            onClick={handleConnectGDrive}
            className="bg-blue-500 text-white px-8 py-2 rounded-full font-bold shadow-lg hover:bg-blue-600 transition-all flex items-center gap-2"
          >
            <img src="https://www.google.com/favicon.ico" className="w-4 h-4" /> 授权 Google 账号
          </button>
        </div>
      )}

      {storageType === 'gdrive' && isGDriveConnected && (
        <div className="bg-green-50 border-2 border-green-100 px-6 py-3 rounded-2xl flex items-center justify-between">
          <div className="flex items-center gap-2 text-green-700 font-bold text-sm">
            <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
            已连接到 Google Drive
          </div>
          <button 
            onClick={handleDisconnectGDrive}
            className="text-gray-400 text-xs hover:text-red-500"
          >
            断开连接
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500"></div>
        </div>
      ) : books.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border-4 border-dashed border-gray-100">
          <div className="text-6xl mb-4">📭</div>
          <h3 className="text-xl font-bold text-gray-400 mb-2">这里空空如也</h3>
          <p className="text-gray-400 mb-6">{storageType === 'local' ? '快去创作你的第一个故事吧！' : '该存储位置下暂无绘本。'}</p>
          <button 
            onClick={onBack}
            className="bg-orange-500 text-white px-8 py-3 rounded-full font-bold shadow-lg hover:bg-orange-600 transition-all"
          >
            去创作故事
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {books.map((book) => (
            <div 
              key={book.id}
              onClick={() => onSelectBook(book)}
              className="bg-white rounded-3xl shadow-md overflow-hidden border-2 border-transparent hover:border-orange-200 transition-all cursor-pointer group relative"
            >
              <div className="aspect-[16/9] w-full bg-orange-50 overflow-hidden relative">
                {book.coverImageUrl || (book.pages && book.pages[0]?.imageUrl) ? (
                  <img 
                    src={book.coverImageUrl || book.pages[0].imageUrl} 
                    alt={book.title} 
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-orange-200 text-4xl">🎨</div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-4">
                  <span className="text-white font-bold">点击开始阅读 →</span>
                </div>
              </div>
              <div className="p-4 flex justify-between items-start">
                <div>
                  <h3 className="text-lg font-bold text-gray-800 line-clamp-1">{book.title}</h3>
                  <p className="text-sm text-gray-400">
                    主角：{book.childName} • {new Date(book.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <button 
                  onClick={(e) => handleDelete(e, book.id)}
                  className="p-2 text-gray-300 hover:text-red-500 transition-colors"
                  title="移除"
                >
                  🗑️
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Library;
