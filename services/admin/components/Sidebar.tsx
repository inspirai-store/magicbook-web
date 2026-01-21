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
  const menuItems = [
    { id: 'books', label: '绘本列表', icon: BookOpen },
    { id: 'create', label: '创建绘本', icon: PlusCircle },
    { id: 'characters', label: '角色库', icon: Users },
    { id: 'tasks', label: '生成任务', icon: ListChecks },
    { id: 'batch-tasks', label: '批任务', icon: Layers },
    { id: 'import-tasks', label: '导入任务', icon: Upload },
    { id: 'tags', label: '标签管理', icon: TagIcon },
    { id: 'api-test', label: 'API 测试', icon: Beaker },
    { id: 'model-test', label: '模型测试', icon: FlaskConical },
    { id: 'model-test-history', label: '测试历史', icon: History },
    { id: 'tunnel-endpoints', label: '隧道节点', icon: Network },
    { id: 'voices', label: '声音管理', icon: Mic },
    { id: 'ai-settings', label: 'AI 设置', icon: Settings },
    { id: 'prompt-templates', label: '提示词模板', icon: FileCode },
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
        "h-screen glass-panel fixed left-0 top-0 flex flex-col z-50 transition-all duration-300",
        isMobile ? (isCollapsed ? "-translate-x-full" : "translate-x-0 w-48") : (isCollapsed ? "w-14" : "w-48")
      )}>
        {/* 顶部 Logo 区 */}
        <div className={cn(
          "px-3 py-2 flex items-center justify-between border-b border-slate-100",
          isCollapsed && !isMobile ? "flex-col gap-1" : "flex-row"
        )}>
          <div className="flex items-center gap-2 overflow-hidden">
            <div className="w-7 h-7 bg-white rounded-lg flex-shrink-0 flex items-center justify-center border border-slate-200 overflow-hidden shadow-sm">
              <img src="/logo-192x192.png" alt="Magic Book" className="w-5 h-5 object-contain" />
            </div>
            {(!isCollapsed || isMobile) && (
              <h1 className="text-sm font-black text-slate-900 truncate tracking-tight">
                Magic Book
              </h1>
            )}
          </div>
          
          {/* 折叠按钮 (仅桌面端) */}
          {!isMobile && onToggleCollapse && (
            <button 
              onClick={onToggleCollapse}
              className="p-1 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
            >
              {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
            </button>
          )}

          {/* 关闭按钮 (仅移动端) */}
          {isMobile && (
            <button onClick={onCloseMobile} className="p-1.5 text-slate-400">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* 导航菜单 */}
        <nav className="flex-1 px-1.5 py-2 space-y-0.5 overflow-y-auto">
          {menuItems.map((item) => {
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
                  "w-full flex items-center rounded-lg transition-all duration-200 group relative text-xs",
                  isCollapsed && !isMobile ? "justify-center px-0 py-2" : "gap-2 px-2 py-1.5 justify-start",
                  isActive 
                    ? "bg-primary/5 text-primary border border-primary/20" 
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900 border border-transparent"
                )}
                title={isCollapsed && !isMobile ? item.label : undefined}
              >
                <Icon className={cn(
                  "w-4 h-4 flex-shrink-0 transition-transform duration-200",
                  isActive ? "text-primary" : "text-slate-400 group-hover:text-slate-900",
                  isCollapsed && !isMobile ? "group-hover:scale-110" : ""
                )} />
                {(!isCollapsed || isMobile) && (
                  <span className="font-bold truncate">{item.label}</span>
                )}
                {/* 折叠时的激活指示器 */}
                {isActive && isCollapsed && !isMobile && (
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-primary rounded-r-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* 底部用户信息 */}
        <div className="p-1.5 mt-auto border-t border-slate-100">
          <div className={cn(
            "rounded-lg p-1.5 flex items-center gap-2 transition-all duration-300",
            isCollapsed && !isMobile 
              ? "flex-col justify-center gap-3 bg-transparent border-transparent" 
              : "flex-row bg-slate-50/50 border border-slate-100"
          )}>
            <div className="w-7 h-7 rounded-lg bg-primary flex-shrink-0 flex items-center justify-center text-white text-[10px] font-bold border border-primary/10 shadow-sm">
              A
            </div>
            {(!isCollapsed || isMobile) && (
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-bold text-slate-900 truncate leading-tight">管理员</p>
                <p className="text-[9px] text-slate-400 truncate leading-tight">admin@magic.book</p>
              </div>
            )}
            <button
              onClick={onLogout}
              className={cn(
                "p-1.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all",
                isCollapsed && !isMobile ? "w-7 h-7 flex items-center justify-center" : ""
              )}
              title="退出登录"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

