/**
 * 管理后台侧边栏导航
 */

import React from 'react';

// 菜单项类型
export interface MenuItem {
  key: string;
  label: string;
  icon?: string;
  path: string;
}

// 菜单配置
export const menuItems: MenuItem[] = [
  {
    key: 'books',
    label: '绘本管理',
    icon: '📚',
    path: '/books',
  },
  {
    key: 'import-tasks',
    label: '导入任务',
    icon: '📦',
    path: '/import-tasks',
  },
  {
    key: 'characters',
    label: '角色形象库',
    icon: '👤',
    path: '/characters',
  },
  {
    key: 'batch-tasks',
    label: '批量任务',
    icon: '⚙️',
    path: '/batch-tasks',
  },
  {
    key: 'tags',
    label: '标签管理',
    icon: '🏷️',
    path: '/tags',
  },
  {
    key: 'ai-settings',
    label: 'AI 设置',
    icon: '🤖',
    path: '/ai-settings',
  },
  {
    key: 'tunnel-endpoints',
    label: '隧道节点',
    icon: '🔗',
    path: '/tunnel-endpoints',
  },
  {
    key: 'voices',
    label: '声音管理',
    icon: '🎤',
    path: '/voices',
  },
];

interface SidebarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ currentPath, onNavigate }) => {
  return (
    <div
      className="sidebar"
      style={{
        width: '200px',
        backgroundColor: '#001529',
        color: '#fff',
        minHeight: '100vh',
        padding: '16px 0',
      }}
    >
      {/* Logo 区域 */}
      <div
        style={{
          padding: '16px 24px',
          marginBottom: '16px',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
        }}
      >
        <h2 style={{ margin: 0, fontSize: '18px', color: '#fff' }}>
          📖 Magic Book
        </h2>
        <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)', marginTop: '4px' }}>
          管理后台
        </div>
      </div>

      {/* 菜单列表 */}
      <nav>
        {menuItems.map((item) => {
          const isActive = currentPath === item.path;
          return (
            <div
              key={item.key}
              onClick={() => onNavigate(item.path)}
              style={{
                padding: '12px 24px',
                cursor: 'pointer',
                backgroundColor: isActive ? '#1890ff' : 'transparent',
                color: isActive ? '#fff' : 'rgba(255,255,255,0.65)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                if (!isActive) {
                  e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)';
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }
              }}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </div>
          );
        })}
      </nav>
    </div>
  );
};

export default Sidebar;
