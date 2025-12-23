/**
 * 布局组件
 * 包含顶部导航栏、用户登录状态、收藏入口
 */

import React from 'react';
import { CUser } from '@yuni-ai/core';

interface LayoutProps {
  children: React.ReactNode;
  onGoToFavorites?: () => void;
  onGoHome?: () => void;
  user?: CUser | null;
  onLogin?: () => void;
  onLogout?: () => void;
}

const Layout: React.FC<LayoutProps> = ({ 
  children, 
  onGoToFavorites, 
  onGoHome,
  user,
  onLogin,
  onLogout
}) => {
  return (
    <div className="min-h-screen flex flex-col items-center p-2 md:p-4 bg-gradient-to-b from-orange-50 to-white">
      <header className="mb-4 w-full max-w-5xl flex flex-col md:flex-row items-center justify-between gap-2">
        <div 
          onClick={onGoHome}
          className="cursor-pointer text-center md:text-left transition-transform hover:scale-105 active:scale-95"
        >
          <h1 className="text-2xl md:text-3xl font-bold text-orange-500 mb-1 drop-shadow-sm flex items-center justify-center md:justify-start gap-1">
            ✨ 奇幻绘本 ✨
          </h1>
          <p className="text-gray-600 font-medium italic text-xs">每一个故事都是独一无二的冒险</p>
        </div>
        
        <div className="flex items-center gap-2">
          {/* 收藏入口 */}
          <button 
            onClick={onGoToFavorites}
            className="flex items-center gap-1 px-3 py-1.5 bg-white border border-orange-100 rounded-lg shadow-sm text-orange-600 text-sm font-medium hover:bg-orange-50 transition-all active:scale-95"
          >
            💝 收藏
          </button>

          {/* 用户登录状态 */}
          {user ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-2 py-1.5 bg-white border border-gray-200 rounded-lg">
                {user.avatar_url ? (
                  <img src={user.avatar_url} alt="" className="w-5 h-5 rounded-full" />
                ) : (
                  <div className="w-5 h-5 rounded-full bg-orange-100 flex items-center justify-center text-[10px]">
                    {user.nickname?.charAt(0) || '👤'}
                  </div>
                )}
                <span className="text-xs text-gray-700 max-w-[80px] truncate">{user.nickname}</span>
              </div>
              <button
                onClick={onLogout}
                className="text-xs text-gray-400 hover:text-gray-600"
              >
                退出
              </button>
            </div>
          ) : (
            <button 
              onClick={onLogin}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-green-500 text-white rounded-lg shadow-sm text-sm font-medium hover:bg-green-600 transition-all active:scale-95"
            >
              微信登录
            </button>
          )}
        </div>
      </header>
      
      <main className="w-full max-w-5xl flex-grow">
        {children}
      </main>
      
      <footer className="mt-4 text-gray-400 text-xs py-2 border-t border-gray-100 w-full text-center">
        © 2024 奇幻绘本 - 用 AI 点亮每个孩子的想象力
      </footer>
    </div>
  );
};

export default Layout;
