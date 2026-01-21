import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ChevronLeft, ChevronRight, Play, Pause, Heart, HeartCrack, Volume2 } from 'lucide-react';
import { getPublishedBook, getPublishedBookContent, fetchPagesFromSlots, Book, Page, getAccessToken } from '../core.ts';
import GlassCard from '@/components/GlassCard';
import TagPickerModal from '@/components/TagPickerModal';
import { createAudio } from '@/utils/audioUtils';
import { StreamingAudioPlayer } from '@/components/StreamingAudioPlayer';

/**
 * 阅读器页面
 * 参考：主绘本阅读页_文字版.png
 */
export default function ReaderPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [book, setBook] = useState<Book | null>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [audio, setAudio] = useState<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [showStreamingPlayer, setShowStreamingPlayer] = useState(false);

  useEffect(() => {
    if (id) {
      loadBook(parseInt(id));
    }
  }, [id]);

  useEffect(() => {
    // 清理音频
    return () => {
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
    };
  }, [audio]);

  const loadBook = async (bookId: number) => {
    try {
      setLoading(true);
      // 1. 获取书籍元数据
      const bookMeta = await getPublishedBook(bookId);
      
      // 2. 获取书籍内容（插槽）
      const content = await getPublishedBookContent(bookId);
      
      if (!content || !content.pages) {
        throw new Error('绘本内容为空');
      }

      // 3. 并发加载所有页面内容
      const pagesMap = await fetchPagesFromSlots(content.pages);
      const pages: Page[] = [];
      for (let i = 0; i < content.pages.length; i++) {
        const page = pagesMap.get(i);
        if (page) {
          pages.push(page);
        }
      }
      
      // 4. 组合完整的书籍数据
      const bookData: Book = {
        ...bookMeta,
        pages
      };
      
      setBook(bookData);
    } catch (error) {
      console.error('Failed to load book:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePlayAudio = (audioUrl: string) => {
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }

    const newAudio = createAudio(audioUrl);
    newAudio.onended = () => setIsPlaying(false);
    newAudio.play();
    setAudio(newAudio);
    setIsPlaying(true);
  };

  const handlePauseAudio = () => {
    if (audio) {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const nextPage = () => {
    if (book && currentPage < book.pages.length - 1) {
      setCurrentPage((prev) => prev + 1);
      handlePauseAudio();
      setShowStreamingPlayer(false);
    } else if (book && currentPage === book.pages.length - 1) {
      // 最后一页，显示反馈弹窗
      setShowFeedback(true);
    }
  };

  const prevPage = () => {
    if (currentPage > 0) {
      setCurrentPage((prev) => prev - 1);
      handlePauseAudio();
      setShowStreamingPlayer(false);
    }
  };

  if (loading) {
    return (
      <div 
        className="min-h-screen bg-cover flex items-center justify-center"
        style={{ backgroundImage: 'url(/images/page-bg-2.png)' }}
      >
        <div className="w-12 h-12 border-4 border-white/30 border-t-white rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!book) {
    return (
      <div 
        className="min-h-screen bg-cover flex items-center justify-center"
        style={{ backgroundImage: 'url(/images/page-bg-2.png)' }}
      >
        <div className="text-white text-xl">绘本未找到</div>
      </div>
    );
  }

  const page = book.pages[currentPage];

  return (
    <div 
      className="min-h-screen bg-cover bg-fixed flex flex-col"
      style={{ backgroundImage: 'url(/images/page-bg-2.png)' }}
    >
      {/* 顶部标题栏 */}
      <div className="sticky top-0 z-10 bg-white/20 backdrop-blur-md border-b border-white/30 px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="w-10 h-10 rounded-full bg-white/50 flex items-center justify-center active:scale-95 transition-transform"
          >
            <ArrowLeft size={20} />
          </button>
          <GlassCard gradient className="flex-1 px-4 py-2">
            <h1 className="text-base font-bold text-center text-gray-800 line-clamp-1">
              {book.title}
            </h1>
          </GlassCard>
        </div>
      </div>

      {/* 阅读内容区 */}
      <div className="flex-1 px-4 py-6 overflow-y-auto">
        <div className="max-w-2xl mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentPage}
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -50 }}
              transition={{ duration: 0.3 }}
            >
              {/* 图片区域 */}
              <div className="relative mb-6">
                <GlassCard gradient className="p-4">
                  <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-white/50 relative">
                    {page.imageUrl ? (
                      <img
                        src={page.imageUrl}
                        alt={`Page ${currentPage + 1}`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-6xl">
                        🎨
                      </div>
                    )}

                    {/* 音频播放按钮 - 预生成音频 */}
                    {(page.audioDataCn || page.audioDataEn) && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <button
                          onClick={() =>
                            isPlaying
                              ? handlePauseAudio()
                              : handlePlayAudio(page.audioDataCn || page.audioDataEn || '')
                          }
                          className="w-16 h-16 rounded-full bg-white/90 backdrop-blur-sm shadow-lg flex items-center justify-center active:scale-95 transition-all hover:bg-white"
                        >
                          {isPlaying ? (
                            <Pause size={28} className="text-purple-600" />
                          ) : (
                            <Play size={28} className="text-purple-600 ml-1" />
                          )}
                        </button>
                      </div>
                    )}

                    {/* 流式 TTS 按钮 - 无预生成音频时显示 */}
                    {!(page.audioDataCn || page.audioDataEn) && page.textCn && getAccessToken() && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <button
                          onClick={() => setShowStreamingPlayer(!showStreamingPlayer)}
                          className="w-16 h-16 rounded-full bg-white/90 backdrop-blur-sm shadow-lg flex items-center justify-center active:scale-95 transition-all hover:bg-white"
                        >
                          <Volume2 size={28} className={showStreamingPlayer ? "text-green-600" : "text-purple-600"} />
                        </button>
                      </div>
                    )}
                  </div>
                </GlassCard>
              </div>

              {/* 文本区域 */}
              <GlassCard gradient className="p-6 mb-6">
                <p className="text-base text-gray-800 leading-relaxed mb-4">
                  {page.textCn}
                </p>
                <p className="text-sm text-gray-600 leading-relaxed italic">
                  {page.textEn}
                </p>
              </GlassCard>

              {/* 流式 TTS 播放器 */}
              {showStreamingPlayer && page.textCn && (
                <GlassCard gradient className="p-4 mb-6">
                  <StreamingAudioPlayer
                    text={page.textCn}
                    model="qwen3-tts-flash-realtime"
                    voice="Cherry"
                    token={getAccessToken() || undefined}
                    onComplete={() => setShowStreamingPlayer(false)}
                    style={{ backgroundColor: 'transparent', border: 'none' }}
                  />
                </GlassCard>
              )}

              {/* 页码指示 */}
              <div className="text-center text-white/70 text-sm mb-4">
                {currentPage + 1} / {book.pages.length}
              </div>

              {/* 导航按钮 */}
              <div className="flex items-center justify-between gap-4 mb-6">
                <button
                  onClick={prevPage}
                  disabled={currentPage === 0}
                  className="flex-1 bg-white/50 backdrop-blur-md text-gray-700 py-3 px-6 rounded-full flex items-center justify-center gap-2 disabled:opacity-30 active:scale-95 transition-all"
                >
                  <ChevronLeft size={20} />
                  上一页
                </button>
                <button
                  onClick={nextPage}
                  className="flex-1 bg-gradient-to-r from-blue-500 to-purple-500 text-white py-3 px-6 rounded-full flex items-center justify-center gap-2 active:scale-95 transition-all"
                >
                  {currentPage === book.pages.length - 1 ? '完成' : '下一页'}
                  <ChevronRight size={20} />
                </button>
              </div>

              {/* 反馈入口（在最后一页） */}
              {currentPage === book.pages.length - 1 && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                >
                  <GlassCard gradient className="p-6">
                    <p className="text-center text-gray-700 font-medium mb-4">
                      你喜欢这个故事吗？
                    </p>
                    <div className="flex gap-4">
                      <button
                        onClick={() => setShowFeedback(true)}
                        className="flex-1 bg-gradient-to-r from-pink-400 to-rose-400 text-white py-3 px-6 rounded-full flex items-center justify-center gap-2 active:scale-95 transition-all"
                      >
                        <Heart size={20} />
                        喜欢
                      </button>
                      <button
                        onClick={() => setShowFeedback(true)}
                        className="flex-1 bg-gradient-to-r from-gray-400 to-gray-500 text-white py-3 px-6 rounded-full flex items-center justify-center gap-2 active:scale-95 transition-all"
                      >
                        <HeartCrack size={20} />
                        不太喜欢
                      </button>
                    </div>
                  </GlassCard>
                </motion.div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* 反馈弹窗 */}
      <TagPickerModal
        isOpen={showFeedback}
        bookId={book.id}
        onClose={() => setShowFeedback(false)}
        onSubmit={() => {
          setShowFeedback(false);
          navigate('/gallery');
        }}
      />
    </div>
  );
}

