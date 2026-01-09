/**
 * 请求构建器组件
 * 包含：方法选择、URL、Headers、Query、Body 编辑
 */

import { useState, useEffect, useCallback } from 'react';
import { Play, RefreshCw, Plus, Trash2, Lock } from 'lucide-react';
import {
  EndpointDefinition,
  RequestConfig,
  RequestHeader,
  QueryParam,
  SessionVariable,
  HttpMethod,
} from '../../src/api-test';

// HTTP 方法颜色
const METHOD_COLORS: Record<string, string> = {
  GET: 'bg-emerald-500 text-white',
  POST: 'bg-blue-500 text-white',
  PUT: 'bg-amber-500 text-white',
  DELETE: 'bg-rose-500 text-white',
  PATCH: 'bg-purple-500 text-white',
};

interface RequestBuilderProps {
  endpoint: EndpointDefinition | null;
  variables: SessionVariable[];
  onExecute: (config: RequestConfig) => Promise<void>;
  executing: boolean;
}

export function RequestBuilder({
  endpoint,
  variables,
  onExecute,
  executing,
}: RequestBuilderProps) {
  const [method, setMethod] = useState<HttpMethod>('GET');
  const [path, setPath] = useState('');
  const [headers, setHeaders] = useState<RequestHeader[]>([]);
  const [queryParams, setQueryParams] = useState<QueryParam[]>([]);
  const [body, setBody] = useState('');
  const [activeTab, setActiveTab] = useState<'params' | 'headers' | 'body'>('params');

  // 当选择端点时，自动填充
  useEffect(() => {
    if (endpoint) {
      setMethod(endpoint.method);
      // 将路径参数 :param 转换为变量格式 {{param}}，方便直接使用变量填充
      const pathWithVars = endpoint.path.replace(/:(\w+)/g, '{{$1}}');
      setPath(pathWithVars);

      // 根据参数定义初始化 Query 参数
      const queryParamDefs = endpoint.params.filter(p => p.location === 'query');
      setQueryParams(
        queryParamDefs.map(p => ({
          key: p.name,
          value: p.defaultValue !== undefined ? String(p.defaultValue) : '',
          enabled: true,
        }))
      );

      // 初始化请求体
      if (endpoint.requestExample && ['POST', 'PUT', 'PATCH'].includes(endpoint.method)) {
        setBody(JSON.stringify(endpoint.requestExample, null, 2));
      } else {
        // 根据 body 参数生成默认请求体
        const bodyParams = endpoint.params.filter(p => p.location === 'body');
        if (bodyParams.length > 0) {
          const bodyObj: Record<string, unknown> = {};
          bodyParams.forEach(p => {
            bodyObj[p.name] = p.example ?? p.defaultValue ?? '';
          });
          setBody(JSON.stringify(bodyObj, null, 2));
        } else {
          setBody('');
        }
      }

      // 初始化请求头（如果端点需要认证，显示 Authorization 占位）
      if (endpoint.auth !== 'none') {
        setHeaders([
          {
            key: 'Authorization',
            value: 'Bearer {{token}}',
            enabled: true,
          },
        ]);
      } else {
        setHeaders([]);
      }

      // 根据端点类型选择 tab
      if (['POST', 'PUT', 'PATCH'].includes(endpoint.method)) {
        setActiveTab('body');
      } else if (queryParamDefs.length > 0) {
        setActiveTab('params');
      }
    }
  }, [endpoint]);

  // 执行请求
  const handleExecute = useCallback(async () => {
    const config: RequestConfig = {
      method,
      path,
      headers,
      queryParams,
      body: ['POST', 'PUT', 'PATCH'].includes(method) ? body : undefined,
      auth: endpoint?.auth || 'none',
    };

    await onExecute(config);
  }, [method, path, headers, queryParams, body, endpoint, onExecute]);

  // 添加请求头
  const addHeader = () => {
    setHeaders([...headers, { key: '', value: '', enabled: true }]);
  };

  // 更新请求头
  const updateHeader = (index: number, field: string, value: string | boolean) => {
    const newHeaders = [...headers];
    newHeaders[index] = { ...newHeaders[index], [field]: value };
    setHeaders(newHeaders);
  };

  // 删除请求头
  const removeHeader = (index: number) => {
    setHeaders(headers.filter((_, i) => i !== index));
  };

  // 添加查询参数
  const addQueryParam = () => {
    setQueryParams([...queryParams, { key: '', value: '', enabled: true }]);
  };

  // 更新查询参数
  const updateQueryParam = (index: number, field: string, value: string | boolean) => {
    const newParams = [...queryParams];
    newParams[index] = { ...newParams[index], [field]: value };
    setQueryParams(newParams);
  };

  // 删除查询参数
  const removeQueryParam = (index: number) => {
    setQueryParams(queryParams.filter((_, i) => i !== index));
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 flex flex-col">
      {/* URL 栏 */}
      <div className="p-3 border-b border-slate-100 flex gap-2">
        <select
          value={method}
          onChange={e => setMethod(e.target.value as HttpMethod)}
          className={`px-2.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${METHOD_COLORS[method]}`}
        >
          {['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].map(m => (
            <option key={m} value={m} className="bg-white text-slate-900">
              {m}
            </option>
          ))}
        </select>

        <div className="flex-1 relative">
          <input
            type="text"
            value={path}
            onChange={e => setPath(e.target.value)}
            placeholder="/api/..."
            className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
          {/* 认证状态指示 */}
          {endpoint?.auth !== 'none' && (
            <div
              className="absolute right-2 top-1/2 -translate-y-1/2"
              title={endpoint?.auth === 'admin' ? '需要管理员认证' : '需要 C 端用户认证'}
            >
              <Lock className="w-3.5 h-3.5 text-amber-500" />
            </div>
          )}
        </div>

        <button
          onClick={handleExecute}
          disabled={executing || !path}
          className="btn-primary px-4 py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {executing ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Play className="w-3.5 h-3.5" />
          )}
          发送
        </button>
      </div>

      {/* Tab 切换 */}
      <div className="flex gap-1 px-3 pt-2 border-b border-slate-100">
        {[
          { key: 'params', label: 'Query 参数', count: queryParams.filter(p => p.enabled).length },
          { key: 'headers', label: '请求头', count: headers.filter(h => h.enabled).length },
          { key: 'body', label: '请求体', show: ['POST', 'PUT', 'PATCH'].includes(method) },
        ]
          .filter(tab => tab.show !== false)
          .map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as typeof activeTab)}
              className={`px-3 py-1.5 text-[11px] font-bold rounded-t-lg transition-colors flex items-center gap-1.5 ${
                activeTab === tab.key
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              {tab.label}
              {tab.count !== undefined && tab.count > 0 && (
                <span className="px-1.5 py-0.5 bg-primary/10 text-primary text-[9px] rounded-full">
                  {tab.count}
                </span>
              )}
            </button>
          ))}
      </div>

      {/* Tab 内容 */}
      <div className="flex-1 p-3 overflow-auto min-h-[120px] max-h-[200px]">
        {activeTab === 'params' && (
          <KeyValueEditor
            items={queryParams}
            onAdd={addQueryParam}
            onUpdate={updateQueryParam}
            onRemove={removeQueryParam}
            variables={variables}
            placeholder={{ key: '参数名', value: '参数值' }}
          />
        )}

        {activeTab === 'headers' && (
          <KeyValueEditor
            items={headers}
            onAdd={addHeader}
            onUpdate={updateHeader}
            onRemove={removeHeader}
            variables={variables}
            placeholder={{ key: '头名称', value: '头值' }}
          />
        )}

        {activeTab === 'body' && (
          <BodyEditor value={body} onChange={setBody} variables={variables} />
        )}
      </div>

      {/* 端点信息 */}
      {endpoint && (
        <div className="px-3 py-2 border-t border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-slate-500">端点：</span>
            <span className="text-[10px] text-slate-700">{endpoint.name}</span>
            {endpoint.description && (
              <>
                <span className="text-slate-300">|</span>
                <span className="text-[10px] text-slate-500 truncate">{endpoint.description}</span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// 键值对编辑器
interface KeyValueEditorProps {
  items: (RequestHeader | QueryParam)[];
  onAdd: () => void;
  onUpdate: (index: number, field: string, value: string | boolean) => void;
  onRemove: (index: number) => void;
  variables: SessionVariable[];
  placeholder: { key: string; value: string };
}

function KeyValueEditor({
  items,
  onAdd,
  onUpdate,
  onRemove,
  variables,
  placeholder,
}: KeyValueEditorProps) {
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div key={index} className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={item.enabled}
            onChange={e => onUpdate(index, 'enabled', e.target.checked)}
            className="w-3.5 h-3.5 rounded border-slate-300 text-primary focus:ring-primary/20"
          />
          <input
            type="text"
            value={item.key}
            onChange={e => onUpdate(index, 'key', e.target.value)}
            placeholder={placeholder.key}
            className="flex-1 px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-primary/20"
          />
          <input
            type="text"
            value={item.value}
            onChange={e => onUpdate(index, 'value', e.target.value)}
            placeholder={placeholder.value}
            className="flex-[2] px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded font-mono focus:outline-none focus:ring-1 focus:ring-primary/20"
          />
          <button
            onClick={() => onRemove(index)}
            className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}

      <button
        onClick={onAdd}
        className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-primary transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
        添加
      </button>

      {/* 变量提示 */}
      {variables.length > 0 && (
        <div className="mt-2 pt-2 border-t border-slate-100">
          <p className="text-[10px] text-slate-400 mb-1">可用变量：</p>
          <div className="flex flex-wrap gap-1">
            {variables.slice(0, 5).map(v => (
              <span
                key={v.name}
                className="px-1.5 py-0.5 bg-primary/10 text-primary text-[9px] rounded font-mono cursor-pointer hover:bg-primary/20"
                onClick={() => navigator.clipboard.writeText(`{{${v.name}}}`)}
                title={`点击复制: {{${v.name}}}`}
              >
                {`{{${v.name}}}`}
              </span>
            ))}
            {variables.length > 5 && (
              <span className="text-[9px] text-slate-400">+{variables.length - 5} 更多</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// 请求体编辑器
interface BodyEditorProps {
  value: string;
  onChange: (value: string) => void;
  variables: SessionVariable[];
}

function BodyEditor({ value, onChange, variables }: BodyEditorProps) {
  const [error, setError] = useState<string | null>(null);

  // 验证 JSON（变量占位符替换为临时值后再验证）
  const validateJson = (text: string) => {
    if (!text.trim()) {
      setError(null);
      return;
    }

    try {
      // 将 {{variable}} 替换为临时字符串值进行验证
      const textWithPlaceholders = text.replace(/\{\{(\w+)\}\}/g, '"__VAR__"');
      JSON.parse(textWithPlaceholders);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'JSON 格式错误');
    }
  };

  return (
    <div className="space-y-2">
      <textarea
        value={value}
        onChange={e => {
          onChange(e.target.value);
          validateJson(e.target.value);
        }}
        placeholder='{"key": "value"}'
        className={`w-full h-[100px] px-3 py-2 text-xs bg-slate-50 border rounded-lg font-mono resize-none focus:outline-none focus:ring-2 focus:ring-primary/20 ${
          error ? 'border-rose-300' : 'border-slate-200'
        }`}
        spellCheck={false}
      />

      {error && (
        <p className="text-[10px] text-rose-500">{error}</p>
      )}

      {/* 变量提示 */}
      {variables.length > 0 && (
        <div className="pt-2 border-t border-slate-100">
          <p className="text-[10px] text-slate-400 mb-1">可用变量（点击复制）：</p>
          <div className="flex flex-wrap gap-1">
            {variables.slice(0, 8).map(v => (
              <span
                key={v.name}
                className="px-1.5 py-0.5 bg-primary/10 text-primary text-[9px] rounded font-mono cursor-pointer hover:bg-primary/20"
                onClick={() => navigator.clipboard.writeText(`{{${v.name}}}`)}
                title={`值: ${v.value.slice(0, 50)}${v.value.length > 50 ? '...' : ''}`}
              >
                {`{{${v.name}}}`}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default RequestBuilder;
