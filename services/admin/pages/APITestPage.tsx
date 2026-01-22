/**
 * API 测试页面
 * 可视化 API 测试工具，支持变量连续性和场景测试
 */

import { useState, useCallback, useEffect } from 'react';
import { Beaker, Variable, History, Trash2, RefreshCw, Settings, Globe, X } from 'lucide-react';
import { EndpointBrowser } from '../components/api-test/EndpointBrowser';
import { RequestBuilder } from '../components/api-test/RequestBuilder';
import { ResponseViewer } from '../components/api-test/ResponseViewer';
import { VariablePanel } from '../components/api-test/VariablePanel';
import { getApiBaseUrl } from '../src/config';
import {
  EndpointDefinition,
  SessionVariable,
  TestResult,
  RequestConfig,
  ApiTestSettings,
  executeRequest,
  mergeVariables,
  loadVariables,
  saveVariables,
  loadHistory,
  saveHistory,
  loadSettings,
  saveSettings,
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

  // 设置
  const [settings, setSettings] = useState<ApiTestSettings | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  // 加载持久化数据
  useEffect(() => {
    setVariables(loadVariables());
    setHistory(loadHistory());
    setSettings(loadSettings());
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

      // 执行请求（使用自定义 API URL 如果设置了的话）
      const result = await executeRequest(config, variables, {
        adminToken,
        timeout: settings?.defaultTimeout || 30000,
        customApiUrl: settings?.customApiUrl,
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
  }, [variables, settings]);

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
    <div className="h-[calc(100vh-100px)] -m-4 md:-m-6 lg:-m-8 flex flex-col bg-white">
      {/* 顶部标题栏 */}
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-primary/5 rounded-md flex items-center justify-center border border-primary/10">
            <Beaker className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900">API 测试工具</h1>
            <p className="text-[10px] text-slate-500">可视化接口测试与调试</p>
          </div>
        </div>

        {/* 快捷操作 */}
        <div className="flex items-center gap-2">
          {/* 当前 API 地址显示 */}
          <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-50 rounded border border-slate-200 text-[10px] text-slate-600">
            <Globe className="w-3 h-3 text-slate-400" />
            <span className="font-mono max-w-[200px] truncate" title={settings?.customApiUrl || getApiBaseUrl()}>
              {settings?.customApiUrl || getApiBaseUrl()}
            </span>
          </div>

          <div className="h-4 w-px bg-slate-200 mx-1" />

          <button
            onClick={() => setShowSettings(true)}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
            title="设置"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              setVariables([]);
              setHistory([]);
              setCurrentResult(null);
              localStorage.removeItem('api_test_variables');
              localStorage.removeItem('api_test_history');
            }}
            className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-md transition-colors"
            title="重置会话"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 设置面板 */}
      {showSettings && settings && (
        <SettingsPanel
          settings={settings}
          onSave={(newSettings) => {
            setSettings(newSettings);
            saveSettings(newSettings);
            setShowSettings(false);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* 主内容区 */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* 左侧：端点浏览器 */}
        <div className="w-60 flex-shrink-0 border-r border-slate-200 bg-slate-50/30 overflow-y-auto">
          <EndpointBrowser
            onSelect={setSelectedEndpoint}
            selectedId={selectedEndpoint?.id}
          />
        </div>

        {/* 中间：请求和响应 */}
        <div className="flex-1 flex flex-col min-w-0 bg-white">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* 请求构建器 */}
            <div className="bg-white rounded-md border border-slate-200 shadow-sm overflow-hidden">
              <RequestBuilder
                endpoint={selectedEndpoint}
                variables={variables}
                onExecute={handleExecute}
                executing={executing}
              />
            </div>

            {/* 响应查看器 */}
            <div className="bg-white rounded-md border border-slate-200 shadow-sm overflow-hidden min-h-[300px]">
              <ResponseViewer
                result={currentResult}
                onExtractVariable={handleExtractVariable}
              />
            </div>
          </div>
        </div>

        {/* 右侧：变量面板 / 历史 */}
        <div className="w-72 flex-shrink-0 border-l border-slate-200 bg-white flex flex-col">
          {/* Tab 切换 */}
          <div className="flex border-b border-slate-200">
            <button
              onClick={() => setRightTab('variables')}
              className={`flex-1 py-3 text-xs font-bold text-center border-b-2 transition-colors ${
                rightTab === 'variables'
                  ? 'border-primary text-primary bg-primary/5'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-center gap-1.5">
                <Variable className="w-3.5 h-3.5" />
                变量
                {variables.length > 0 && (
                  <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 text-[9px] rounded-full">
                    {variables.length}
                  </span>
                )}
              </div>
            </button>
            <button
              onClick={() => setRightTab('history')}
              className={`flex-1 py-3 text-xs font-bold text-center border-b-2 transition-colors ${
                rightTab === 'history'
                  ? 'border-primary text-primary bg-primary/5'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                历史
                {history.length > 0 && (
                  <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 text-[9px] rounded-full">
                    {history.length}
                  </span>
                )}
              </div>
            </button>
          </div>

          {/* 面板内容 */}
          <div className="flex-1 overflow-y-auto p-0">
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
      <div className="p-8 text-center">
        <History className="w-8 h-8 mx-auto mb-2 text-slate-200" />
        <p className="text-xs text-slate-400">暂无执行历史</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
        <span className="text-[10px] font-bold text-slate-500 uppercase">Recent Requests</span>
        <button
          onClick={onClear}
          className="text-[10px] text-slate-400 hover:text-rose-500 flex items-center gap-1"
        >
          <Trash2 className="w-3 h-3" /> 清空
        </button>
      </div>
      <div className="divide-y divide-slate-100">
        {history.map(item => (
          <button
            key={item.id}
            onClick={() => onRestore(item)}
            className="w-full px-4 py-3 text-left hover:bg-slate-50 transition-colors group"
          >
            <div className="flex items-center gap-2 mb-1">
              <span
                className={`px-1.5 py-0.5 text-[9px] font-bold rounded uppercase ${
                  item.result.success
                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                    : 'bg-rose-50 text-rose-600 border border-rose-100'
                }`}
              >
                {item.request.method}
              </span>
              <span className="text-xs font-mono text-slate-600 truncate flex-1" title={item.request.path}>
                {item.request.path}
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1.5">
              <div className="flex items-center gap-2">
                <span>{item.result.response?.status || 'ERR'}</span>
                <span>•</span>
                <span>{item.result.duration}ms</span>
              </div>
              <span>{new Date(item.timestamp).toLocaleTimeString()}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

// 设置面板组件
interface SettingsPanelProps {
  settings: ApiTestSettings;
  onSave: (settings: ApiTestSettings) => void;
  onClose: () => void;
}

function SettingsPanel({ settings, onSave, onClose }: SettingsPanelProps) {
  const [customApiUrl, setCustomApiUrl] = useState(settings.customApiUrl || '');
  const [defaultTimeout, setDefaultTimeout] = useState(settings.defaultTimeout);
  const detectedUrl = getApiBaseUrl();

  const handleSave = () => {
    onSave({
      ...settings,
      customApiUrl: customApiUrl.trim() || undefined,
      defaultTimeout,
    });
  };

  const presetUrls = [
    { label: '自动推断', value: '' },
    { label: 'Test 环境', value: 'https://book-api.inner.inspirai.store' },
    { label: 'UAT 环境', value: 'https://book-api.uat.yunizeni.com' },
    { label: 'Prod 环境', value: 'https://book-api.yunizeni.com' },
    { label: '本地开发', value: 'http://localhost:8080' },
  ];

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-2xl w-[480px] max-h-[80vh] overflow-hidden">
        {/* 标题栏 */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-primary" />
            <h2 className="text-sm font-black text-slate-900">API 测试设置</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 内容 */}
        <div className="p-5 space-y-5">
          {/* API 地址设置 */}
          <div className="space-y-3">
            <label className="block text-xs font-bold text-slate-700">
              API 基础地址
            </label>
            <div className="space-y-2">
              <input
                type="text"
                value={customApiUrl}
                onChange={(e) => setCustomApiUrl(e.target.value)}
                placeholder={`留空使用自动推断: ${detectedUrl}`}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
              <div className="flex flex-wrap gap-1.5">
                {presetUrls.map((preset) => (
                  <button
                    key={preset.value}
                    onClick={() => setCustomApiUrl(preset.value)}
                    className={`px-2 py-1 text-[10px] rounded-md transition-colors ${
                      customApiUrl === preset.value
                        ? 'bg-primary text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[10px] text-slate-400">
              当前自动推断地址: <code className="bg-slate-100 px-1 rounded">{detectedUrl}</code>
            </p>
          </div>

          {/* 超时设置 */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              请求超时（毫秒）
            </label>
            <input
              type="number"
              value={defaultTimeout}
              onChange={(e) => setDefaultTimeout(Number(e.target.value))}
              min={1000}
              max={120000}
              step={1000}
              className="w-32 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
            <p className="text-[10px] text-slate-400">
              建议值: 30000ms (30秒)
            </p>
          </div>
        </div>

        {/* 底部按钮 */}
        <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 text-xs text-white bg-primary hover:bg-primary/90 rounded-lg transition-colors"
          >
            保存设置
          </button>
        </div>
      </div>
    </div>
  );
}

export default APITestPage;
