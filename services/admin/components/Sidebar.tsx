import {
  BookOpen,
  PlusCircle,
  LogOut,
  Settings,
  ChevronLeft,
  ChevronRight,
  X,
  ListChecks,
  Users,
  Layers,
  Tag as TagIcon,
  Beaker,
  Upload,
  Network,
  FileCode,
  FlaskConical,
  History,
  Mic
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface SidebarProps {
  currentPage: string;
  onPageChange: (page: any) => void;
  onLogout: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isMobile?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({ 
  currentPage, 
  onPageChange, 
  onLogout, 
  isCollapsed = false, 
  onToggleCollapse,
  isMobile = false,
  onCloseMobile
}: SidebarProps) {
  const menuGroups = [
    {
      title: '内容管理',
      items: [
        { id: 'books', label: '绘本列表', icon: BookOpen },
        { id: 'create', label: '创建绘本', icon: PlusCircle },
        { id: 'characters', label: '角色库', icon: Users },
        { id: 'voices', label: '声音管理', icon: Mic },
      ]
    },
    {
      title: '任务中心',
      items: [
        { id: 'tasks', label: '生成任务', icon: ListChecks },
        { id: 'batch-tasks', label: '批量任务', icon: Layers },
        { id: 'import-tasks', label: '导入任务', icon: Upload },
      ]
    },
    {
      title: '系统设置',
      items: [
        { id: 'tags', label: '标签管理', icon: TagIcon },
        { id: 'ai-settings', label: 'AI 设置', icon: Settings },
        { id: 'prompt-templates', label: '提示词模板', icon: FileCode },
        { id: 'tunnel-endpoints', label: '隧道节点', icon: Network },
      ]
    },
    {
      title: '开发调试',
      items: [
        { id: 'api-test', label: 'API 测试', icon: Beaker },
        { id: 'model-test', label: '模型测试', icon: FlaskConical },
        { id: 'model-test-history', label: '测试历史', icon: History },
      ]
    }
  ];

  return (
    <>
      {/* 移动端遮罩层 */}
      {isMobile && (
        <div 
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-40 transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      <aside className={cn(
        "h-screen glass-panel fixed left-0 top-0 flex flex-col z-50 transition-all duration-300 bg-white",
        isMobile ? (isCollapsed ? "-translate-x-full" : "translate-x-0 w-56") : (isCollapsed ? "w-16" : "w-56")
      )}>
        {/* 顶部 Logo 区 */}
        <div className={cn(
          "h-14 flex items-center justify-between px-4 border-b border-slate-100",
          isCollapsed && !isMobile ? "justify-center px-0" : ""
        )}>
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-8 h-8 bg-gradient-to-br from-primary to-primary-dark rounded-md flex-shrink-0 flex items-center justify-center shadow-sm text-white">
              <BookOpen className="w-5 h-5" />
            </div>
            {(!isCollapsed || isMobile) && (
              <div className="flex flex-col">
                <h1 className="text-sm font-bold text-slate-900 leading-none tracking-tight">
                  Magic Book
                </h1>
                <span className="text-[10px] text-slate-400 font-medium">Admin Panel</span>
              </div>
            )}
          </div>
          
          {/* 关闭按钮 (仅移动端) */}
          {isMobile && (
            <button onClick={onCloseMobile} className="p-1 text-slate-400 hover:text-slate-600">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* 导航菜单 */}
        <nav className="flex-1 px-3 py-4 space-y-6 overflow-y-auto scrollbar-none">
          {menuGroups.map((group, groupIndex) => (
            <div key={group.title}>
              {(!isCollapsed || isMobile) && (
                <h3 className="px-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                  {group.title}
                </h3>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentPage === item.id || (item.id === 'books' && currentPage === 'edit');
                  
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        onPageChange(item.id);
                        if (isMobile) onCloseMobile?.();
                      }}
                      className={cn(
                        "w-full flex items-center rounded-md transition-all duration-200 group relative text-xs font-medium",
                        isCollapsed && !isMobile ? "justify-center py-2.5" : "gap-3 px-2.5 py-2 justify-start",
                        isActive 
                          ? "bg-primary text-white shadow-sm shadow-primary/20" 
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      )}
                      title={isCollapsed && !isMobile ? item.label : undefined}
                    >
                      <Icon className={cn(
                        "w-4 h-4 flex-shrink-0 transition-transform duration-200",
                        isActive ? "text-white" : "text-slate-400 group-hover:text-slate-600",
                      )} />
                      {(!isCollapsed || isMobile) && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* 底部折叠按钮 & 用户信息 */}
        <div className="p-3 border-t border-slate-100 bg-slate-50/50">
           {/* 折叠按钮 (仅桌面端) */}
           {!isMobile && onToggleCollapse && (
            <button 
              onClick={onToggleCollapse}
              className={cn(
                "w-full flex items-center justify-center p-2 mb-2 rounded-md hover:bg-slate-200/50 text-slate-400 hover:text-slate-600 transition-colors",
                isCollapsed ? "" : "bg-white border border-slate-200 shadow-sm"
              )}
            >
              {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          )}

          <div className={cn(
            "flex items-center gap-3 transition-all duration-300",
            isCollapsed && !isMobile ? "justify-center" : ""
          )}>
            <div className="w-8 h-8 rounded-full bg-slate-200 flex-shrink-0 flex items-center justify-center border border-white ring-1 ring-slate-100">
              <span className="text-xs font-bold text-slate-600">A</span>
            </div>
            {(!isCollapsed || isMobile) && (
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">Administrator</p>
                <div 
                  onClick={onLogout}
                  className="text-[10px] text-slate-500 hover:text-red-500 cursor-pointer flex items-center gap-1 transition-colors"
                >
                  <LogOut className="w-3 h-3" />
                  <span>退出登录</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}

