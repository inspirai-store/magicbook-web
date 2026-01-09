/**
 * API 测试页面
 * 可视化 API 测试工具，支持变量连续性和场景测试
 */

import { useState, useCallback, useEffect } from 'react';
import { Beaker, Variable, History, Trash2, RefreshCw } from 'lucide-react';
import { EndpointBrowser } from '../components/api-test/EndpointBrowser';
import { RequestBuilder } from '../components/api-test/RequestBuilder';
import { ResponseViewer } from '../components/api-test/ResponseViewer';
import { VariablePanel } from '../components/api-test/VariablePanel';
import {
  EndpointDefinition,
  SessionVariable,
  TestResult,
  RequestConfig,
  executeRequest,
  mergeVariables,
  loadVariables,
  saveVariables,
  loadHistory,
  saveHistory,
  TestHistory,
} from '../src/api-test';

export function APITestPage() {
  // 选中的端点
  const [selectedEndpoint, setSelectedEndpoint] = useState<EndpointDefinition | null>(null);

  // 会话变量
  const [variables, setVariables] = useState<SessionVariable[]>([]);

  // 当前测试结果
  const [currentResult, setCurrentResult] = useState<TestResult | null>(null);

  // 执行状态
  const [executing, setExecuting] = useState(false);

  // 右侧面板 tab
  const [rightTab, setRightTab] = useState<'variables' | 'history'>('variables');

  // 执行历史
  const [history, setHistory] = useState<TestHistory[]>([]);

  // 加载持久化数据
  useEffect(() => {
    setVariables(loadVariables());
    setHistory(loadHistory());
  }, []);

  // 保存变量到 localStorage
  useEffect(() => {
    if (variables.length > 0) {
      saveVariables(variables);
    }
  }, [variables]);

  // 保存历史到 localStorage
  useEffect(() => {
    if (history.length > 0) {
      saveHistory(history);
    }
  }, [history]);

  // 执行请求
  const handleExecute = useCallback(async (config: RequestConfig) => {
    setExecuting(true);
    setCurrentResult(null);

    try {
      // 获取认证 token
      const adminToken = localStorage.getItem('admin_token') || undefined;

      // 执行请求
      const result = await executeRequest(config, variables, {
        adminToken,
        timeout: 30000,
      });

      setCurrentResult(result);

      // 如果有自动提取的变量，合并到变量池
      if (result.extractedVariables && Object.keys(result.extractedVariables).length > 0) {
        const extractedVars: SessionVariable[] = Object.entries(result.extractedVariables).map(
          ([name, value]) => ({
            name,
            value: String(value),
            source: 'extracted' as const,
            extractedFrom: config.path,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          })
        );
        setVariables(prev => mergeVariables(prev, extractedVars));
      }

      // 添加到历史
      const historyItem: TestHistory = {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        request: config,
        result,
      };
      setHistory(prev => [historyItem, ...prev.slice(0, 99)]);

    } catch (error) {
      // executeRequest 已经处理了所有错误情况，这里只是以防万一
      const errorResult: TestResult = {
        id: crypto.randomUUID(),
        request: {
          method: config.method,
          url: config.path,
          headers: {},
        },
        response: null,
        startTime: new Date().toISOString(),
        endTime: new Date().toISOString(),
        duration: 0,
        success: false,
        error: error instanceof Error ? error.message : '请求执行失败',
      };
      setCurrentResult(errorResult);
    } finally {
      setExecuting(false);
    }
  }, [variables]);

  // 提取变量
  const handleExtractVariable = useCallback((name: string, value: string, jsonPath: string) => {
    const newVar: SessionVariable = {
      name,
      value,
      source: 'extracted',
      jsonPath,
      extractedFrom: selectedEndpoint?.path || 'response',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setVariables(prev => mergeVariables(prev, [newVar]));
  }, [selectedEndpoint]);

  // 添加变量
  const handleAddVariable = useCallback((name: string, value: string) => {
    const newVar: SessionVariable = {
      name,
      value,
      source: 'manual',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setVariables(prev => mergeVariables(prev, [newVar]));
  }, []);

  // 编辑变量
  const handleEditVariable = useCallback((name: string, value: string) => {
    setVariables(prev =>
      prev.map(v =>
        v.name === name
          ? { ...v, value, updatedAt: new Date().toISOString() }
          : v
      )
    );
  }, []);

  // 删除变量
  const handleDeleteVariable = useCallback((name: string) => {
    setVariables(prev => prev.filter(v => v.name !== name));
  }, []);

  // 清空变量
  const handleClearVariables = useCallback(() => {
    setVariables([]);
    localStorage.removeItem('api_test_variables');
  }, []);

  // 清空历史
  const handleClearHistory = useCallback(() => {
    setHistory([]);
    localStorage.removeItem('api_test_history');
  }, []);

  // 从历史恢复
  const handleRestoreFromHistory = useCallback((item: TestHistory) => {
    setCurrentResult(item.result);
  }, []);

  return (
    <div className="h-[calc(100vh-80px)] flex flex-col">
      {/* 标题栏 */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
            <Beaker className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h1 className="text-sm font-black text-slate-900">API 测试工具</h1>
            <p className="text-[10px] text-slate-500">可视化接口测试，支持变量连续传递</p>
          </div>
        </div>

        {/* 快捷操作 */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setVariables([]);
              setHistory([]);
              setCurrentResult(null);
              localStorage.removeItem('api_test_variables');
              localStorage.removeItem('api_test_history');
            }}
            className="px-2 py-1 text-[10px] text-slate-500 hover:text-rose-500 hover:bg-rose-50 rounded transition-colors flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            重置会话
          </button>
        </div>
      </div>

      {/* 主内容区 */}
      <div className="flex-1 flex gap-3 min-h-0">
        {/* 左侧：端点浏览器 */}
        <div className="w-56 flex-shrink-0">
          <EndpointBrowser
            onSelect={setSelectedEndpoint}
            selectedId={selectedEndpoint?.id}
          />
        </div>

        {/* 中间：请求和响应 */}
        <div className="flex-1 flex flex-col gap-3 min-w-0">
          {/* 请求构建器 */}
          <RequestBuilder
            endpoint={selectedEndpoint}
            variables={variables}
            onExecute={handleExecute}
            executing={executing}
          />

          {/* 响应查看器 */}
          <ResponseViewer
            result={currentResult}
            onExtractVariable={handleExtractVariable}
          />
        </div>

        {/* 右侧：变量面板 / 历史 */}
        <div className="w-64 flex-shrink-0 flex flex-col gap-3">
          {/* Tab 切换 */}
          <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              onClick={() => setRightTab('variables')}
              className={`flex-1 px-2 py-1 text-[10px] font-bold rounded-md transition-colors flex items-center justify-center gap-1 ${
                rightTab === 'variables'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Variable className="w-3 h-3" />
              变量
              {variables.length > 0 && (
                <span className="px-1 py-0.5 bg-primary/10 text-primary text-[8px] rounded-full">
                  {variables.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setRightTab('history')}
              className={`flex-1 px-2 py-1 text-[10px] font-bold rounded-md transition-colors flex items-center justify-center gap-1 ${
                rightTab === 'history'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <History className="w-3 h-3" />
              历史
              {history.length > 0 && (
                <span className="px-1 py-0.5 bg-slate-200 text-slate-600 text-[8px] rounded-full">
                  {history.length}
                </span>
              )}
            </button>
          </div>

          {/* 面板内容 */}
          {rightTab === 'variables' ? (
            <VariablePanel
              variables={variables}
              onAdd={handleAddVariable}
              onEdit={handleEditVariable}
              onDelete={handleDeleteVariable}
              onClear={handleClearVariables}
            />
          ) : (
            <HistoryPanel
              history={history}
              onRestore={handleRestoreFromHistory}
              onClear={handleClearHistory}
            />
          )}
        </div>
      </div>
    </div>
  );
}

// 历史面板组件
interface HistoryPanelProps {
  history: TestHistory[];
  onRestore: (item: TestHistory) => void;
  onClear: () => void;
}

function HistoryPanel({ history, onRestore, onClear }: HistoryPanelProps) {
  if (history.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-slate-200 p-4 text-center">
        <History className="w-6 h-6 mx-auto mb-2 text-slate-300" />
        <p className="text-xs text-slate-400">暂无执行历史</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border border-slate-200 flex flex-col overflow-hidden">
      {/* 标题栏 */}
      <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-slate-500" />
          <h3 className="text-xs font-black text-slate-900">执行历史</h3>
        </div>
        <button
          onClick={onClear}
          className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
          title="清空历史"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 历史列表 */}
      <div className="flex-1 overflow-y-auto max-h-[400px]">
        {history.map(item => (
          <button
            key={item.id}
            onClick={() => onRestore(item)}
            className="w-full px-3 py-2 text-left hover:bg-slate-50 border-b border-slate-50 last:border-b-0 transition-colors"
          >
            <div className="flex items-center gap-2 mb-1">
              <span
                className={`px-1.5 py-0.5 text-[9px] font-bold rounded ${
                  item.result.success
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {item.request.method}
              </span>
              <span className="text-[10px] text-slate-500 font-mono truncate flex-1">
                {item.request.path}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[9px] text-slate-400">
              <span>{item.result.response?.status || 'ERR'}</span>
              <span>•</span>
              <span>{item.result.duration}ms</span>
              <span>•</span>
              <span>{new Date(item.timestamp).toLocaleTimeString()}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

export default APITestPage;
