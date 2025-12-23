/**
 * 绘本阅读器组件 (Mobile Optimized)
 * 功能：沉浸式翻页、双语配音、收藏、按需加载
 */

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ChevronLeft, 
  ChevronRight, 
  Volume2, 
  Heart, 
  Share2, 
  RotateCcw,
  BookOpen,
  Home,
  Info
} from 'lucide-react';
import { Book, Page, PageSlot } from '@yuni-ai/core';
import { fetchPagesFromSlots } from '@yuni-ai/core';
import { decode, decodeAudioData as decodePCM } from '../utils/audioUtils';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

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
  
  // 页面内容缓存
  const [loadedPages, setLoadedPages] = useState<Map<number, Page>>(new Map());
  const [loadingPages, setLoadingPages] = useState<Set<number>>(new Set());
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const slots = (book.pages as PageSlot[]) || [];
  const totalPages = slots.length;

  // 预加载逻辑：当前页 + 下一页
  useEffect(() => {
    if (!slots || slots.length === 0) return;

    const indicesToLoad: number[] = [];
    
    // 当前页
    if (!loadedPages.has(currentPage) && !loadingPages.has(currentPage)) {
      indicesToLoad.push(currentPage);
    }
    
    // 下一页（预加载）
    const nextPage = currentPage + 1;
    if (nextPage < totalPages && !loadedPages.has(nextPage) && !loadingPages.has(nextPage)) {
      indicesToLoad.push(nextPage);
    }

    if (indicesToLoad.length === 0) return;

    setLoadingPages(prev => {
      const next = new Set(prev);
      indicesToLoad.forEach(i => next.add(i));
      return next;
    });

    fetchPagesFromSlots(slots, indicesToLoad)
      .then(results => {
        setLoadedPages(prev => {
          const next = new Map(prev);
          results.forEach((page, index) => {
            next.set(index, page);
          });
          return next;
        });
      })
      .catch(err => {
        console.error('预加载页面失败:', err);
      })
      .finally(() => {
        setLoadingPages(prev => {
          const next = new Set(prev);
          indicesToLoad.forEach(i => next.delete(i));
          return next;
        });
      });
  }, [currentPage, slots, loadedPages, loadingPages, totalPages]);

  const stopAudio = () => {
    if (currentSourceRef.current) {
      currentSourceRef.current.stop();
      currentSourceRef.current = null;
    }
    setPlayingLang(null);
  };

  const playAudio = async (lang: 'cn' | 'en') => {
    const page = loadedPages.get(currentPage);
    if (!page) return;
    
    const audioData = lang === 'cn' ? page.audioDataCn : page.audioDataEn;
    if (!audioData) {
      toast("🔇 本页暂无配音音频", 'info');
      return;
    }

    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }

    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') await ctx.resume();
    stopAudio();
    setPlayingLang(lang);

    try {
      let audioBuffer: AudioBuffer;

      if (audioData.startsWith('data:')) {
        // Data URL 格式
        const [header, base64Data] = audioData.split(',');
        const mimeType = header.split(':')[1]?.split(';')[0] || '';
        
        // 解码 Base64 为 ArrayBuffer
        const binaryString = atob(base64Data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }

        if (mimeType === 'audio/pcm' || mimeType === 'audio/l16') {
          // PCM 格式
          audioBuffer = await decodePCM(bytes, ctx, 24000, 1);
        } else {
          // MP3/其他压缩格式
          audioBuffer = await ctx.decodeAudioData(bytes.buffer);
        }
      } else {
        // 纯 Base64 (旧数据，假设是 PCM)
        const bytes = decode(audioData);
        audioBuffer = await decodePCM(bytes, ctx, 24000, 1);
      }

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);
      source.onended = () => setPlayingLang(null);
      currentSourceRef.current = source;
      source.start();
    } catch (e) {
      console.error('播放音频失败:', e);
      setPlayingLang(null);
    }
  };

  const toast = (msg: string, type: 'success' | 'info' | 'error' = 'info') => {
    setShowToast({ msg, type });
    setTimeout(() => setShowToast(null), 3000);
  };

  const handleShare = () => {
    const url = window.location.href;
    navigator.clipboard.writeText(url).then(() => {
      toast("✅ 分享链接已复制", 'success');
    });
  };

  const page = loadedPages.get(currentPage);
  const isLoading = loadingPages.has(currentPage);

  // 翻页逻辑
  const goToNext = () => {
    if (currentPage < totalPages - 1) {
      stopAudio();
      setCurrentPage(prev => prev + 1);
    } else {
      onRestart();
    }
  };

  const goToPrev = () => {
    if (currentPage > 0) {
      stopAudio();
      setCurrentPage(prev => prev - 1);
    }
  };

  return (
    <div className="fixed inset-0 bg-orange-50/50 flex flex-col z-50 overflow-hidden select-none">
      {/* 顶部状态栏 */}
      <div className="safe-top bg-white/80 backdrop-blur-md border-b border-orange-100 px-4 py-3 flex items-center justify-between z-20">
        <button 
          onClick={onRestart}
          className="p-2 -ml-2 text-slate-500 hover:text-orange-500 transition-colors"
        >
          <Home className="w-6 h-6" />
        </button>
        
        <div className="flex flex-col items-center">
          <span className="text-[10px] font-black text-orange-500 uppercase tracking-[0.2em] mb-0.5">
            Reading Now
          </span>
          <h1 className="text-sm font-bold text-slate-800 line-clamp-1 max-w-[180px]">
            {book.title}
          </h1>
        </div>

        <div className="flex items-center gap-1">
          <button 
            onClick={handleShare}
            className="p-2 text-slate-500 hover:text-blue-500 transition-colors"
          >
            <Share2 className="w-5 h-5" />
          </button>
          {onToggleFavorite && (
            <button 
              onClick={onToggleFavorite}
              className={cn(
                "p-2 transition-colors",
                isFavorite ? "text-red-500" : "text-slate-500 hover:text-red-500"
              )}
            >
              <Heart className={cn("w-5 h-5", isFavorite && "fill-current")} />
            </button>
          )}
        </div>
      </div>

      {/* 绘本页面展示区域 */}
      <div className="flex-1 relative flex flex-col p-4 md:p-8 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentPage}
            initial={{ opacity: 0, x: 20, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -20, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.1}
            onDragEnd={(_, info) => {
              if (info.offset.x < -100) {
                goToNext();
              } else if (info.offset.x > 100) {
                goToPrev();
              }
            }}
            className="flex-1 flex flex-col gap-4 md:gap-6 cursor-grab active:cursor-grabbing"
          >
            {/* 插图卡片 */}
            <div className="relative aspect-square w-full max-w-lg mx-auto bg-white rounded-3xl shadow-magic overflow-hidden border-4 border-white">
              {isLoading ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50">
                  <div className="w-10 h-10 border-4 border-orange-100 border-t-orange-500 rounded-full animate-spin mb-3" />
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Loading Page...</p>
                </div>
              ) : page?.imageUrl ? (
                <img 
                  src={page.imageUrl} 
                  className="w-full h-full object-cover" 
                  alt={`Page ${currentPage + 1}`} 
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-100 text-slate-300">
                  <BookOpen className="w-16 h-16 opacity-20 mb-2" />
                  <p className="text-sm font-bold opacity-30">No Illustration</p>
                </div>
              )}
              
              {/* 页码指示器 */}
              <div className="absolute bottom-4 right-4 bg-black/40 backdrop-blur-md px-3 py-1 rounded-full">
                <span className="text-white text-[10px] font-black tracking-widest uppercase">
                  {currentPage + 1} / {totalPages}
                </span>
              </div>
            </div>

            {/* 文字区域 */}
            <div className="flex-1 flex flex-col justify-center max-w-lg mx-auto w-full px-2">
              <div className="space-y-4 md:space-y-6">
                <div className="relative group">
                  <p className="text-xl md:text-2xl font-story text-slate-900 leading-relaxed text-center">
                    {page?.textCn || (isLoading ? '...' : '暂无文字')}
                  </p>
                  <button 
                    onClick={() => playAudio('cn')}
                    className={cn(
                      "absolute -right-8 top-1/2 -translate-y-1/2 p-2 rounded-full transition-all md:opacity-0 group-hover:opacity-100",
                      playingLang === 'cn' ? "text-orange-500 scale-110" : "text-slate-300 hover:text-orange-400"
                    )}
                  >
                    <Volume2 className={cn("w-5 h-5", playingLang === 'cn' && "animate-pulse")} />
                  </button>
                </div>
                
                <div className="relative group border-t border-orange-100/50 pt-4 md:pt-6">
                  <p className="text-base md:text-lg font-story text-slate-500 italic leading-relaxed text-center">
                    {page?.textEn || (isLoading ? '...' : 'No text')}
                  </p>
                  <button 
                    onClick={() => playAudio('en')}
                    className={cn(
                      "absolute -right-8 top-1/2 -translate-y-1/2 p-2 rounded-full transition-all md:opacity-0 group-hover:opacity-100",
                      playingLang === 'en' ? "text-blue-500 scale-110" : "text-slate-300 hover:text-blue-400"
                    )}
                  >
                    <Volume2 className={cn("w-5 h-5", playingLang === 'en' && "animate-pulse")} />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* 底部悬浮操作栏 */}
      <div className="safe-bottom p-4 flex items-center justify-center gap-4 z-20">
        <div className="glass-panel flex items-center p-1.5 rounded-2xl gap-1">
          <button 
            onClick={goToPrev}
            disabled={currentPage === 0}
            className="w-12 h-12 flex items-center justify-center rounded-xl text-slate-400 hover:text-orange-500 disabled:opacity-20 transition-all"
          >
            <ChevronLeft className="w-7 h-7" />
          </button>
          
          <div className="h-8 w-[1px] bg-slate-100 mx-1" />
          
          <div className="flex items-center gap-2 px-2">
            <button 
              onClick={() => playAudio('cn')}
              className={cn(
                "h-10 px-4 rounded-xl font-bold text-xs transition-all",
                playingLang === 'cn' ? "bg-orange-500 text-white shadow-lg shadow-orange-200" : "bg-orange-50 text-orange-600"
              )}
            >
              中
            </button>
            <button 
              onClick={() => playAudio('en')}
              className={cn(
                "h-10 px-4 rounded-xl font-bold text-xs transition-all",
                playingLang === 'en' ? "bg-blue-500 text-white shadow-lg shadow-blue-200" : "bg-blue-50 text-blue-600"
              )}
            >
              EN
            </button>
          </div>

          <div className="h-8 w-[1px] bg-slate-100 mx-1" />

          <button 
            onClick={goToNext}
            className={cn(
              "w-12 h-12 flex items-center justify-center rounded-xl transition-all",
              currentPage === totalPages - 1 
                ? "bg-magic text-white shadow-lg shadow-magic/30" 
                : "text-slate-400 hover:text-orange-500"
            )}
          >
            {currentPage === totalPages - 1 ? (
              <RotateCcw className="w-6 h-6" />
            ) : (
              <ChevronRight className="w-7 h-7" />
            )}
          </button>
        </div>
      </div>

      {/* Toast 提示 */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[100]"
          >
            <div className={cn(
              "px-6 py-3 rounded-full shadow-2xl font-bold text-white flex items-center gap-2",
              showToast.type === 'success' ? 'bg-green-500' : 'bg-orange-500'
            )}>
              <Info className="w-4 h-4" />
              {showToast.msg}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      
      <style>{`
        .safe-top {
          padding-top: env(safe-area-inset-top);
        }
        .safe-bottom {
          padding-bottom: calc(env(safe-area-inset-bottom) + 1rem);
        }
        .font-story {
          font-family: 'Noto Sans SC', sans-serif;
        }
      `}</style>
    </div>
  );
};

export default BookViewer;
