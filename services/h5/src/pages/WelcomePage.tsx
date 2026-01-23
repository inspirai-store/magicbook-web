import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';

/**
 * 欢迎页面
 * 使用从 UI 设计稿提取的图片资源
 */
export default function WelcomePage() {
  const navigate = useNavigate();

  return (
    <div 
      className="min-h-screen bg-cover bg-center flex flex-col items-center px-6 overflow-hidden relative"
      style={{ 
        backgroundImage: 'url(/images/welcome-bg.png)',
        paddingTop: 'calc(3rem + env(safe-area-inset-top))', // pt-12 + safe area
        paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' // pb-8 + safe area
      }}
    >
      {/* 主标题图片 */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8 }}
        className="mt-4 mb-10 w-full max-w-[340px]"
      >
        <img 
          src="/images/welcome-title.png" 
          alt="奇妙的绘本世界 Wonderful Story World" 
          className="w-full drop-shadow-xl"
        />
      </motion.div>

      {/* 中心插图区域 */}
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 1, delay: 0.2 }}
        className="mb-8"
      >
        <div className="relative">
          <img
            src="/images/welcome-illustration.png"
            alt="Welcome Illustration"
            className="w-[300px] h-[300px] object-contain animate-float"
          />
        </div>
      </motion.div>

      {/* 标语区域 */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, delay: 0.4 }}
        className="mb-12 w-full max-w-[320px] mt-5 px-4"
      >
        <div className="relative bg-white/90 backdrop-blur-sm rounded-2xl py-3 px-6 shadow-lg border border-white/50">
          {/* 小三角形 */}
          <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-b-[8px] border-b-white/90"></div>
          <p className="text-[#6B4E9A] font-bold text-center text-lg tracking-wider">
            探索精彩故事，分享阅读乐趣
          </p>
        </div>
      </motion.div>

      {/* 导航按钮组 */}
      <div className="flex justify-between gap-4 w-full max-w-lg mt-auto pb-10 px-4">
        <NavigationButton
          image="/images/nav-gallery.png"
          label="绘本馆"
          delay={0.6}
          onClick={() => navigate('/gallery')}
        />
        <NavigationButton
          image="/images/nav-favorites.png"
          label="我的喜欢"
          delay={0.7}
          onClick={() => navigate('/favorites')}
        />
        <NavigationButton
          image="/images/nav-feedback.png"
          label="意见反馈"
          delay={0.8}
          onClick={() => navigate('/feedback-history')}
        />
      </div>
    </div>
  );
}

interface NavigationButtonProps {
  image: string;
  label: string;
  delay: number;
  onClick: () => void;
}

function NavigationButton({ image, label, delay, onClick }: NavigationButtonProps) {
  return (
    <motion.div
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 20, delay }}
      className="flex flex-col items-center flex-1 gap-2"
    >
      <button
        onClick={onClick}
        className="w-full aspect-square hover:scale-110 transition-transform duration-300 active:scale-90"
      >
        <img src={image} alt={label} className="w-full h-full object-contain drop-shadow-md" />
      </button>
      <span className="text-[#6B4E9A] font-bold text-sm bg-white/60 px-3 py-0.5 rounded-full shadow-sm whitespace-nowrap">
        {label}
      </span>
    </motion.div>
  );
}
