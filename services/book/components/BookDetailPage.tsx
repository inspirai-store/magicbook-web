/**
 * 绘本详情页组件
 * 功能：展示绘本封面、简介、年龄段、标签，提供开始阅读和收藏功能
 */

import React from 'react';
import { Book } from '@yuni-ai/core';

interface BookDetailPageProps {
  book: Book;
  isFavorite: boolean;
  onStartReading: () => void;
  onToggleFavorite: () => void;
  onBack: () => void;
}

const BookDetailPage: React.FC<BookDetailPageProps> = ({
  book,
  isFavorite,
  onStartReading,
  onToggleFavorite,
  onBack,
}) => {
  // 年龄段显示
  const ageRangeText = book.age_range ? `${book.age_range}岁` : '全年龄';
  
  return (
    <div className="max-w-4xl mx-auto py-6">
      {/* 顶部返回按钮 */}
      <button 
        onClick={onBack}
        className="text-gray-500 hover:text-gray-700 font-medium mb-4"
      >
        ← 返回列表
      </button>

      <div className="bg-white rounded-3xl shadow-xl overflow-hidden">
        {/* 封面区域 */}
        <div className="relative">
          <div className="aspect-video md:aspect-[21/9] w-full bg-gradient-to-br from-orange-100 to-pink-100 overflow-hidden">
            {book.coverImageUrl || book.cover_url ? (
              <img 
                src={book.coverImageUrl || book.cover_url} 
                alt={book.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-6xl">
                📖
              </div>
            )}
          </div>
          
          {/* 收藏按钮 - 浮动在封面上 */}
          <button
            onClick={onToggleFavorite}
            className={`absolute top-4 right-4 w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all ${
              isFavorite 
                ? 'bg-red-500 text-white hover:bg-red-600' 
                : 'bg-white text-gray-500 hover:bg-gray-100'
            }`}
          >
            <span className="text-2xl">{isFavorite ? '❤️' : '🤍'}</span>
          </button>
        </div>

        {/* 内容区域 */}
        <div className="p-6 md:p-8">
          {/* 标题 */}
          <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mb-4">
            {book.title}
          </h1>

          {/* 元信息标签 */}
          <div className="flex flex-wrap gap-2 mb-6">
            {/* 年龄段 */}
            <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium">
              🎯 {ageRangeText}
            </span>
            
            {/* 主题 */}
            {book.theme && (
              <span className="px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm font-medium">
                📚 {book.theme}
              </span>
            )}
            
            {/* 页数 */}
            {book.page_count && (
              <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-sm font-medium">
                📄 {book.page_count}页
              </span>
            )}

            {/* 标签 */}
            {book.tags && book.tags.map(tag => (
              <span 
                key={tag.id}
                className="px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-sm font-medium"
              >
                🏷️ {tag.name}
              </span>
            ))}
          </div>

          {/* 简介 */}
          {book.description && (
            <div className="mb-6">
              <h2 className="text-lg font-bold text-gray-700 mb-2">故事简介</h2>
              <p className="text-gray-600 leading-relaxed whitespace-pre-wrap">
                {book.description}
              </p>
            </div>
          )}

          {/* 主角信息 */}
          {(book.childName || book.child_name) && (
            <div className="mb-6">
              <h2 className="text-lg font-bold text-gray-700 mb-2">故事主角</h2>
              <p className="text-gray-600">
                👦 {book.childName || book.child_name}
              </p>
            </div>
          )}

          {/* 操作按钮 */}
          <div className="flex gap-4 mt-8">
            <button
              onClick={onStartReading}
              className="flex-1 px-8 py-4 bg-gradient-to-r from-orange-500 to-pink-500 text-white font-bold rounded-2xl shadow-lg hover:shadow-xl transform hover:scale-105 transition-all"
            >
              🎨 开始阅读
            </button>
            
            <button
              onClick={onToggleFavorite}
              className={`px-8 py-4 rounded-2xl font-bold shadow-md hover:shadow-lg transition-all ${
                isFavorite
                  ? 'bg-red-500 text-white hover:bg-red-600'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {isFavorite ? '💝 已收藏' : '🤍 收藏'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BookDetailPage;

