import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Book } from '@yuni-ai/core';

interface H5BookCardProps {
  book: Book;
  isFavorited: boolean;
  onToggleFavorite: (bookId: number) => void;
}

/**
 * H5 绘本卡片 - 简化版
 * 只显示封面和中英文标题
 */
export default function H5BookCard({ book }: H5BookCardProps) {
  const navigate = useNavigate();
  const [imageError, setImageError] = useState(false);

  const coverUrl = book.cover_url || book.coverImageUrl || '/placeholder-book.png';
  const englishTitle = book.subtitle || book.description?.split('\n')[0] || 'Story Book';

  return (
    <div 
      onClick={() => navigate(`/reader/${book.id}`)}
      className="backdrop-blur-2xl bg-white/20 border border-white/30 rounded-[1.75rem] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.12)] hover:shadow-[0_12px_32px_rgba(0,0,0,0.15)] transition-all hover:scale-[1.02] cursor-pointer"
    >
      {/* 封面图 - 带双层圆角 */}
      <div className="relative mb-4">
        <div className="bg-gradient-to-br from-white/35 to-white/15 rounded-[1.25rem] p-3 shadow-inner">
          <div className="aspect-[3/4] rounded-[1rem] overflow-hidden bg-gradient-to-br from-blue-50/60 to-pink-50/60">
            {!imageError ? (
              <img
                src={coverUrl}
                alt={book.title}
                className="w-full h-full object-cover"
                onError={() => setImageError(true)}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-6xl">
                📚
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 标题（中英双语） */}
      <div className="px-1 text-center">
        <h3 className="text-base font-extrabold text-gray-800 line-clamp-1 mb-1.5 tracking-tight">
          {book.title}
        </h3>
        <p className="text-xs text-gray-600/75 line-clamp-1 font-semibold tracking-wide">
          {englishTitle}
        </p>
      </div>
    </div>
  );
}

