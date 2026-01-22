/**
 * 模型测试工作台
 * 支持并排测试多个 AI 模型，手动评判结果
 */

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { ApiClient } from '../../api/client';
import { AIProvider, getAIProviders } from '../../api/aiProvidersApi';
import { listCharacters } from '../../api/charactersApi';
import { listActiveVoices, VoiceClone } from '../../api/voiceApi';
import { CharacterProfile } from '../../types';
import {
  ModelTestResult,
  ModelTestCase,
  ModelSelection,
  Scene,
  runTest,
  evaluateResult,
  retestResult,
  listTestCases,
  createTestCaseFromSession,
  sceneDisplayNames,
  labelDisplayNames,
} from '../../api/modelTestApi';
import { StreamingAudioPlayer } from '../../components/StreamingAudioPlayer';
import { Play, RotateCcw, Save, AlertCircle, CheckCircle2, Clock, XCircle, RefreshCw } from 'lucide-react';

// ============================================================================
// 类型定义
// ============================================================================

interface ModelTestPageProps {
  client: ApiClient;
}

interface ModelInfo {
  id: string;
  name: string;
  description: string;
  scene: string;
  provider_id?: number;
}

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastState {
  visible: boolean;
  message: string;
  type: ToastType;
}

// 支持的测试场景
const SCENES: Scene[] = ['text', 'image', 'audio', 'image_edit'];

// 评判标签
const EVALUATION_LABELS = ['excellent', 'good', 'acceptable', 'poor'] as const;

// ============================================================================
// 样式定义
// ============================================================================

