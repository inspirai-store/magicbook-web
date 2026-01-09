/**
 * 端点浏览器组件
 * 左侧栏，按分类展示所有 API 端点
 */

import React, { useState, useMemo } from 'react';
import {
  Search,
  ChevronDown,
  ChevronRight,
  Shield,
  Users,
  User,
  BookOpen,
  Heart,
  MessageSquare,
  Clock,
  Search as SearchIcon,
  Settings,
  Library,
  Zap,
  Activity,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ENDPOINT_CATEGORIES, EndpointDefinition, EndpointCategory } from '../../src/api-test';

// 图标映射
const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Shield,
  Users,
  User,
  BookOpen,
  Heart,
  MessageSquare,
  Clock,
  Search: SearchIcon,
  Settings,
  Library,
  Zap,
  Activity,
};

// HTTP 方法颜色
const METHOD_COLORS: Record<string, string> = {
  GET: 'bg-emerald-100 text-emerald-700',
  POST: 'bg-blue-100 text-blue-700',
  PUT: 'bg-amber-100 text-amber-700',
  DELETE: 'bg-rose-100 text-rose-700',
  PATCH: 'bg-purple-100 text-purple-700',
};

interface EndpointBrowserProps {
  onSelect: (endpoint: EndpointDefinition) => void;
  selectedId?: string;
}

export function EndpointBrowser({ onSelect, selectedId }: EndpointBrowserProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    new Set(['c-auth', 'c-books']) // 默认展开常用分类
  );

  // 过滤端点
  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return ENDPOINT_CATEGORIES;

    const query = searchQuery.toLowerCase();
    return ENDPOINT_CATEGORIES.map(cat => ({
      ...cat,
      endpoints: cat.endpoints.filter(
        e =>
          e.name.toLowerCase().includes(query) ||
          e.path.toLowerCase().includes(query) ||
          e.description?.toLowerCase().includes(query)
      ),
    })).filter(cat => cat.endpoints.length > 0);
  }, [searchQuery]);

  // 切换分类展开状态
  const toggleCategory = (categoryId: string) => {
    setExpandedCategories(prev => {
      const next = new Set(prev);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next;
    });
  };

  return (
    <div className="h-full flex flex-col bg-white rounded-lg border border-slate-200 overflow-hidden">
      {/* 标题和搜索 */}
      <div className="p-3 border-b border-slate-100">
        <h3 className="text-xs font-black text-slate-900 mb-2">API 端点</h3>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="搜索端点..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
        </div>
      </div>

      {/* 端点列表 */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredCategories.map(category => (
          <CategorySection
            key={category.id}
            category={category}
            expanded={expandedCategories.has(category.id)}
            onToggle={() => toggleCategory(category.id)}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        ))}

        {filteredCategories.length === 0 && (
          <div className="text-center py-8 text-slate-400">
            <SearchIcon className="w-6 h-6 mx-auto mb-2 opacity-50" />
            <p className="text-xs">未找到匹配的端点</p>
          </div>
        )}
      </div>

      {/* 统计 */}
      <div className="p-2 border-t border-slate-100 text-[10px] text-slate-400 text-center">
        共 {ENDPOINT_CATEGORIES.reduce((sum, c) => sum + c.endpoints.length, 0)} 个端点
      </div>
    </div>
  );
}

// 分类区块
interface CategorySectionProps {
  category: EndpointCategory;
  expanded: boolean;
  onToggle: () => void;
  selectedId?: string;
  onSelect: (endpoint: EndpointDefinition) => void;
}

function CategorySection({
  category,
  expanded,
  onToggle,
  selectedId,
  onSelect,
}: CategorySectionProps) {
  const IconComponent = ICON_MAP[category.icon] || Activity;

  return (
    <div className="rounded-lg overflow-hidden">
      {/* 分类标题 */}
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-2 px-2 py-1.5 text-left hover:bg-slate-50 rounded-lg transition-colors"
      >
        {expanded ? (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
        )}
        <IconComponent className={`w-3.5 h-3.5 ${category.color} flex-shrink-0`} />
        <span className="text-xs font-bold text-slate-700 flex-1">{category.name}</span>
        <span className="text-[10px] text-slate-400">{category.endpoints.length}</span>
      </button>

      {/* 端点列表 */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="overflow-hidden"
          >
            <div className="pl-4 pr-1 py-1 space-y-0.5">
              {category.endpoints.map(endpoint => (
                <EndpointItem
                  key={endpoint.id}
                  endpoint={endpoint}
                  selected={selectedId === endpoint.id}
                  onSelect={() => onSelect(endpoint)}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// 端点项
interface EndpointItemProps {
  endpoint: EndpointDefinition;
  selected: boolean;
  onSelect: () => void;
}

function EndpointItem({ endpoint, selected, onSelect }: EndpointItemProps) {
  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-all ${
        selected
          ? 'bg-primary/10 border border-primary/20'
          : 'hover:bg-slate-50 border border-transparent'
      }`}
    >
      <span
        className={`px-1.5 py-0.5 text-[9px] font-bold rounded ${
          METHOD_COLORS[endpoint.method]
        }`}
      >
        {endpoint.method}
      </span>
      <span
        className={`text-xs truncate flex-1 ${
          selected ? 'text-primary font-medium' : 'text-slate-600'
        }`}
        title={endpoint.name}
      >
        {endpoint.name}
      </span>
    </button>
  );
}

export default EndpointBrowser;
