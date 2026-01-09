/**
 * 响应查看器组件
 * 展示：状态码、耗时、Headers、Body（JSON 格式化）
 * 支持点击值快速提取为变量
 */

import { useState, useMemo, useEffect } from 'react';
import { Inbox, Copy, Check, Plus, ChevronDown, ChevronRight, AlertCircle } from 'lucide-react';
import { TestResult, formatBytes } from '../../src/api-test';

// 状态码颜色
const STATUS_COLORS: Record<string, string> = {
  '2': 'bg-emerald-100 text-emerald-700', // 2xx
  '3': 'bg-blue-100 text-blue-700',       // 3xx
  '4': 'bg-amber-100 text-amber-700',     // 4xx
  '5': 'bg-rose-100 text-rose-700',       // 5xx
};

interface ResponseViewerProps {
  result: TestResult | null;
  onExtractVariable: (name: string, value: string, jsonPath: string) => void;
}

export function ResponseViewer({ result, onExtractVariable }: ResponseViewerProps) {
  const [activeTab, setActiveTab] = useState<'body' | 'headers'>('body');
  const [copied, setCopied] = useState(false);

  // 解析响应体
  const parsedBody = useMemo(() => {
    if (!result?.response?.body) return null;
    try {
      return JSON.parse(result.response.body);
    } catch {
      return null;
    }
  }, [result?.response?.body]);

  // 复制响应
  const copyResponse = async () => {
    if (!result?.response?.body) return;
    await navigator.clipboard.writeText(result.response.body);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // 空状态
  if (!result) {
    return (
      <div className="flex-1 bg-white rounded-lg border border-slate-200 flex items-center justify-center">
        <div className="text-center text-slate-400">
          <Inbox className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p className="text-xs font-medium">发送请求后查看响应</p>
        </div>
      </div>
    );
  }

  // 错误状态
  if (result.error) {
    return (
      <div className="flex-1 bg-white rounded-lg border border-slate-200 flex items-center justify-center">
        <div className="text-center text-rose-500">
          <AlertCircle className="w-8 h-8 mx-auto mb-2" />
          <p className="text-xs font-medium">{result.error}</p>
          <p className="text-[10px] text-slate-400 mt-1">耗时：{result.duration}ms</p>
        </div>
      </div>
    );
  }

  const statusColor = STATUS_COLORS[String(result.response?.status)[0]] || 'bg-slate-100 text-slate-700';

  return (
    <div className="flex-1 bg-white rounded-lg border border-slate-200 flex flex-col overflow-hidden">
      {/* 状态栏 */}
      <div className="px-3 py-2 border-b border-slate-100 flex items-center gap-3">
        {/* 状态码 */}
        <span className={`px-2 py-0.5 text-xs font-bold rounded ${statusColor}`}>
          {result.response?.status} {result.response?.statusText}
        </span>

        {/* 耗时 */}
        <span className="text-[10px] text-slate-400 font-mono">
          {result.duration}ms
        </span>

        {/* 大小 */}
        <span className="text-[10px] text-slate-400 font-mono">
          {formatBytes(result.response?.size || 0)}
        </span>

        <div className="flex-1" />

        {/* Tab 切换 */}
        <div className="flex gap-1">
          {['body', 'headers'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab as 'body' | 'headers')}
              className={`px-2 py-1 text-[10px] font-bold rounded transition-colors ${
                activeTab === tab
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              {tab === 'body' ? 'Body' : 'Headers'}
            </button>
          ))}
        </div>

        {/* 复制按钮 */}
        <button
          onClick={copyResponse}
          className="p-1 text-slate-400 hover:text-slate-600 transition-colors"
          title="复制响应"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-500" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* 内容区 */}
      <div className="flex-1 overflow-auto p-3">
        {activeTab === 'body' && (
          parsedBody ? (
            <JsonViewer
              data={parsedBody}
              path=""
              onExtractVariable={onExtractVariable}
            />
          ) : (
            <pre className="text-xs font-mono text-slate-600 whitespace-pre-wrap break-all">
              {result.response?.body || '(空响应)'}
            </pre>
          )
        )}

        {activeTab === 'headers' && (
          <HeadersTable headers={result.response?.headers || {}} />
        )}
      </div>

      {/* 提取的变量 */}
      {result.extractedVariables && Object.keys(result.extractedVariables).length > 0 && (
        <div className="px-3 py-2 border-t border-slate-100 bg-emerald-50/50">
          <div className="flex items-center gap-2 text-[10px]">
            <span className="font-bold text-emerald-700">已提取变量：</span>
            {Object.entries(result.extractedVariables).map(([name, value]) => (
              <span key={name} className="px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded font-mono">
                {name} = {String(value).slice(0, 20)}{String(value).length > 20 ? '...' : ''}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// JSON 查看器
interface JsonViewerProps {
  data: unknown;
  path: string;
  level?: number;
  onExtractVariable: (name: string, value: string, jsonPath: string) => void;
}

function JsonViewer({ data, path, level = 0, onExtractVariable }: JsonViewerProps) {
  const [collapsed, setCollapsed] = useState(level > 2);
  const [showExtract, setShowExtract] = useState<string | null>(null);

  if (data === null) {
    return <span className="text-slate-400 font-mono text-xs">null</span>;
  }

  if (typeof data === 'boolean') {
    return <span className="text-purple-600 font-mono text-xs">{String(data)}</span>;
  }

  if (typeof data === 'number') {
    return <span className="text-blue-600 font-mono text-xs">{data}</span>;
  }

  if (typeof data === 'string') {
    const isLong = data.length > 100;
    const displayValue = isLong ? data.slice(0, 100) + '...' : data;

    return (
      <span
        className="text-emerald-600 font-mono text-xs group relative cursor-pointer hover:bg-emerald-50 rounded px-0.5"
        onClick={() => setShowExtract(path)}
        title="点击提取为变量"
      >
        "{displayValue}"
        {showExtract === path && (
          <ExtractPopover
            value={data}
            path={path}
            onExtract={(name) => {
              onExtractVariable(name, data, path);
              setShowExtract(null);
            }}
            onClose={() => setShowExtract(null)}
          />
        )}
      </span>
    );
  }

  if (Array.isArray(data)) {
    if (data.length === 0) {
      return <span className="text-slate-400 font-mono text-xs">[]</span>;
    }

    return (
      <span className="font-mono text-xs">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="inline-flex items-center text-slate-400 hover:text-slate-600"
        >
          {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
        <span className="text-slate-400">[</span>
        {collapsed ? (
          <span className="text-slate-400"> {data.length} items ]</span>
        ) : (
          <>
            <div className="pl-4">
              {data.map((item, index) => (
                <div key={index}>
                  <JsonViewer
                    data={item}
                    path={path ? `${path}[${index}]` : `[${index}]`}
                    level={level + 1}
                    onExtractVariable={onExtractVariable}
                  />
                  {index < data.length - 1 && <span className="text-slate-400">,</span>}
                </div>
              ))}
            </div>
            <span className="text-slate-400">]</span>
          </>
        )}
      </span>
    );
  }

  if (typeof data === 'object') {
    const entries = Object.entries(data);
    if (entries.length === 0) {
      return <span className="text-slate-400 font-mono text-xs">{'{}'}</span>;
    }

    return (
      <span className="font-mono text-xs">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="inline-flex items-center text-slate-400 hover:text-slate-600"
        >
          {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
        <span className="text-slate-400">{'{'}</span>
        {collapsed ? (
          <span className="text-slate-400"> {entries.length} fields {'}'}</span>
        ) : (
          <>
            <div className="pl-4">
              {entries.map(([key, value], index) => (
                <div key={key}>
                  <span className="text-rose-600">"{key}"</span>
                  <span className="text-slate-400">: </span>
                  <JsonViewer
                    data={value}
                    path={path ? `${path}.${key}` : key}
                    level={level + 1}
                    onExtractVariable={onExtractVariable}
                  />
                  {index < entries.length - 1 && <span className="text-slate-400">,</span>}
                </div>
              ))}
            </div>
            <span className="text-slate-400">{'}'}</span>
          </>
        )}
      </span>
    );
  }

  return <span className="text-slate-600 font-mono text-xs">{String(data)}</span>;
}

// 提取变量弹窗
interface ExtractPopoverProps {
  value: string;
  path: string;
  onExtract: (name: string) => void;
  onClose: () => void;
}

function ExtractPopover({ path, onExtract, onClose }: ExtractPopoverProps) {
  const [name, setName] = useState(() => {
    // 根据路径自动生成变量名
    const parts = path.split('.');
    const lastPart = parts[parts.length - 1];
    return lastPart.replace(/\[\d+\]/g, '').replace(/[^a-zA-Z0-9_]/g, '_');
  });

  // ESC 键关闭弹窗
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (name.trim()) {
      onExtract(name.trim());
    }
  };

  return (
    <div
      className="absolute z-10 left-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-slate-200 p-2 min-w-[200px]"
      onClick={e => e.stopPropagation()}
    >
      <form onSubmit={handleSubmit}>
        <div className="text-[10px] text-slate-500 mb-1">提取为变量</div>
        <div className="flex gap-1">
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="变量名"
            className="flex-1 px-2 py-1 text-xs border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-primary/20"
            autoFocus
          />
          <button
            type="submit"
            className="px-2 py-1 bg-primary text-white text-xs rounded hover:bg-primary/90"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="text-[9px] text-slate-400 mt-1 truncate" title={path}>
          路径: {path}
        </div>
      </form>
    </div>
  );
}

// 响应头表格
interface HeadersTableProps {
  headers: Record<string, string>;
}

function HeadersTable({ headers }: HeadersTableProps) {
  const entries = Object.entries(headers);

  if (entries.length === 0) {
    return <div className="text-xs text-slate-400 text-center py-4">无响应头</div>;
  }

  return (
    <div className="space-y-1">
      {entries.map(([key, value]) => (
        <div key={key} className="flex gap-2 text-xs">
          <span className="text-slate-500 font-medium min-w-[120px]">{key}:</span>
          <span className="text-slate-700 font-mono break-all">{value}</span>
        </div>
      ))}
    </div>
  );
}

export default ResponseViewer;