const styles = {
  colors: {
    primary: '#4f6ef7',
    primaryLight: '#eef2ff',
    border: '#e2e8f0',
    background: '#f8fafc',
    white: '#ffffff',
    textPrimary: '#1e293b',
    textSecondary: '#64748b',
    textMuted: '#94a3b8',
    success: '#10b981',
    error: '#ef4444',
    warning: '#f59e0b',
    info: '#3b82f6',
  },
  label: {
    display: 'block',
    fontSize: '14px',
    fontWeight: 500,
    color: '#374151',
    marginBottom: '8px',
  } as React.CSSProperties,
  baseSelect: {
    width: '100%',
    height: '36px',
    padding: '0 12px',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '6px',
    fontSize: '14px',
    outline: 'none',
  } as React.CSSProperties,
  baseInput: {
    width: '100%',
    height: '36px',
    padding: '0 12px',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '6px',
    fontSize: '14px',
    outline: 'none',
  } as React.CSSProperties,
  baseButton: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    padding: '8px 16px',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '6px',
    fontSize: '14px',
    cursor: 'pointer',
    transition: 'all 0.2s',
  } as React.CSSProperties,
  primaryButton: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    padding: '8px 16px',
    backgroundColor: '#4f6ef7',
    color: '#ffffff',
    border: 'none',
    borderRadius: '6px',
    fontSize: '14px',
    cursor: 'pointer',
    transition: 'all 0.2s',
  } as React.CSSProperties,
  rightPanel: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    padding: '20px',
    overflow: 'auto',
  } as React.CSSProperties,
  flexBetween: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  } as React.CSSProperties,
  modelListContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    maxHeight: '300px',
    overflow: 'auto',
  } as React.CSSProperties,
  providerGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  } as React.CSSProperties,
  providerName: {
    fontSize: '12px',
    fontWeight: 600,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  } as React.CSSProperties,
  modelGrid: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px',
  } as React.CSSProperties,
  modelCheckbox: (isSelected: boolean): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px 12px',
    backgroundColor: isSelected ? '#eef2ff' : '#f8fafc',
    border: `1px solid ${isSelected ? '#4f6ef7' : '#e2e8f0'}`,
    borderRadius: '6px',
    fontSize: '13px',
    cursor: 'pointer',
    transition: 'all 0.2s',
  }),
  emptyState: {
    textAlign: 'center',
    padding: '40px',
    color: '#94a3b8',
  } as React.CSSProperties,
  resultsGrid: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  } as React.CSSProperties,
  card: {
    backgroundColor: '#ffffff',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    padding: '16px',
  } as React.CSSProperties,
  outputArea: {
    backgroundColor: '#f8fafc',
    borderRadius: '6px',
    padding: '12px',
    marginBottom: '12px',
    minHeight: '60px',
    maxHeight: '300px',
    overflow: 'auto',
  } as React.CSSProperties,
  statusBadge: (status: string): React.CSSProperties => {
    const colors: Record<string, { bg: string; text: string }> = {
      pending: { bg: '#fef3c7', text: '#92400e' },
      running: { bg: '#dbeafe', text: '#1e40af' },
      retesting: { bg: '#dbeafe', text: '#1e40af' },
      completed: { bg: '#d1fae5', text: '#065f46' },
      failed: { bg: '#fee2e2', text: '#991b1b' },
    };
    const color = colors[status] || colors.pending;
    return {
      display: 'inline-flex',
      alignItems: 'center',
      padding: '2px 8px',
      fontSize: '11px',
      fontWeight: 500,
      borderRadius: '4px',
      backgroundColor: color.bg,
      color: color.text,
    };
  },
  evaluateButton: (label: string, isSelected: boolean): React.CSSProperties => {
    const colors: Record<string, string> = {
      excellent: '#10b981',
      good: '#3b82f6',
      acceptable: '#f59e0b',
      poor: '#ef4444',
    };
    const baseColor = colors[label] || '#64748b';
    return {
      padding: '4px 12px',
      fontSize: '12px',
      borderRadius: '4px',
      border: `1px solid ${isSelected ? baseColor : '#e2e8f0'}`,
      backgroundColor: isSelected ? baseColor : '#ffffff',
      color: isSelected ? '#ffffff' : '#64748b',
      cursor: 'pointer',
      transition: 'all 0.2s',
    };
  },
  toastStyle: (type: ToastType): React.CSSProperties => {
    const colors: Record<ToastType, { bg: string; border: string }> = {
      success: { bg: '#d1fae5', border: '#10b981' },
      error: { bg: '#fee2e2', border: '#ef4444' },
      warning: { bg: '#fef3c7', border: '#f59e0b' },
      info: { bg: '#dbeafe', border: '#3b82f6' },
    };
    const color = colors[type];
    return {
      position: 'fixed',
      bottom: '24px',
      right: '24px',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '12px 20px',
      backgroundColor: color.bg,
      borderLeft: `4px solid ${color.border}`,
      borderRadius: '6px',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
      zIndex: 1000,
    };
  },
  toastIcons: {
    success: <CheckCircle2 className="w-4 h-4 text-green-600" />,
    error: <XCircle className="w-4 h-4 text-red-600" />,
    warning: <AlertCircle className="w-4 h-4 text-yellow-600" />,
    info: <Clock className="w-4 h-4 text-blue-600" />,
  } as Record<ToastType, React.ReactNode>,
  errorContainer: {
    padding: '12px',
    backgroundColor: '#fef2f2',
    borderRadius: '6px',
    border: '1px solid #fecaca',
  } as React.CSSProperties,
  errorTitle: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#dc2626',
    fontWeight: 500,
    marginBottom: '8px',
  } as React.CSSProperties,
  suggestionBox: {
    fontSize: '13px',
    color: '#64748b',
    marginBottom: '8px',
  } as React.CSSProperties,
  detailToggle: {
    fontSize: '12px',
    color: '#3b82f6',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    padding: 0,
  } as React.CSSProperties,
  errorDetail: {
    marginTop: '8px',
    padding: '8px',
    backgroundColor: '#ffffff',
    borderRadius: '4px',
    fontSize: '12px',
    fontFamily: 'monospace',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-all',
  } as React.CSSProperties,
};

// ============================================================================
// 主组件
// ============================================================================

