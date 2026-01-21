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

// ============================================================================
// 类型定义
// ============================================================================

interface ModelTestHistoryPageProps {
  client: ApiClient;
}

type TabType = 'sessions' | 'cases';

// ============================================================================
// 样式常量
// ============================================================================

const colors = {
  primary: '#1890ff',
  primaryLight: '#e6f7ff',
  success: '#52c41a',
  error: '#ff4d4f',
  warning: '#faad14',
  border: '#d9d9d9',
  borderLight: '#e8e8e8',
  background: '#fafafa',
  white: '#fff',
  textSecondary: '#666',
  textMuted: '#999',
};

// ============================================================================
// 主组件
// ============================================================================

export const ModelTestHistoryPage: React.FC<ModelTestHistoryPageProps> = ({ client }) => {
  const [activeTab, setActiveTab] = useState<TabType>('sessions');

  return (
    <div style={{ padding: '24px' }}>
      <h2 style={{ margin: '0 0 24px 0' }}>测试历史</h2>

      {/* Tab 切换 */}
      <div style={{ marginBottom: '24px', borderBottom: `1px solid ${colors.borderLight}` }}>
        {(['sessions', 'cases'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              padding: '12px 24px',
              border: 'none',
              backgroundColor: 'transparent',
              borderBottom: activeTab === tab ? `2px solid ${colors.primary}` : 'none',
              color: activeTab === tab ? colors.primary : colors.textSecondary,
              cursor: 'pointer',
              fontWeight: activeTab === tab ? 'bold' : 'normal',
            }}
          >
            {tab === 'sessions' ? '测试记录' : '测试用例'}
          </button>
        ))}
      </div>

      {activeTab === 'sessions' ? (
        <SessionsTab client={client} />
      ) : (
        <TestCasesTab client={client} />
      )}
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
    <div>
      {/* 筛选 */}
      <div style={{ marginBottom: '16px', display: 'flex', gap: '16px' }}>
        <select
          value={sceneFilter}
          onChange={e => { setSceneFilter(e.target.value); setPage(1); }}
          style={{ padding: '8px', border: `1px solid ${colors.border}`, borderRadius: '4px' }}
        >
          <option value="">全部场景</option>
          <option value="text">文本生成</option>
          <option value="image">图像生成</option>
          <option value="audio">语音合成</option>
          <option value="image_edit">图像编辑</option>
        </select>
      </div>

      {/* 列表 */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px' }}>加载中...</div>
      ) : sessions.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px', color: colors.textMuted }}>
          暂无测试记录
        </div>
      ) : (
        <div style={{ border: `1px solid ${colors.borderLight}`, borderRadius: '8px', overflow: 'hidden' }}>
          {sessions.map((session, index) => (
            <div key={session.id}>
              <SessionListItem
                session={session}
                isLast={index === sessions.length - 1 && expandedSessionId !== session.id}
                isExpanded={expandedSessionId === session.id}
                onToggle={() => handleToggleExpand(session.id)}
                onDelete={() => handleDelete(session.id)}
              />
              {/* 展开的详情区域 */}
              {expandedSessionId === session.id && (
                <ExpandedDetailPanel
                  session={expandedSession}
                  loading={loadingDetail}
                  onEvaluate={handleEvaluate}
                  onRetest={handleRetest}
                />
              )}
            </div>
          ))}
        </div>
      )}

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
  isLast: boolean;
  isExpanded: boolean;
  onToggle: () => void;
  onDelete: () => void;
}> = ({ session, isLast, isExpanded, onToggle, onDelete }) => (
  <div
    style={{
      padding: '16px',
      borderBottom: isLast ? 'none' : `1px solid ${colors.borderLight}`,
      backgroundColor: isExpanded ? colors.primaryLight : colors.white,
      cursor: 'pointer',
      transition: 'background-color 0.2s',
    }}
    onClick={onToggle}
    onMouseEnter={e => {
      if (!isExpanded) e.currentTarget.style.backgroundColor = colors.primaryLight;
    }}
    onMouseLeave={e => {
      if (!isExpanded) e.currentTarget.style.backgroundColor = colors.white;
    }}
  >
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {/* 展开/收起指示器 */}
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '20px',
          height: '20px',
          fontSize: '12px',
          color: colors.textSecondary,
          transition: 'transform 0.2s',
          transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
        }}>
          ▶
        </span>
        <span style={{
          padding: '4px 12px',
          borderRadius: '4px',
          backgroundColor: isExpanded ? colors.white : colors.background,
          fontSize: '12px',
          fontWeight: 500,
        }}>
          {sceneDisplayNames[session.scene]}
        </span>
        <span style={{ color: colors.textSecondary, fontSize: '13px' }}>
          {new Date(session.created_at).toLocaleString('zh-CN')}
        </span>
      </div>
      <button
        onClick={e => { e.stopPropagation(); onDelete(); }}
        style={{
          padding: '6px 12px',
          border: `1px solid ${colors.error}`,
          backgroundColor: colors.white,
          color: colors.error,
          borderRadius: '4px',
          cursor: 'pointer',
          fontSize: '12px',
        }}
      >
        删除
      </button>
    </div>
    <div style={{
      marginTop: '12px',
      marginLeft: '32px',
      fontSize: '14px',
      color: '#333',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
    }}>
      {session.input_content}
    </div>
    <div style={{ marginTop: '8px', marginLeft: '32px', fontSize: '12px', color: colors.textSecondary }}>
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
      <div style={{
        padding: '40px',
        textAlign: 'center',
        backgroundColor: colors.background,
        borderBottom: `1px solid ${colors.borderLight}`,
      }}>
        加载中...
      </div>
    );
  }

  if (!session) {
    return null;
  }

  return (
    <div style={{
      padding: '24px',
      backgroundColor: colors.background,
      borderBottom: `1px solid ${colors.borderLight}`,
    }}>
      {/* 测试信息摘要 */}
      <div style={{
        padding: '16px 20px',
        backgroundColor: colors.white,
        borderRadius: '8px',
        marginBottom: '20px',
      }}>
        <div style={{ display: 'flex', gap: '32px', marginBottom: '12px' }}>
          <div>
            <span style={{ fontSize: '12px', color: colors.textMuted }}>测试场景</span>
            <div style={{ fontWeight: 500, marginTop: '4px' }}>{sceneDisplayNames[session.scene]}</div>
          </div>
          <div>
            <span style={{ fontSize: '12px', color: colors.textMuted }}>测试时间</span>
            <div style={{ fontWeight: 500, marginTop: '4px' }}>{new Date(session.created_at).toLocaleString('zh-CN')}</div>
          </div>
          <div>
            <span style={{ fontSize: '12px', color: colors.textMuted }}>模型数量</span>
            <div style={{ fontWeight: 500, marginTop: '4px' }}>{session.results?.length || 0} 个</div>
          </div>
        </div>
        <div>
          <span style={{ fontSize: '12px', color: colors.textMuted }}>测试输入</span>
          <div style={{
            marginTop: '8px',
            padding: '12px',
            backgroundColor: colors.background,
            borderRadius: '6px',
            fontSize: '14px',
            lineHeight: '1.6',
            whiteSpace: 'pre-wrap',
          }}>
            {session.input_content}
          </div>
        </div>
      </div>

      {/* 测试结果网格 */}
      <div style={{ fontSize: '14px', fontWeight: 500, marginBottom: '12px' }}>
        测试结果
      </div>
      <div style={{
        display: 'grid',
        gridTemplateColumns: session.results && session.results.length === 1
          ? '1fr'
          : 'repeat(auto-fill, minmax(400px, 1fr))',
        gap: '16px',
      }}>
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
  const statusColorMap: Record<string, string> = {
    ...statusColors,
    retesting: colors.primary,
  };
  const statusNameMap: Record<string, string> = {
    ...statusDisplayNames,
    retesting: '重测中',
  };

  return (
    <div style={{
      padding: '20px',
      border: `1px solid ${colors.borderLight}`,
      borderRadius: '8px',
      backgroundColor: colors.white,
    }}>
      {/* 头部 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
        <div>
          <div style={{ fontWeight: 'bold', fontSize: '15px', marginBottom: '4px' }}>
            {result.model_name}
          </div>
          <div style={{ fontSize: '13px', color: colors.textSecondary }}>
            {result.provider_name}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'flex-end' }}>
            <span style={{
              padding: '4px 12px',
              borderRadius: '4px',
              backgroundColor: statusColorMap[currentStatus] || colors.border,
              color: colors.white,
              fontSize: '12px',
              fontWeight: 500,
            }}>
              {statusNameMap[currentStatus]}
            </span>
            <button
              onClick={handleRetest}
              disabled={retesting}
              title="重新测试"
              style={{
                padding: '4px 8px',
                border: `1px solid ${colors.border}`,
                borderRadius: '4px',
                backgroundColor: retesting ? colors.background : colors.white,
                cursor: retesting ? 'not-allowed' : 'pointer',
                fontSize: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <span style={{
                display: 'inline-block',
                animation: retesting ? 'spin 1s linear infinite' : 'none',
              }}>↻</span>
              {retesting ? '重测中' : '重测'}
            </button>
          </div>
          <div style={{ fontSize: '12px', color: colors.textSecondary, marginTop: '6px' }}>
            耗时 {result.latency_ms}ms
          </div>
        </div>
      </div>

      {/* 输出内容 */}
      <div style={{
        minHeight: '150px',
        maxHeight: '400px',
        overflow: 'auto',
        padding: '16px',
        backgroundColor: colors.background,
        borderRadius: '6px',
        marginBottom: '16px',
      }}>
        {result.status === 'error' || result.status === 'timeout' ? (
          <div style={{ color: colors.error, fontSize: '14px' }}>
            <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>⚠️ 错误信息</div>
            {result.error_message}
          </div>
        ) : scene === 'text' ? (
          <div style={{ whiteSpace: 'pre-wrap', fontSize: '14px', lineHeight: '1.6' }}>
            {result.output_content}
          </div>
        ) : scene === 'image' || scene === 'image_edit' ? (
          <img
            src={result.output_content}
            alt={scene === 'image_edit' ? '编辑结果' : '生成结果'}
            style={{ maxWidth: '100%', borderRadius: '4px' }}
          />
        ) : (
          <audio controls src={result.output_content} style={{ width: '100%' }} />
        )}
      </div>

      {/* 评判区 */}
      <div>
        <div style={{ fontSize: '13px', color: colors.textSecondary, marginBottom: '10px' }}>
          质量评判
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
          {(['excellent', 'good', 'acceptable', 'poor'] as const).map(label => (
            <button
              key={label}
              onClick={() => onEvaluate(result.id, label, note)}
              style={{
                padding: '6px 16px',
                border: result.label === label ? `2px solid ${labelColors[label]}` : `1px solid ${colors.border}`,
                backgroundColor: result.label === label ? `${labelColors[label]}15` : colors.white,
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: result.label === label ? 500 : 400,
              }}
            >
              {labelDisplayNames[label]}
            </button>
          ))}
          <button
            onClick={() => setShowNoteInput(!showNoteInput)}
            style={{
              padding: '6px 16px',
              border: `1px solid ${colors.border}`,
              backgroundColor: colors.white,
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '13px',
            }}
          >
            {showNoteInput ? '取消备注' : '添加备注'}
          </button>
        </div>

        {showNoteInput && (
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <input
              type="text"
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="输入备注信息..."
              style={{
                flex: 1,
                padding: '8px 12px',
                border: `1px solid ${colors.border}`,
                borderRadius: '4px',
                fontSize: '13px',
              }}
            />
            <button
              onClick={() => {
                onEvaluate(result.id, result.label || '', note);
                setShowNoteInput(false);
              }}
              style={{
                padding: '8px 16px',
                border: 'none',
                backgroundColor: colors.primary,
                color: colors.white,
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '13px',
              }}
            >
              保存
            </button>
          </div>
        )}

        {result.note && !showNoteInput && (
          <div style={{ marginTop: '8px', fontSize: '13px', color: colors.textSecondary }}>
            📝 备注: {result.note}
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
  <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'center', gap: '8px' }}>
    <button
      disabled={page === 1}
      onClick={() => onPageChange(page - 1)}
      style={{
        padding: '8px 16px',
        border: `1px solid ${colors.border}`,
        borderRadius: '4px',
        cursor: page === 1 ? 'not-allowed' : 'pointer',
        backgroundColor: page === 1 ? colors.background : colors.white,
      }}
    >
      上一页
    </button>
    <span style={{ padding: '8px 16px', color: colors.textSecondary }}>
      {page} / {totalPages}
    </span>
    <button
      disabled={page === totalPages}
      onClick={() => onPageChange(page + 1)}
      style={{
        padding: '8px 16px',
        border: `1px solid ${colors.border}`,
        borderRadius: '4px',
        cursor: page === totalPages ? 'not-allowed' : 'pointer',
        backgroundColor: page === totalPages ? colors.background : colors.white,
      }}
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
    <div>
      {/* Toast */}
      {toast.visible && (
        <div style={{
          position: 'fixed',
          top: '20px',
          right: '20px',
          padding: '12px 24px',
          borderRadius: '8px',
          backgroundColor: toast.type === 'success' ? colors.success : colors.error,
          color: colors.white,
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
          zIndex: 1001,
        }}>
          {toast.type === 'success' ? '✓' : '✕'} {toast.message}
        </div>
      )}

      {/* 筛选和操作栏 */}
      <div style={{ marginBottom: '16px', display: 'flex', gap: '16px', alignItems: 'center' }}>
        <select
          value={sceneFilter}
          onChange={e => setSceneFilter(e.target.value)}
          style={{ padding: '8px', border: `1px solid ${colors.border}`, borderRadius: '4px' }}
        >
          <option value="">全部场景</option>
          <option value="text">文本生成</option>
          <option value="image">图像生成</option>
          <option value="audio">语音合成</option>
          <option value="image_edit">图像编辑</option>
        </select>
        <input
          type="text"
          value={keyword}
          onChange={e => setKeyword(e.target.value)}
          placeholder="搜索用例名称..."
          style={{ padding: '8px', border: `1px solid ${colors.border}`, borderRadius: '4px', width: '200px' }}
        />
        <button
          onClick={() => setShowCreateModal(true)}
          style={{
            marginLeft: 'auto',
            padding: '8px 20px',
            border: 'none',
            backgroundColor: colors.primary,
            color: colors.white,
            borderRadius: '4px',
            cursor: 'pointer',
            fontWeight: 500,
          }}
        >
          + 新建用例
        </button>
      </div>

      {/* 列表 */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px' }}>加载中...</div>
      ) : cases.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px', color: colors.textMuted }}>
          暂无测试用例
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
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
  <div style={{
    padding: '20px',
    border: `1px solid ${colors.borderLight}`,
    borderRadius: '8px',
    backgroundColor: colors.white,
  }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
      <div>
        <div style={{ fontWeight: 'bold', marginBottom: '6px' }}>{testCase.name}</div>
        <span style={{
          padding: '4px 10px',
          borderRadius: '4px',
          backgroundColor: colors.background,
          fontSize: '12px',
        }}>
          {sceneDisplayNames[testCase.scene]}
        </span>
      </div>
    </div>
    <div style={{
      padding: '12px',
      backgroundColor: colors.background,
      borderRadius: '6px',
      marginBottom: '16px',
      maxHeight: '120px',
      overflow: 'auto',
      fontSize: '13px',
      lineHeight: '1.5',
    }}>
      {testCase.content}
    </div>
    <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
      <button
        onClick={onEdit}
        style={{
          padding: '6px 16px',
          border: `1px solid ${colors.primary}`,
          backgroundColor: colors.white,
          color: colors.primary,
          borderRadius: '4px',
          cursor: 'pointer',
          fontSize: '13px',
        }}
      >
        编辑
      </button>
      <button
        onClick={onDelete}
        style={{
          padding: '6px 16px',
          border: `1px solid ${colors.error}`,
          backgroundColor: colors.white,
          color: colors.error,
          borderRadius: '4px',
          cursor: 'pointer',
          fontSize: '13px',
        }}
      >
        删除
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
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: colors.white,
          padding: '28px',
          borderRadius: '12px',
          width: '520px',
        }}
        onClick={e => e.stopPropagation()}
      >
        <h3 style={{ margin: '0 0 20px 0', fontSize: '18px' }}>
          {testCase ? '编辑测试用例' : '新建测试用例'}
        </h3>

        {error && (
          <div style={{
            marginBottom: '16px',
            padding: '10px 14px',
            backgroundColor: '#fff2f0',
            border: '1px solid #ffccc7',
            borderRadius: '6px',
            color: '#cf1322',
            fontSize: '14px',
          }}>
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 500 }}>
              用例名称 <span style={{ color: colors.error }}>*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                border: `1px solid ${colors.border}`,
                borderRadius: '6px',
                boxSizing: 'border-box',
              }}
              placeholder="输入用例名称"
            />
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 500 }}>
              场景 <span style={{ color: colors.error }}>*</span>
            </label>
            <select
              value={scene}
              onChange={e => setScene(e.target.value as Scene)}
              style={{
                width: '100%',
                padding: '10px 12px',
                border: `1px solid ${colors.border}`,
                borderRadius: '6px',
              }}
            >
              <option value="text">文本生成</option>
              <option value="image">图像生成</option>
              <option value="audio">语音合成</option>
              <option value="image_edit">图像编辑</option>
            </select>
          </div>

          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 500 }}>
              测试内容 <span style={{ color: colors.error }}>*</span>
            </label>
            <textarea
              value={content}
              onChange={e => setContent(e.target.value)}
              style={{
                width: '100%',
                height: '160px',
                padding: '10px 12px',
                border: `1px solid ${colors.border}`,
                borderRadius: '6px',
                resize: 'vertical',
                boxSizing: 'border-box',
              }}
              placeholder="输入测试内容..."
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '10px 20px',
                border: `1px solid ${colors.border}`,
                backgroundColor: colors.white,
                borderRadius: '6px',
                cursor: 'pointer',
              }}
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              style={{
                padding: '10px 24px',
                border: 'none',
                backgroundColor: saving ? colors.border : colors.primary,
                color: colors.white,
                borderRadius: '6px',
                cursor: saving ? 'not-allowed' : 'pointer',
                fontWeight: 500,
              }}
            >
              {saving ? '保存中...' : '保存'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ModelTestHistoryPage;
