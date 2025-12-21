/**
 * 绘本阅读器组件
 * 功能：翻页、双语配音、收藏
 */

import React, { useState, useRef } from 'react';
import { Book } from '@yuni-ai/core';
import { decode, decodeAudioData } from '../utils/audioUtils';

interface BookViewerProps {
  book: Book;
  onRestart: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

const BookViewer: React.FC<BookViewerProps> = ({ 
  book, 
  onRestart,
  isFavorite = false,
  onToggleFavorite
}) => {
  const [currentPage, setCurrentPage] = useState(0);
  const [playingLang, setPlayingLang] = useState<'cn' | 'en' | null>(null);
  const [showToast, setShowToast] = useState<{msg: string, type: 'success' | 'info' | 'error'} | null>(null);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const stopAudio = () => {
    if (currentSourceRef.current) {
      currentSourceRef.current.stop();
      currentSourceRef.current = null;
    }
    setPlayingLang(null);
  };

  const playAudio = async (lang: 'cn' | 'en') => {
    const page = book.pages[currentPage];
    const audioData = lang === 'cn' ? page.audioDataCn : page.audioDataEn;
    if (!audioData) {
      setShowToast({ msg: "🔇 本页暂无配音音频", type: 'info' });
      setTimeout(() => setShowToast(null), 2000);
      return;
    }

    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }

    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') await ctx.resume();
    stopAudio();
    setPlayingLang(lang);

    try {
      const bytes = decode(audioData);
      const buffer = await decodeAudioData(bytes, ctx, 24000, 1);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => setPlayingLang(null);
      currentSourceRef.current = source;
      source.start();
    } catch (e) {
      setPlayingLang(null);
    }
  };

  const handleShare = () => {
    const url = window.location.href;
    navigator.clipboard.writeText(url).then(() => {
      setShowToast({ msg: "✅ 分享链接已复制", type: 'success' });
      setTimeout(() => setShowToast(null), 3000);
    });
  };

  const page = book.pages?.[currentPage];

  // 如果没有页面数据，显示占位信息
  if (!page) {
    return (
      <div className="flex flex-col items-center justify-center w-full max-w-2xl mx-auto py-12">
        <div className="text-4xl mb-4">📖</div>
        <p className="text-gray-500">绘本内容加载中...</p>
        <button 
          onClick={onRestart}
          className="mt-6 px-6 py-3 bg-orange-500 text-white font-bold rounded-2xl"
        >
          返回首页
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center w-full max-w-2xl mx-auto relative pb-20">
      {showToast && (
        <div className={`fixed top-8 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 rounded-full shadow-2xl font-bold animate-bounce text-white ${
          showToast.type === 'success' ? 'bg-green-500' : showToast.type === 'error' ? 'bg-red-500' : 'bg-orange-500'
        }`}>
          {showToast.msg}
        </div>
      )}

      {/* 顶部操作栏 */}
      <div className="w-full flex justify-between items-center mb-4">
        <button 
          onClick={onRestart}
          className="text-gray-500 hover:text-gray-700 font-medium"
        >
          ← 返回列表
        </button>
        <div className="flex gap-2">
          <button 
            onClick={handleShare} 
            className="px-4 py-2 bg-white rounded-full shadow text-gray-600 hover:bg-gray-50"
          >
            🔗 分享
          </button>
          {onToggleFavorite && (
            <button 
              onClick={onToggleFavorite}
              className={`px-4 py-2 rounded-full shadow font-medium transition-colors ${
                isFavorite 
                  ? 'bg-red-500 text-white' 
                  : 'bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              {isFavorite ? '❤️ 已收藏' : '🤍 收藏'}
            </button>
          )}
        </div>
      </div>

      {/* 绘本内容 */}
      <div className="bg-white rounded-3xl shadow-2xl overflow-hidden border-8 border-white w-full">
        <div className="aspect-square w-full relative bg-orange-50 overflow-hidden">
          {page.imageUrl ? (
            <img src={page.imageUrl} className="w-full h-full object-cover" alt="" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-6xl">
              📖
            </div>
          )}
        </div>

        <div className="p-8 text-center bg-white min-h-[200px]">
          <h2 className="text-xl font-bold text-orange-600 mb-4">{book.title}</h2>
          <div className="mb-6 space-y-4">
            <p className="text-2xl font-story text-gray-800">{page.textCn}</p>
            <p className="text-xl font-story text-gray-500 italic">{page.textEn}</p>
          </div>
          <div className="flex gap-4 justify-center">
            <button 
              onClick={() => playAudio('cn')} 
              disabled={playingLang !== null} 
              className="px-5 py-2 bg-orange-100 rounded-full text-orange-600 font-bold disabled:opacity-50"
            >
              {playingLang === 'cn' ? '🔈...' : '🔊 中文'}
            </button>
            <button 
              onClick={() => playAudio('en')} 
              disabled={playingLang !== null} 
              className="px-5 py-2 bg-blue-100 rounded-full text-blue-600 font-bold disabled:opacity-50"
            >
              {playingLang === 'en' ? '🔈...' : '🔊 English'}
            </button>
          </div>
        </div>
      </div>

      {/* 翻页控制 */}
      <div className="flex items-center justify-between w-full mt-8 gap-4">
        <button 
          onClick={() => { stopAudio(); setCurrentPage(p => Math.max(0, p - 1)); }} 
          disabled={currentPage === 0} 
          className="px-6 py-3 bg-white text-orange-500 font-bold rounded-2xl shadow-md flex-1 disabled:opacity-30"
        >
          ← 上一页
        </button>
        <div className="font-bold bg-white px-4 py-2 rounded-full shadow-inner">
          {currentPage + 1} / {book.pages.length}
        </div>
        {currentPage === book.pages.length - 1 ? (
          <button 
            onClick={onRestart} 
            className="px-6 py-3 bg-green-500 text-white font-bold rounded-2xl shadow-lg flex-1"
          >
            看更多绘本 ✨
          </button>
        ) : (
          <button 
            onClick={() => { stopAudio(); setCurrentPage(p => Math.min(book.pages.length - 1, p + 1)); }} 
            className="px-6 py-3 bg-orange-500 text-white font-bold rounded-2xl shadow-lg flex-1"
          >
            下一页 →
          </button>
        )}
      </div>
    </div>
  );
};

export default BookViewer;
