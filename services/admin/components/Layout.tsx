import React, { useState, useEffect } from 'react';
import { Sidebar } from './Sidebar';
import { Menu, Sparkles } from 'lucide-react';

interface LayoutProps {
  children: React.ReactNode;
  currentPage: string;
  onPageChange: (page: any) => void;
  onLogout: () => void;
}

export function Layout({ children, currentPage, onPageChange, onLogout }: LayoutProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // 监听屏幕尺寸
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) {
        setIsCollapsed(true);
      } else if (window.innerWidth < 1024) {
        setIsCollapsed(true);
      }
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex relative overflow-hidden">
      {/* 背景装饰元素 - 用于体现毛玻璃效果 */}
      <div className="absolute top-[-10%] left-[-5%] w-[40%] h-[40%] bg-primary/10 rounded-full blur-[80px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-5%] w-[40%] h-[40%] bg-magic/10 rounded-full blur-[80px] pointer-events-none" />
      <div className="absolute top-[20%] right-[10%] w-[30%] h-[30%] bg-primary/5 rounded-full blur-[100px] pointer-events-none" />

      {/* 移动端顶部状态栏 */}
      <header className="md:hidden fixed top-0 left-0 right-0 h-14 glass-panel z-30 flex items-center justify-between px-3">
        <div className="flex items-center gap-1.5">
          <div className="w-7 h-7 bg-primary rounded-lg flex items-center justify-center">
            <Sparkles className="text-white w-4 h-4" />
          </div>
          <span className="font-black text-sm text-slate-900">Magic Book</span>
        </div>
        <button 
          onClick={() => setIsMobileOpen(true)}
          className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
      </header>

      <Sidebar 
        currentPage={currentPage} 
        onPageChange={onPageChange} 
        onLogout={onLogout}
        isCollapsed={isMobile ? !isMobileOpen : isCollapsed}
        onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
        isMobile={isMobile}
        onCloseMobile={() => setIsMobileOpen(false)}
      />

      <main className={`flex-1 transition-all duration-300 relative z-10 ${
        isMobile ? 'pt-14 px-1.5 pb-2' : (isCollapsed ? 'ml-14 p-2 lg:p-3' : 'ml-48 p-2 lg:p-3')
      }`}>
        <div className="max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}

