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
    <div className="min-h-screen bg-slate-50 flex relative overflow-hidden font-sans text-slate-900">
      {/* 极简背景 - 仅保留极淡的渐变 */}
      <div className="fixed inset-0 bg-gradient-to-br from-slate-50 to-slate-100 -z-10" />

      {/* 移动端顶部状态栏 */}
      <header className="md:hidden fixed top-0 left-0 right-0 h-14 bg-white border-b border-slate-200 z-30 flex items-center justify-between px-4 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-gradient-to-br from-primary to-primary-dark rounded-md flex items-center justify-center text-white shadow-sm">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="font-bold text-sm text-slate-900 tracking-tight">Magic Book</span>
        </div>
        <button 
          onClick={() => setIsMobileOpen(true)}
          className="p-2 text-slate-500 hover:bg-slate-50 rounded-md transition-colors border border-transparent hover:border-slate-200"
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
        isMobile ? 'pt-14 px-4 pb-6' : (isCollapsed ? 'ml-16 p-6' : 'ml-56 p-8')
      }`}>
        <div className="max-w-[1600px] mx-auto space-y-6">
          {children}
        </div>
      </main>
    </div>
  );
}