export const ModelTestPage: React.FC<ModelTestPageProps> = ({ client }) => {
  // 基础状态
  const [scene, setScene] = useState<Scene>('text');
  const [inputContent, setInputContent] = useState('');
  const [sourceImageURL, setSourceImageURL] = useState('');
  const [providers, setProviders] = useState<AIProvider[]>([]);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [selectedModels, setSelectedModels] = useState<ModelSelection[]>([]);
  const [testCases, setTestCases] = useState<ModelTestCase[]>([]);
  const [selectedTestCase, setSelectedTestCase] = useState<number | null>(null);
  const [characters, setCharacters] = useState<CharacterProfile[]>([]);
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<number[]>([]);
  const [voices, setVoices] = useState<VoiceClone[]>([]);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('');
  const [useStreamingMode, setUseStreamingMode] = useState(false);
  const [streamingModel, setStreamingModel] = useState('qwen3-tts-flash-realtime');

  // UI 状态
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [results, setResults] = useState<ModelTestResult[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastState>({ visible: false, message: '', type: 'info' });

  // ============================================================================
  // 通用方法
  // ============================================================================

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    setToast({ visible: true, message, type });
    setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 3000);
  }, []);

  // ============================================================================
  // 数据加载
  // ============================================================================

  const loadProviders = useCallback(async () => {
    try {
      const resp = await getAIProviders(client);
      setProviders(resp.providers.filter(p => p.is_enabled));
    } catch (error) {
      console.error('加载提供商失败:', error);
    }
  }, [client]);

  const loadModels = useCallback(async (targetScene: string) => {
    try {
      const modelScene = targetScene === 'image_edit' ? 'image' : targetScene;
      const resp = await client.get<{ models: ModelInfo[] }>(
        `/api/admin/ai/models?scene=${modelScene}`
      );
      setModels(resp.models || []);
    } catch (error) {
      console.error('加载模型失败:', error);
    }
  }, [client]);

  const loadTestCases = useCallback(async (targetScene: string) => {
    try {
      const resp = await listTestCases(client, { scene: targetScene });
      setTestCases(resp.cases || []);
    } catch (error) {
      console.error('加载测试用例失败:', error);
    }
  }, [client]);

  const loadCharacters = useCallback(async () => {
    try {
      const resp = await listCharacters(client, { page_size: 100, include_public: true });
      setCharacters(resp.characters || []);
    } catch (error) {
      console.error('加载角色列表失败:', error);
    }
  }, [client]);

  const loadVoices = useCallback(async () => {
    try {
      const voiceList = await listActiveVoices(client);
      setVoices(voiceList);
    } catch (error) {
      console.error('加载音色列表失败:', error);
    }
  }, [client]);

  useEffect(() => {
    setLoading(true);
    const tasks = [loadProviders(), loadModels(scene), loadTestCases(scene)];
    // 在 text 和 image 场景加载角色列表
    if (scene === 'text' || scene === 'image') {
      tasks.push(loadCharacters());
    }
    // 在 audio 场景加载音色列表
    if (scene === 'audio') {
      tasks.push(loadVoices());
    }
    Promise.all(tasks).finally(() => setLoading(false));
  }, [loadProviders, loadModels, loadTestCases, loadCharacters, loadVoices, scene]);

  // ============================================================================
  // 事件处理
  // ============================================================================

  const handleSceneChange = (newScene: Scene) => {
    setScene(newScene);
    setSelectedModels([]);
    setSelectedTestCase(null);
    setInputContent('');
    setSourceImageURL('');
    setSelectedCharacterIds([]);
    setSelectedVoiceId('');
    setUseStreamingMode(false);
    setResults([]);
    setCurrentSessionId(null);
  };

  const toggleModelSelection = (providerId: number, modelId: string) => {
    const isSelected = selectedModels.some(
      m => m.provider_id === providerId && m.model_id === modelId
    );
    if (isSelected) {
      setSelectedModels(selectedModels.filter(
        m => !(m.provider_id === providerId && m.model_id === modelId)
      ));
    } else {
      setSelectedModels([...selectedModels, { provider_id: providerId, model_id: modelId }]);
    }
  };

  const handleTestCaseSelect = (caseId: number | null) => {
    setSelectedTestCase(caseId);
    if (caseId) {
      const tc = testCases.find(c => c.id === caseId);
      if (tc) setInputContent(tc.content);
    }
  };

  const handleRunTest = async () => {
    // 验证输入
    if (!inputContent.trim()) {
      showToast(scene === 'image_edit' ? '请输入编辑指令' : '请输入测试内容', 'warning');
      return;
    }
    if (scene === 'image_edit' && !sourceImageURL.trim()) {
      showToast('请输入原始图像 URL', 'warning');
      return;
    }
    if (selectedModels.length === 0) {
      showToast('请至少选择一个模型', 'warning');
      return;
    }

    setTesting(true);
    setResults([]);

    try {
      const resp = await runTest(client, {
        scene,
        input_content: inputContent,
        source_image_url: scene === 'image_edit' ? sourceImageURL : undefined,
        character_ids: (scene === 'text' || scene === 'image') && selectedCharacterIds.length > 0 ? selectedCharacterIds : undefined,
        voice_id: scene === 'audio' && selectedVoiceId ? selectedVoiceId : undefined,
        models: selectedModels,
        test_case_id: selectedTestCase ?? undefined,
      });
      setResults(resp.results);
      setCurrentSessionId(resp.session_id);
    } catch (error) {
      console.error('测试执行失败:', error);
      showToast('测试执行失败', 'error');
    } finally {
      setTesting(false);
    }
  };

  const handleEvaluate = async (resultId: number, label: string, note?: string) => {
    try {
      const updated = await evaluateResult(client, resultId, {
        label: label as 'excellent' | 'good' | 'acceptable' | 'poor' | '',
        note,
      });
      setResults(results.map(r => (r.id === resultId ? updated : r)));
    } catch (error) {
      console.error('评判保存失败:', error);
    }
  };

  const handleRetest = async (resultId: number) => {
    // 先将该结果标记为正在重测
    setResults(results.map(r => r.id === resultId ? { ...r, status: 'retesting' as any } : r));
    try {
      const updated = await retestResult(client, resultId);
      setResults(results.map(r => (r.id === resultId ? updated : r)));
      showToast('重测完成', 'success');
    } catch (error) {
      console.error('重测失败:', error);
      showToast('重测失败', 'error');
      // 恢复原状态
      setResults(results.map(r => r.id === resultId ? { ...r, status: 'error' as any } : r));
    }
  };

  const handleSaveAsTestCase = async () => {
    if (!currentSessionId) return;
    const name = prompt('请输入测试用例名称:');
    if (!name) return;

    try {
      await createTestCaseFromSession(client, currentSessionId, { name });
      await loadTestCases(scene);
      showToast('保存成功', 'success');
    } catch (error) {
      console.error('保存失败:', error);
      showToast('保存失败', 'error');
    }
  };

  // ============================================================================
  // 计算属性
  // ============================================================================

  const modelsByProvider = useMemo(() => {
    return models.reduce((acc, model) => {
      const providerId = model.provider_id || 0;
      if (!acc[providerId]) acc[providerId] = [];
      acc[providerId].push(model);
      return acc;
    }, {} as Record<number, ModelInfo[]>);
  }, [models]);

  const canRunTest = selectedModels.length > 0 && inputContent.trim();

  const inputPlaceholder = useMemo(() => {
    switch (scene) {
      case 'text': return '输入文本提示词...';
      case 'image': return '输入图像描述...';
      case 'image_edit': return '输入图像编辑指令，如"把背景改成蓝色"、"移除图片中的文字"...';
      case 'audio': return '输入要合成的文本...';
      default: return '';
    }
  }, [scene]);

  // ============================================================================
  // 渲染
  // ============================================================================

  return (
    <div className="h-[calc(100vh-100px)] -m-4 md:-m-6 lg:-m-8 flex flex-col bg-white overflow-hidden">
      {/* 顶部标题栏 */}
      <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">模型测试工作台</h2>
          <div className="text-xs text-slate-500 font-medium">多模型并发测试与效果评估</div>
        </div>
        
        {/* 场景选择 */}
        <div className="flex bg-slate-100 p-1 rounded-md">
          {SCENES.map(s => (
            <button
              key={s}
              onClick={() => handleSceneChange(s)}
              className={`px-3 py-1.5 text-xs font-bold rounded-sm transition-all ${
                scene === s 
                  ? 'bg-white text-slate-900 shadow-sm' 
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {sceneDisplayNames[s]}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* 左侧：输入区 */}
        <div className="w-[400px] border-r border-slate-200 bg-slate-50/30 flex flex-col overflow-y-auto">
          <div className="p-6 space-y-6">
            {/* 测试用例选择 */}
            <FormSection label="测试用例 (可选)">
              <select
                value={selectedTestCase ?? ''}
                onChange={e => handleTestCaseSelect(e.target.value ? Number(e.target.value) : null)}
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-md text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
              >
                <option value="">手动输入</option>
                {testCases.map(tc => (
                  <option key={tc.id} value={tc.id}>{tc.name}</option>
                ))}
              </select>
            </FormSection>

            {/* 原始图像 URL（仅图像编辑场景） */}
            {scene === 'image_edit' && (
              <FormSection label="原始图像 URL">
                <input
                  type="text"
                  value={sourceImageURL}
                  onChange={e => setSourceImageURL(e.target.value)}
                  placeholder="输入原始图像的 URL"
                  className="w-full h-9 px-3 bg-white border border-slate-200 rounded-md text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                />
                <div className="text-[10px] text-slate-400 mt-1">
                  提示：图像编辑需要提供一张原始图像，AI 将根据您的编辑指令对其进行修改
                </div>
              </FormSection>
            )}

            {/* 输入内容 */}
            <FormSection label={scene === 'image_edit' ? '编辑指令' : '测试输入'}>
              <textarea
                value={inputContent}
                onChange={e => setInputContent(e.target.value)}
                placeholder={inputPlaceholder}
                className="w-full p-3 bg-white border border-slate-200 rounded-md text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none min-h-[120px] resize-y"
              />
            </FormSection>

            {/* 角色设定（文本生成和图像生成场景） */}
            {(scene === 'text' || scene === 'image') && (
              <FormSection label={`角色设定 (${selectedCharacterIds.length} 个已选，可选)`}>
                <div className="text-[10px] text-slate-400 mb-2">
                  {scene === 'text'
                    ? '选择角色后，其名称和描述将作为上下文传递给 AI'
                    : '选择角色后，其参考图将用于保持角色外观一致性'}
                </div>
                <CharacterSelector
                  characters={characters}
                  selectedIds={selectedCharacterIds}
                  onToggle={(id) => {
                    if (selectedCharacterIds.includes(id)) {
                      setSelectedCharacterIds(selectedCharacterIds.filter(cid => cid !== id));
                    } else {
                      setSelectedCharacterIds([...selectedCharacterIds, id]);
                    }
                  }}
                />
              </FormSection>
            )}

            {/* 流式播放模式（语音合成场景） */}
            {scene === 'audio' && (
              <FormSection label="测试模式">
                <label className="flex items-center gap-2 cursor-pointer p-3 bg-white border border-slate-200 rounded-md hover:border-primary/30 transition-colors">
                  <input
                    type="checkbox"
                    checked={useStreamingMode}
                    onChange={e => setUseStreamingMode(e.target.checked)}
                    className="rounded border-slate-300 text-primary focus:ring-primary/20"
                  />
                  <span className="text-sm font-medium">流式播放模式（低延迟，边生成边播放）</span>
                </label>
                {useStreamingMode && (
                  <div className="mt-3">
                    <div className="text-xs font-bold text-slate-500 mb-1.5">
                      流式模型
                    </div>
                    <select
                      value={streamingModel}
                      onChange={e => setStreamingModel(e.target.value)}
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-md text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    >
                      <option value="qwen3-tts-flash-realtime">qwen3-tts-flash-realtime（快速）</option>
                      <option value="qwen3-tts-vc-realtime-2026-01-15">qwen3-tts-vc-realtime（声音复刻）</option>
                    </select>
                  </div>
                )}
              </FormSection>
            )}

            {/* 复刻音色选择 */}
            {scene === 'audio' && useStreamingMode && streamingModel.includes('vc') && (
              <FormSection label="复刻音色">
                <select
                  value={selectedVoiceId}
                  onChange={e => setSelectedVoiceId(e.target.value)}
                  style={styles.baseSelect}
                >
                  <option value="">使用默认音色 (Cherry)</option>
                  {voices.map(voice => (
                    <option key={voice.id} value={voice.voice_id}>
                      {voice.name} {voice.description ? `- ${voice.description}` : ''}
                    </option>
                  ))}
                </select>
                {voices.length === 0 && (
                  <div className="text-[10px] text-slate-400 mt-1">
                    暂无可用的复刻音色，请先在「声音管理」中创建
                  </div>
                )}
              </FormSection>
            )}

            {/* 流式音频播放器 */}
            {scene === 'audio' && useStreamingMode && (
              <FormSection label="流式测试">
                {inputContent.trim() ? (
                  (() => {
                    const selectedVoice = voices.find(v => v.voice_id === selectedVoiceId);
                    const actualModel = selectedVoice?.target_model || streamingModel;
                    return (
                      <StreamingAudioPlayer
                        text={inputContent}
                        model={actualModel}
                        voice={selectedVoiceId || 'Cherry'}
                        token={localStorage.getItem('admin_token') || undefined}
                        showDebug={true}
                        onComplete={(duration) => showToast(`播放完成: ${duration}ms`, 'success')}
                        onError={(err) => showToast(`播放错误: ${err}`, 'error')}
                      />
                    );
                  })()
                ) : (
                  <div className="text-sm text-slate-400 p-4 border border-dashed border-slate-200 rounded-md text-center">
                    请输入要合成的文本
                  </div>
                )}
              </FormSection>
            )}

            {/* 模型选择 */}
            {!(scene === 'audio' && useStreamingMode) && (
              <FormSection label={`选择模型 (${selectedModels.length} 个已选)`}>
                <ModelSelector
                  loading={loading}
                  models={models}
                  modelsByProvider={modelsByProvider}
                  providers={providers}
                  selectedModels={selectedModels}
                  onToggle={toggleModelSelection}
                />
              </FormSection>
            )}

            {/* 执行按钮 */}
            {!(scene === 'audio' && useStreamingMode) && (
              <div className="flex gap-2 pt-2">
                <button
                  onClick={handleRunTest}
                  disabled={testing || !canRunTest}
                  style={{
                    ...styles.primaryButton,
                    flex: 1,
                    padding: '12px 24px',
                    fontSize: '16px',
                    backgroundColor: testing ? styles.colors.border : styles.colors.primary,
                    cursor: testing ? 'not-allowed' : 'pointer',
                  }}
                >
                  {testing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      测试中...
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      执行测试
                    </>
                  )}
                </button>
                {currentSessionId && (
                  <button onClick={handleSaveAsTestCase} style={styles.baseButton}>
                    保存为用例
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 右侧：结果展示区 */}
        <div style={styles.rightPanel}>
          <h3 style={{ margin: '0 0 16px 0' }}>测试结果</h3>
          <ResultsPanel
            results={results}
            testing={testing}
            scene={scene}
            onEvaluate={handleEvaluate}
            onRetest={handleRetest}
          />
        </div>
      </div>

      {/* Toast 通知 */}
      <Toast toast={toast} />
    </div>
  );
};

// ============================================================================
// 子组件
// ============================================================================

/** 表单分组 */
const FormSection: React.FC<{
  label: string;
  children: React.ReactNode;
}> = ({ label, children }) => (
  <div style={{ marginBottom: '16px' }}>
    <label style={styles.label}>{label}</label>
    {children}
  </div>
);

/** 模型选择器 */
const ModelSelector: React.FC<{
  loading: boolean;
  models: ModelInfo[];
  modelsByProvider: Record<number, ModelInfo[]>;
  providers: AIProvider[];
  selectedModels: ModelSelection[];
  onToggle: (providerId: number, modelId: string) => void;
}> = ({ loading, models, modelsByProvider, providers, selectedModels, onToggle }) => {
  if (loading) return <div>加载中...</div>;

  if (models.length === 0) {
    return (
      <div style={{ color: styles.colors.textMuted }}>
        暂无可用模型，请先在 AI 设置中同步模型
      </div>
    );
  }

  return (
    <div style={styles.modelListContainer}>
      {Object.entries(modelsByProvider).map(([providerIdStr, providerModels]) => {
        const providerId = Number(providerIdStr);
        const provider = providers.find(p => p.id === providerId);

        return (
          <div key={providerId} style={styles.providerGroup}>
            <div style={styles.providerName}>
              {provider?.display_name || '未知提供商'}
            </div>
            <div style={styles.modelGrid}>
              {providerModels.map(model => {
                const isSelected = selectedModels.some(
                  m => m.provider_id === providerId && m.model_id === model.id
                );
                return (
                  <label key={model.id} style={styles.modelCheckbox(isSelected)}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggle(providerId, model.id)}
                      style={{ marginRight: '8px' }}
                    />
                    <span>{model.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** 角色选择器 */
const CharacterSelector: React.FC<{
  characters: CharacterProfile[];
  selectedIds: number[];
  onToggle: (id: number) => void;
}> = ({ characters, selectedIds, onToggle }) => {
  if (characters.length === 0) {
    return (
      <div style={{ color: styles.colors.textMuted, fontSize: '14px' }}>
        暂无可用角色，请先在角色库中创建角色
      </div>
    );
  }

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
      gap: '12px',
      maxHeight: '200px',
      overflowY: 'auto',
      padding: '4px',
    }}>
      {characters.map(char => {
        const isSelected = selectedIds.includes(char.id);
        return (
          <div
            key={char.id}
            onClick={() => onToggle(char.id)}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              padding: '8px',
              border: isSelected ? `2px solid ${styles.colors.primary}` : '2px solid transparent',
              borderRadius: '8px',
              backgroundColor: isSelected ? styles.colors.primaryLight : styles.colors.background,
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            <img
              src={char.image_url}
              alt={char.name}
              style={{
                width: '60px',
                height: '60px',
                borderRadius: '50%',
                objectFit: 'cover',
                marginBottom: '6px',
              }}
            />
            <span style={{
              fontSize: '12px',
              fontWeight: isSelected ? 'bold' : 'normal',
              color: isSelected ? styles.colors.primary : styles.colors.textPrimary,
              textAlign: 'center',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              maxWidth: '100%',
            }}>
              {char.name}
            </span>
          </div>
        );
      })}
    </div>
  );
};

/** 结果面板 */
const ResultsPanel: React.FC<{
  results: ModelTestResult[];
  testing: boolean;
  scene: Scene;
  onEvaluate: (resultId: number, label: string, note?: string) => void;
  onRetest: (resultId: number) => void;
}> = ({ results, testing, scene, onEvaluate, onRetest }) => {
  if (results.length === 0) {
    return (
      <div style={styles.emptyState}>
        {testing ? '正在执行测试...' : '选择模型并执行测试后，结果将在此显示'}
      </div>
    );
  }

  return (
    <div style={styles.resultsGrid}>
      {results.map(result => (
        <ResultCard
          key={result.id}
          result={result}
          scene={scene}
          onEvaluate={onEvaluate}
          onRetest={onRetest}
        />
      ))}
    </div>
  );
};

/** Toast 通知 */
const Toast: React.FC<{ toast: ToastState }> = ({ toast }) => {
  if (!toast.visible) return null;

  return (
    <div style={styles.toastStyle(toast.type)}>
      <span>{styles.toastIcons[toast.type]}</span>
      {toast.message}
    </div>
  );
};

// ============================================================================
// 结果卡片组件
// ============================================================================

interface ResultCardProps {
  result: ModelTestResult;
  scene: Scene;
  onEvaluate: (resultId: number, label: string, note?: string) => void;
  onRetest: (resultId: number) => void;
}

const ResultCard: React.FC<ResultCardProps> = ({ result, scene, onEvaluate, onRetest }) => {
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [note, setNote] = useState(result.note || '');
  const isRetesting = (result.status as string) === 'retesting';

  const handleLabelClick = (label: string) => {
    onEvaluate(result.id, label, note);
  };

  const handleNoteSave = () => {
    onEvaluate(result.id, result.label || '', note);
    setShowNoteInput(false);
  };

  return (
    <div style={styles.card}>
      {/* 头部：模型信息 */}
      <div style={{ ...styles.flexBetween, marginBottom: '12px' }}>
        <div>
          <div style={{ fontWeight: 'bold' }}>{result.model_name}</div>
          <div style={{ fontSize: '12px', color: styles.colors.textSecondary }}>
            {result.provider_name}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
          {/* 重测按钮 */}
          <button
            onClick={() => onRetest(result.id)}
            disabled={isRetesting}
            title="重新测试"
            style={{
              padding: '4px 8px',
              border: `1px solid ${styles.colors.border}`,
              borderRadius: '4px',
              backgroundColor: isRetesting ? styles.colors.background : styles.colors.white,
              cursor: isRetesting ? 'not-allowed' : 'pointer',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <span style={{
              display: 'inline-block',
              animation: isRetesting ? 'spin 1s linear infinite' : 'none',
            }}>↻</span>
            {isRetesting ? '重测中' : '重测'}
          </button>
          <div style={{ textAlign: 'right' }}>
            <span style={styles.statusBadge(isRetesting ? 'retesting' : result.status)}>
              {isRetesting ? '重测中' : result.status === 'success' ? '成功' : result.status === 'error' ? '失败' : '超时'}
            </span>
            <div style={{ fontSize: '12px', color: styles.colors.textSecondary, marginTop: '4px' }}>
              {result.latency_ms}ms
            </div>
          </div>
        </div>
      </div>

      {/* 输出内容 */}
      <div style={styles.outputArea}>
        <ResultOutput result={result} scene={scene} />
      </div>

      {/* 评判区 */}
      <EvaluationSection
        result={result}
        showNoteInput={showNoteInput}
        note={note}
        onLabelClick={handleLabelClick}
        onNoteChange={setNote}
        onNoteSave={handleNoteSave}
        onToggleNote={() => setShowNoteInput(!showNoteInput)}
      />
    </div>
  );
};

/** 结果输出 */
const ResultOutput: React.FC<{ result: ModelTestResult; scene: Scene }> = ({ result, scene }) => {
  if (result.status === 'error' || result.status === 'timeout') {
    return (
      <ErrorDisplay
        errorMessage={result.error_message || '未知错误'}
        modelName={result.model_name}
        scene={scene}
      />
    );
  }

  if (scene === 'text') {
    return <div style={{ whiteSpace: 'pre-wrap' }}>{result.output_content}</div>;
  }

  if (scene === 'image' || scene === 'image_edit') {
    return (
      <img
        src={result.output_content}
        alt={scene === 'image_edit' ? '编辑结果' : '生成结果'}
        style={{ maxWidth: '100%', borderRadius: '4px' }}
      />
    );
  }

  return <audio controls src={result.output_content} style={{ width: '100%' }} />;
};

/** 评判区域 */
const EvaluationSection: React.FC<{
  result: ModelTestResult;
  showNoteInput: boolean;
  note: string;
  onLabelClick: (label: string) => void;
  onNoteChange: (note: string) => void;
  onNoteSave: () => void;
  onToggleNote: () => void;
}> = ({ result, showNoteInput, note, onLabelClick, onNoteChange, onNoteSave, onToggleNote }) => (
  <div>
    <div style={{ marginBottom: '8px', fontSize: '12px', color: styles.colors.textSecondary }}>
      评判:
    </div>
    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
      {EVALUATION_LABELS.map(label => (
        <button
          key={label}
          onClick={() => onLabelClick(label)}
          style={styles.evaluateButton(label, result.label === label)}
        >
          {labelDisplayNames[label]}
        </button>
      ))}
      <button
        onClick={onToggleNote}
        style={styles.evaluateButton('', false)}
      >
        备注
      </button>
    </div>
    {showNoteInput && (
      <div style={{ marginTop: '8px', display: 'flex', gap: '8px' }}>
        <input
          type="text"
          value={note}
          onChange={e => onNoteChange(e.target.value)}
          placeholder="输入备注..."
          style={{ ...styles.baseInput, flex: 1, padding: '4px 8px' }}
        />
        <button
          onClick={onNoteSave}
          style={{ ...styles.primaryButton, padding: '4px 12px' }}
        >
          保存
        </button>
      </div>
    )}
    {result.note && !showNoteInput && (
      <div style={{ marginTop: '4px', fontSize: '12px', color: styles.colors.textSecondary }}>
        备注: {result.note}
      </div>
    )}
  </div>
);

// ============================================================================
// 错误显示组件
// ============================================================================

interface ErrorDisplayProps {
  errorMessage: string;
  modelName: string;
  scene: Scene;
}

/** 解析错误信息并提供建议 */
const parseErrorAndSuggest = (
  errorMessage: string,
  scene: Scene
): { title: string; detail: string; suggestion: string } => {
  const lowerError = errorMessage.toLowerCase();

  // 错误模式匹配
  const patterns = [
    {
      match: () => lowerError.includes('text_only') || lowerError.includes('返回了文本而非图像'),
      result: {
        title: '模型不支持图像生成',
        suggestion: '建议：请选择支持图像生成的模型，如 imagen-3.0-generate 或 gemini-2.0-flash-exp-image-generation',
      },
    },
    {
      match: () => lowerError.includes('no_candidates') || lowerError.includes('未返回任何候选'),
      result: {
        title: 'API 未返回内容',
        suggestion: '建议：该模型可能不支持当前场景，请尝试其他模型',
      },
    },
    {
      match: () => lowerError.includes('safety') || lowerError.includes('blocked'),
      result: {
        title: '内容被安全策略拦截',
        suggestion: '建议：请修改输入内容，避免敏感词汇或不当内容',
      },
    },
    {
      match: () => lowerError.includes('quota') || lowerError.includes('rate') || lowerError.includes('limit'),
      result: {
        title: 'API 配额或频率限制',
        suggestion: '建议：请稍后重试，或检查 API 配额设置',
      },
    },
    {
      match: () => lowerError.includes('auth') || lowerError.includes('key') || lowerError.includes('credential'),
      result: {
        title: 'API 认证失败',
        suggestion: '建议：请检查 API Key 是否正确配置',
      },
    },
    {
      match: () => lowerError.includes('timeout') || lowerError.includes('超时'),
      result: {
        title: '请求超时',
        suggestion: '建议：请检查网络连接或稍后重试',
      },
    },
    {
      match: () => lowerError.includes('not_supported') || lowerError.includes('不支持图像编辑'),
      result: {
        title: '模型不支持图像编辑',
        suggestion: '建议：请选择支持图像编辑的模型，如 Qwen (qwen-image-edit-plus/max) 或 Gemini',
      },
    },
  ];

  for (const pattern of patterns) {
    if (pattern.match()) {
      return { ...pattern.result, detail: errorMessage };
    }
  }

  // 默认错误
  const defaultTitles: Record<string, string> = {
    image: '图像生成失败',
    image_edit: '图像编辑失败',
    audio: '语音生成失败',
  };

  return {
    title: defaultTitles[scene] || '生成失败',
    detail: errorMessage,
    suggestion: '建议：请查看详细错误信息或尝试其他模型',
  };
};

const ErrorDisplay: React.FC<ErrorDisplayProps> = ({ errorMessage, modelName, scene }) => {
  const [showDetail, setShowDetail] = useState(false);
  const { title, detail, suggestion } = parseErrorAndSuggest(errorMessage, scene);

  return (
    <div style={styles.errorContainer}>
      {/* 错误标题 */}
      <div style={styles.errorTitle}>
        <span style={{ fontSize: '20px' }}>⚠️</span>
        <span style={{ fontWeight: 'bold', color: '#cf1322' }}>{title}</span>
      </div>

      {/* 建议 */}
      <div style={styles.suggestionBox}>💡 {suggestion}</div>

      {/* 展开详情按钮 */}
      <button onClick={() => setShowDetail(!showDetail)} style={styles.detailToggle}>
        {showDetail ? '▼ 收起详情' : '▶ 查看详情'}
      </button>

      {/* 详细错误信息 */}
      {showDetail && (
        <div style={styles.errorDetail}>
          <div style={{ marginBottom: '4px', color: styles.colors.textMuted }}>
            模型: {modelName}
          </div>
          {detail}
        </div>
      )}
    </div>
  );
};

export default ModelTestPage;
