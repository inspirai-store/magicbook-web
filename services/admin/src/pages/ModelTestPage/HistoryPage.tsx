/**
 * 模型测试历史记录页面
 * 查看历史测试会话和管理测试用例
 */

import React, { useEffect, useState, useCallback } from 'react';
import { ApiClient } from '../../api/client';
import {
  ModelTestSession,
  ModelTestResult,
  ModelTestCase,
  Scene,
  listSessions,
  getSession,
  deleteSession,
  listTestCases,
  createTestCase,
  updateTestCase,
  deleteTestCase,
  evaluateResult,
  retestResult,
  sceneDisplayNames,
  labelDisplayNames,
  labelColors,
  statusDisplayNames,
  statusColors,
} from '../../api/modelTestApi';
import { useConfirm } from '../../components/ConfirmDialog';
import { History, FileText, ChevronRight, ChevronDown, RefreshCw, Trash2, Edit2, Play, Save, CheckCircle2, AlertCircle, X, Search } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

// ============================================================================
// 类型定义
// ============================================================================

interface ModelTestHistoryPageProps {
  client: ApiClient;
}

type TabType = 'sessions' | 'cases';

// ============================================================================
// 主组件
// ============================================================================

export const ModelTestHistoryPage: React.FC<ModelTestHistoryPageProps> = ({ client }) => {
  const [activeTab, setActiveTab] = useState<TabType>('sessions');

  return (
    <div className="h-[calc(100vh-100px)] flex flex-col -m-4 md:-m-6 lg:-m-8 bg-white">
      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">测试历史</h2>
        
        {/* Tab 切换 */}
        <div className="flex bg-slate-100 p-1 rounded-md">
          {(['sessions', 'cases'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-1.5 text-xs font-bold rounded-sm transition-all flex items-center gap-2 ${
                activeTab === tab 
                  ? 'bg-white text-slate-900 shadow-sm' 
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {tab === 'sessions' ? <History className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
              {tab === 'sessions' ? '测试记录' : '测试用例'}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        {activeTab === 'sessions' ? (
          <SessionsTab client={client} />
        ) : (
          <TestCasesTab client={client} />
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 测试记录 Tab
// ============================================================================

const SessionsTab: React.FC<{ client: ApiClient }> = ({ client }) => {
  const confirm = useConfirm();
  const [sessions, setSessions] = useState<ModelTestSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [sceneFilter, setSceneFilter] = useState('');
  const [expandedSessionId, setExpandedSessionId] = useState<number | null>(null);
  const [expandedSession, setExpandedSession] = useState<ModelTestSession | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await listSessions(client, {
        scene: sceneFilter || undefined,
        page,
        page_size: 10,
      });
      setSessions(resp.sessions || []);
      setTotal(resp.total);
    } catch (error) {
      console.error('加载会话失败:', error);
    } finally {
      setLoading(false);
    }
  }, [client, sceneFilter, page]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleToggleExpand = async (sessionId: number) => {
    if (expandedSessionId === sessionId) {
      // 收起
      setExpandedSessionId(null);
      setExpandedSession(null);
    } else {
      // 展开
      setExpandedSessionId(sessionId);
      setLoadingDetail(true);
      try {
        const session = await getSession(client, sessionId);
        setExpandedSession(session);
      } catch (error) {
        console.error('加载详情失败:', error);
      } finally {
        setLoadingDetail(false);
      }
    }
  };

  const handleDelete = async (sessionId: number) => {
    const confirmed = await confirm({ message: '确定删除此测试记录?', confirmType: 'danger' });
    if (!confirmed) return;
    try {
      await deleteSession(client, sessionId);
      await loadSessions();
      if (expandedSessionId === sessionId) {
        setExpandedSessionId(null);
        setExpandedSession(null);
      }
    } catch (error) {
      console.error('删除失败:', error);
    }
  };

  const handleEvaluate = async (resultId: number, label: string, note?: string) => {
    try {
      await evaluateResult(client, resultId, {
        label: label as 'excellent' | 'good' | 'acceptable' | 'poor' | '',
        note,
      });
      if (expandedSession) {
        const session = await getSession(client, expandedSession.id);
        setExpandedSession(session);
      }
    } catch (error) {
      console.error('评判保存失败:', error);
    }
  };

  const handleRetest = async (resultId: number): Promise<ModelTestResult | null> => {
    try {
      const updatedResult = await retestResult(client, resultId);
      // 刷新会话数据以更新结果
      if (expandedSession) {
        const session = await getSession(client, expandedSession.id);
        setExpandedSession(session);
      }
      return updatedResult;
    } catch (error) {
      console.error('重测失败:', error);
      return null;
    }
  };

  const totalPages = Math.ceil(total / 10);

  return (
    <div className="flex flex-col h-full">
      {/* 筛选 */}
      <div className="px-6 py-3 border-b border-slate-100 flex items-center gap-4 bg-slate-50/50">
        <select
          value={sceneFilter}
          onChange={e => { setSceneFilter(e.target.value); setPage(1); }}
          className="h-9 px-3 bg-white border border-slate-200 rounded-md text-sm focus:outline-none focus:border-primary"
        >
          <option value="">全部场景</option>
          <option value="text">文本生成</option>
          <option value="image">图像生成</option>
          <option value="audio">语音合成</option>
          <option value="image_edit">图像编辑</option>
        </select>
        <div className="flex-1 text-xs text-slate-400 text-right">
          共 {total} 条记录
        </div>
      </div>

      {/* 列表 */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center h-full text-slate-400">
            <RefreshCw className="w-5 h-5 animate-spin mr-2" />
            加载中...
          </div>
        ) : sessions.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-slate-400">
            <History className="w-10 h-10 mb-2 opacity-50" />
            <span className="text-sm">暂无测试记录</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {sessions.map((session, index) => (
              <div key={session.id} className="group">
                <SessionListItem
                  session={session}
                  isExpanded={expandedSessionId === session.id}
                  onToggle={() => handleToggleExpand(session.id)}
                  onDelete={() => handleDelete(session.id)}
                />
                {/* 展开的详情区域 */}
                <AnimatePresence>
                  {expandedSessionId === session.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden bg-slate-50 border-b border-slate-200"
                    >
                      <ExpandedDetailPanel
                        session={expandedSession}
                        loading={loadingDetail}
                        onEvaluate={handleEvaluate}
                        onRetest={handleRetest}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 分页 */}
      {totalPages > 1 && (
        <Pagination
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
        />
      )}
    </div>
  );
};

// ============================================================================
// 会话列表项
// ============================================================================

const SessionListItem: React.FC<{
  session: ModelTestSession;
  isExpanded: boolean;
  onToggle: () => void;
  onDelete: () => void;
}> = ({ session, isExpanded, onToggle, onDelete }) => (
  <div
    className={`px-6 py-4 cursor-pointer transition-colors hover:bg-slate-50 ${isExpanded ? 'bg-slate-50' : 'bg-white'}`}
    onClick={onToggle}
  >
    <div className="flex justify-between items-center">
      <div className="flex items-center gap-3">
        {/* 展开/收起指示器 */}
        <span className={`w-5 h-5 flex items-center justify-center text-slate-400 transition-transform ${isExpanded ? 'rotate-90' : ''}`}>
          <ChevronRight className="w-4 h-4" />
        </span>
        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-white border border-slate-200 text-slate-600`}>
          {sceneDisplayNames[session.scene]}
        </span>
        <span className="text-xs text-slate-400 font-mono">
          {new Date(session.created_at).toLocaleString('zh-CN')}
        </span>
      </div>
      <button
        onClick={e => { e.stopPropagation(); onDelete(); }}
        className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded transition-colors opacity-0 group-hover:opacity-100"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
    <div className="mt-2 ml-8 text-sm text-slate-700 truncate font-medium">
      {session.input_content}
    </div>
    <div className="mt-1 ml-8 text-xs text-slate-400">
      {session.results?.length || 0} 个模型测试结果
    </div>
  </div>
);

// ============================================================================
// 展开详情面板
// ============================================================================

const ExpandedDetailPanel: React.FC<{
  session: ModelTestSession | null;
  loading: boolean;
  onEvaluate: (resultId: number, label: string, note?: string) => void;
  onRetest: (resultId: number) => Promise<ModelTestResult | null>;
}> = ({ session, loading, onEvaluate, onRetest }) => {
  if (loading) {
    return (
      <div className="p-8 text-center text-slate-400">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
        加载详情中...
      </div>
    );
  }

  if (!session) return null;

  return (
    <div className="p-6">
      {/* 测试信息摘要 */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 mb-6 shadow-sm">
        <div className="flex gap-8 mb-4 text-xs">
          <div>
            <span className="text-slate-400 block mb-1">测试场景</span>
            <div className="font-bold text-slate-700">{sceneDisplayNames[session.scene]}</div>
          </div>
          <div>
            <span className="text-slate-400 block mb-1">测试时间</span>
            <div className="font-bold text-slate-700">{new Date(session.created_at).toLocaleString('zh-CN')}</div>
          </div>
          <div>
            <span className="text-slate-400 block mb-1">模型数量</span>
            <div className="font-bold text-slate-700">{session.results?.length || 0} 个</div>
          </div>
        </div>
        <div>
          <span className="text-xs text-slate-400 block mb-2">测试输入</span>
          <div className="p-3 bg-slate-50 rounded border border-slate-100 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
            {session.input_content}
          </div>
        </div>
      </div>

      {/* 测试结果网格 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {session.results?.map(result => (
          <ResultCard
            key={result.id}
            result={result}
            scene={session.scene}
            onEvaluate={onEvaluate}
            onRetest={onRetest}
          />
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// 结果卡片
// ============================================================================

const ResultCard: React.FC<{
  result: ModelTestResult;
  scene: Scene;
  onEvaluate: (resultId: number, label: string, note?: string) => void;
  onRetest: (resultId: number) => Promise<ModelTestResult | null>;
}> = ({ result, scene, onEvaluate, onRetest }) => {
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [note, setNote] = useState(result.note || '');
  const [retesting, setRetesting] = useState(false);

  const handleRetest = async () => {
    setRetesting(true);
    try {
      await onRetest(result.id);
    } finally {
      setRetesting(false);
    }
  };

  // 获取当前状态（支持 retesting 状态）
  const currentStatus = retesting ? 'retesting' : result.status;
  const statusColorClass = {
    success: 'bg-emerald-100 text-emerald-700',
    error: 'bg-rose-100 text-rose-700',
    timeout: 'bg-amber-100 text-amber-700',
    retesting: 'bg-blue-100 text-blue-700',
  }[currentStatus] || 'bg-slate-100 text-slate-600';

  const statusLabel = {
    success: '成功',
    error: '失败',
    timeout: '超时',
    retesting: '重测中',
  }[currentStatus] || result.status;

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col shadow-sm">
      {/* 头部 */}
      <div className="p-4 border-b border-slate-100 flex justify-between items-start bg-slate-50/30">
        <div>
          <div className="font-bold text-slate-900 text-sm">{result.model_name}</div>
          <div className="text-xs text-slate-500 mt-0.5">
            {result.provider_name}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2">
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${statusColorClass}`}>
              {statusLabel}
            </span>
            <button
              onClick={handleRetest}
              disabled={retesting}
              className="p-1 text-slate-400 hover:text-primary hover:bg-primary/10 rounded transition-colors disabled:opacity-50"
              title="重新测试"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${retesting ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {result.latency_ms}ms
          </div>
        </div>
      </div>

      {/* 输出内容 */}
      <div className="p-4 bg-slate-50 min-h-[120px] max-h-[300px] overflow-auto border-b border-slate-100">
        {result.status === 'error' || result.status === 'timeout' ? (
          <div className="text-xs text-rose-600 font-mono break-all bg-rose-50 p-3 rounded border border-rose-100">
            <div className="font-bold mb-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> 错误信息
            </div>
            {result.error_message}
          </div>
        ) : scene === 'text' ? (
          <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
            {result.output_content}
          </div>
        ) : scene === 'image' || scene === 'image_edit' ? (
          <img
            src={result.output_content}
            alt={scene === 'image_edit' ? '编辑结果' : '生成结果'}
            className="w-full rounded border border-slate-200"
          />
        ) : (
          <audio controls src={result.output_content} className="w-full mt-2" />
        )}
      </div>

      {/* 评判区 */}
      <div className="p-3 bg-white">
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
          质量评判
        </div>
        <div className="flex gap-1.5 flex-wrap mb-2">
          {(['excellent', 'good', 'acceptable', 'poor'] as const).map(label => (
            <button
              key={label}
              onClick={() => onEvaluate(result.id, label, note)}
              className={`px-2 py-1 text-[10px] font-bold rounded border transition-all flex-1 ${
                result.label === label
                  ? 'bg-primary/10 border-primary text-primary'
                  : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
              }`}
            >
              {labelDisplayNames[label]}
            </button>
          ))}
          <button
            onClick={() => setShowNoteInput(!showNoteInput)}
            className={`px-2 py-1 text-[10px] font-bold rounded border transition-all ${
              showNoteInput || result.note
                ? 'bg-slate-100 border-slate-300 text-slate-700'
                : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
            }`}
          >
            备注
          </button>
        </div>

        {showNoteInput && (
          <div className="flex gap-2 mt-2">
            <input
              type="text"
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="输入备注..."
              className="flex-1 px-2 py-1 text-xs border border-slate-200 rounded focus:outline-none focus:border-primary"
            />
            <button
              onClick={() => {
                onEvaluate(result.id, result.label || '', note);
                setShowNoteInput(false);
              }}
              className="px-3 py-1 bg-primary text-white text-xs rounded hover:bg-primary-dark"
            >
              保存
            </button>
          </div>
        )}

        {result.note && !showNoteInput && (
          <div className="mt-2 text-[10px] text-slate-500 bg-slate-50 p-2 rounded border border-slate-100">
            📝 {result.note}
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 分页组件
// ============================================================================

const Pagination: React.FC<{
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}> = ({ page, totalPages, onPageChange }) => (
  <div className="py-4 border-t border-slate-200 flex justify-center gap-2 bg-white shrink-0">
    <button
      disabled={page === 1}
      onClick={() => onPageChange(page - 1)}
      className="px-3 py-1.5 border border-slate-200 rounded text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
    >
      上一页
    </button>
    <span className="px-3 py-1.5 text-xs text-slate-500">
      {page} / {totalPages}
    </span>
    <button
      disabled={page === totalPages}
      onClick={() => onPageChange(page + 1)}
      className="px-3 py-1.5 border border-slate-200 rounded text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
    >
      下一页
    </button>
  </div>
);

// ============================================================================
// 测试用例 Tab
// ============================================================================

const TestCasesTab: React.FC<{ client: ApiClient }> = ({ client }) => {
  const confirm = useConfirm();
  const [cases, setCases] = useState<ModelTestCase[]>([]);
  const [loading, setLoading] = useState(false);
  const [sceneFilter, setSceneFilter] = useState('');
  const [keyword, setKeyword] = useState('');
  const [editingCase, setEditingCase] = useState<ModelTestCase | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [toast, setToast] = useState<{ visible: boolean; message: string; type: 'success' | 'error' }>({
    visible: false,
    message: '',
    type: 'error',
  });

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'error') => {
    setToast({ visible: true, message, type });
    setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 3000);
  }, []);

  const loadCases = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await listTestCases(client, {
        scene: sceneFilter || undefined,
        keyword: keyword || undefined,
      });
      setCases(resp.cases || []);
    } catch (error) {
      console.error('加载用例失败:', error);
    } finally {
      setLoading(false);
    }
  }, [client, sceneFilter, keyword]);

  useEffect(() => {
    loadCases();
  }, [loadCases]);

  const handleDelete = async (caseId: number) => {
    const confirmed = await confirm({ message: '确定删除此测试用例?', confirmType: 'danger' });
    if (!confirmed) return;
    try {
      await deleteTestCase(client, caseId);
      await loadCases();
    } catch (error) {
      console.error('删除失败:', error);
    }
  };

  const handleSave = async (data: { name: string; scene: string; content: string }) => {
    try {
      if (editingCase) {
        await updateTestCase(client, editingCase.id, {
          name: data.name,
          scene: data.scene as Scene,
          content: data.content,
        });
      } else {
        await createTestCase(client, {
          name: data.name,
          scene: data.scene as Scene,
          content: data.content,
        });
      }
      setEditingCase(null);
      setShowCreateModal(false);
      await loadCases();
      showToast('保存成功', 'success');
    } catch (error) {
      console.error('保存失败:', error);
      showToast('保存失败', 'error');
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Toast */}
      {toast.visible && (
        <div className={`fixed top-6 right-6 px-4 py-3 rounded-lg shadow-lg text-white text-sm font-medium z-50 flex items-center gap-2 animate-in fade-in slide-in-from-top-2 ${
          toast.type === 'success' ? 'bg-emerald-500' : 'bg-rose-500'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
          {toast.message}
        </div>
      )}

      {/* 筛选和操作栏 */}
      <div className="px-6 py-3 border-b border-slate-100 flex items-center gap-4 bg-slate-50/50">
        <select
          value={sceneFilter}
          onChange={e => setSceneFilter(e.target.value)}
          className="h-9 px-3 bg-white border border-slate-200 rounded-md text-sm focus:outline-none focus:border-primary"
        >
          <option value="">全部场景</option>
          <option value="text">文本生成</option>
          <option value="image">图像生成</option>
          <option value="audio">语音合成</option>
          <option value="image_edit">图像编辑</option>
        </select>
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={keyword}
            onChange={e => setKeyword(e.target.value)}
            placeholder="搜索用例..."
            className="h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-md text-sm focus:outline-none focus:border-primary w-64"
          />
        </div>
        <div className="flex-1" />
        <button
          onClick={() => setShowCreateModal(true)}
          className="btn-primary h-9 px-4 text-xs flex items-center gap-2"
        >
          <Plus className="w-3.5 h-3.5" /> 新建用例
        </button>
      </div>

      {/* 列表 */}
      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center h-full text-slate-400">
            <RefreshCw className="w-5 h-5 animate-spin mr-2" />
            加载中...
          </div>
        ) : cases.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-slate-400">
            <FileText className="w-10 h-10 mb-2 opacity-50" />
            <span className="text-sm">暂无测试用例</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {cases.map(tc => (
              <TestCaseCard
                key={tc.id}
                testCase={tc}
                onEdit={() => setEditingCase(tc)}
                onDelete={() => handleDelete(tc.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* 创建/编辑弹窗 */}
      {(showCreateModal || editingCase) && (
        <TestCaseModal
          testCase={editingCase}
          onSave={handleSave}
          onClose={() => { setShowCreateModal(false); setEditingCase(null); }}
        />
      )}
    </div>
  );
};

// ============================================================================
// 测试用例卡片
// ============================================================================

const TestCaseCard: React.FC<{
  testCase: ModelTestCase;
  onEdit: () => void;
  onDelete: () => void;
}> = ({ testCase, onEdit, onDelete }) => (
  <div className="bg-white border border-slate-200 rounded-lg shadow-sm hover:shadow-md transition-shadow p-4 flex flex-col h-full">
    <div className="flex justify-between items-start mb-3">
      <div className="min-w-0">
        <h3 className="font-bold text-slate-900 truncate" title={testCase.name}>{testCase.name}</h3>
        <span className="inline-block mt-1 px-2 py-0.5 bg-slate-100 text-slate-500 text-[10px] font-bold uppercase rounded border border-slate-200">
          {sceneDisplayNames[testCase.scene]}
        </span>
      </div>
    </div>
    <div className="flex-1 bg-slate-50 rounded border border-slate-100 p-3 mb-4 text-xs text-slate-600 overflow-y-auto max-h-32">
      {testCase.content}
    </div>
    <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
      <button
        onClick={onEdit}
        className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10 rounded transition-colors"
        title="编辑"
      >
        <Edit2 className="w-4 h-4" />
      </button>
      <button
        onClick={onDelete}
        className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded transition-colors"
        title="删除"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  </div>
);

// ============================================================================
// 测试用例编辑弹窗
// ============================================================================

interface TestCaseModalProps {
  testCase: ModelTestCase | null;
  onSave: (data: { name: string; scene: string; content: string }) => void;
  onClose: () => void;
}

const TestCaseModal: React.FC<TestCaseModalProps> = ({ testCase, onSave, onClose }) => {
  const [name, setName] = useState(testCase?.name || '');
  const [scene, setScene] = useState(testCase?.scene || 'text');
  const [content, setContent] = useState(testCase?.content || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !content.trim()) {
      setError('请填写完整信息');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSave({ name, scene, content });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <h3 className="text-base font-bold text-slate-900">
            {testCase ? '编辑测试用例' : '新建测试用例'}
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-100 rounded text-xs text-rose-600 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" /> {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">用例名称 <span className="text-rose-500">*</span></label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:border-primary"
              placeholder="输入用例名称"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">场景 <span className="text-rose-500">*</span></label>
            <select
              value={scene}
              onChange={e => setScene(e.target.value as Scene)}
              className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:border-primary"
            >
              <option value="text">文本生成</option>
              <option value="image">图像生成</option>
              <option value="audio">语音合成</option>
              <option value="image_edit">图像编辑</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">测试内容 <span className="text-rose-500">*</span></label>
            <textarea
              value={content}
              onChange={e => setContent(e.target.value)}
              className="w-full p-3 h-32 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:border-primary resize-none"
              placeholder="输入测试内容..."
            />
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 rounded-md text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary px-4 py-2 text-xs flex items-center gap-2 disabled:opacity-50"
            >
              {saving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              {saving ? '保存中...' : '保存'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ModelTestHistoryPage;