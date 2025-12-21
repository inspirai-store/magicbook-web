import React from 'react';
import { Sidebar } from './Sidebar';

interface LayoutProps {
  children: React.ReactNode;
  currentPage: string;
  onPageChange: (page: any) => void;
  onLogout: () => void;
}

export function Layout({ children, currentPage, onPageChange, onLogout }: LayoutProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex relative overflow-hidden">
      {/* 背景装饰元素 - 用于体现毛玻璃效果 */}
      <div className="absolute top-[-10%] left-[-5%] w-[40%] h-[40%] bg-primary/10 rounded-full blur-[80px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-5%] w-[40%] h-[40%] bg-magic/10 rounded-full blur-[80px] pointer-events-none" />
      <div className="absolute top-[20%] right-[10%] w-[30%] h-[30%] bg-primary/5 rounded-full blur-[100px] pointer-events-none" />

      <Sidebar 
        currentPage={currentPage} 
        onPageChange={onPageChange} 
        onLogout={onLogout} 
      />
      <main className="flex-1 ml-64 p-8 min-h-screen relative z-10">
        <div className="max-w-6xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}

