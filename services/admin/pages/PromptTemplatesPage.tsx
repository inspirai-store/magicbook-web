/**
 * 提示词模板管理页面
 * 功能：模板 CRUD、预览、版本管理
 */

import React, { useState, useEffect, useCallback } from 'react';
import { ApiClient } from '../src/core';
import { useToastContext } from '../src/components/Toast';
import { useConfirm } from '../src/components/ConfirmDialog';
import {
  FileText,
  Plus,
  Edit,
  Trash2,
  Eye,
  History,
  RotateCcw,
  Check,
  X,
  ChevronDown,
  AlertCircle,
  Save,
  Play,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  PromptTemplate,
  TemplateVersion,
  TemplateVariable,
  listTemplates,
  getTemplate,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  renderTemplate,
  listTemplateVersions,
  rollbackTemplate,
  parseVariables,
  stringifyVariables,
  sceneDisplayNames,
  functionKeyDisplayNames,
} from '../src/api/promptTemplatesApi';

interface PromptTemplatesPageProps {
  adminApi: ApiClient;
}

// 提供商显示名称映射
const providerDisplayNames: Record<string, string> = {
  default: '默认',
  gemini: 'Google Gemini',
  openai: 'OpenAI',
  qwen: '阿里千问',
  claude: 'Claude',
  deepseek: 'DeepSeek',
};

export function PromptTemplatesPage({ adminApi }: PromptTemplatesPageProps) {
  const toast = useToastContext();
  const confirm = useConfirm();

  // 状态
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 筛选状态
  const [filterProvider, setFilterProvider] = useState<string>('');
  const [filterScene, setFilterScene] = useState<string>('');

  // 编辑状态
  const [editingTemplate, setEditingTemplate] = useState<PromptTemplate | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // 预览状态
  const [previewTemplate, setPreviewTemplate] = useState<string>('');
  const [previewVariables, setPreviewVariables] = useState<Record<string, string>>({});
  const [previewResult, setPreviewResult] = useState<string>('');
  const [previewError, setPreviewError] = useState<string | null>(null);

  // 版本历史状态
  const [showHistory, setShowHistory] = useState(false);
  const [historyTemplateId, setHistoryTemplateId] = useState<number | null>(null);
  const [versions, setVersions] = useState<TemplateVersion[]>([]);

  // 加载模板列表
  const loadTemplates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: { provider?: string; scene?: string } = {};
      if (filterProvider) params.provider = filterProvider;
      if (filterScene) params.scene = filterScene;
      const data = await listTemplates(adminApi, params);
      setTemplates(data.templates || []);
    } catch (err) {
      setError('加载模板列表失败');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [adminApi, filterProvider, filterScene]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  // 创建新模板
  const handleCreate = () => {
    setIsCreating(true);
    setEditingTemplate({
      id: 0,
      provider_name: 'default',
      scene: 'text',
      function_key: 'story_generation',
      name: '',
      template: '',
      variables: '[]',
      is_active: true,
      version: 1,
      created_at: '',
      updated_at: '',
    });
  };

  // 编辑模板
  const handleEdit = (template: PromptTemplate) => {
    setIsCreating(false);
    setEditingTemplate({ ...template });
    setPreviewTemplate(template.template);
  };

  // 保存模板
  const handleSave = async () => {
    if (!editingTemplate) return;

    try {
      if (isCreating) {
        await createTemplate(adminApi, {
          provider_name: editingTemplate.provider_name,
          scene: editingTemplate.scene,
          function_key: editingTemplate.function_key,
          name: editingTemplate.name,
          template: editingTemplate.template,
          variables: editingTemplate.variables,
          change_note: '初始版本',
        });
      } else {
        await updateTemplate(adminApi, editingTemplate.id, {
          name: editingTemplate.name,
          template: editingTemplate.template,
          variables: editingTemplate.variables,
          is_active: editingTemplate.is_active,
          change_note: '更新模板',
        });
      }
      setEditingTemplate(null);
      setIsCreating(false);
      loadTemplates();
    } catch (err) {
      setError('保存模板失败');
      console.error(err);
    }
  };

  // 删除模板
  const handleDelete = async (id: number) => {
    const confirmed = await confirm({ message: '确定要删除这个模板吗？', confirmType: 'danger' });
    if (!confirmed) return;
    try {
      await deleteTemplate(adminApi, id);
      loadTemplates();
    } catch (err) {
      setError('删除模板失败');
      console.error(err);
    }
  };

  // 预览模板
  const handlePreview = async () => {
    if (!previewTemplate) return;
    setPreviewError(null);
    try {
      const result = await renderTemplate(adminApi, {
        template: previewTemplate,
        variables: previewVariables,
      });
      if (result.errors && result.errors.length > 0) {
        setPreviewError(result.errors.join('\n'));
        setPreviewResult('');
      } else {
        setPreviewResult(result.rendered);
      }
    } catch (err) {
      setPreviewError('渲染失败');
      console.error(err);
    }
  };

  // 查看版本历史
  const handleShowHistory = async (templateId: number) => {
    setHistoryTemplateId(templateId);
    setShowHistory(true);
    try {
      const data = await listTemplateVersions(adminApi, templateId, 10);
      setVersions(data.versions || []);
    } catch (err) {
      console.error('加载版本历史失败:', err);
    }
  };

  // 回滚版本
  const handleRollback = async (version: number) => {
    if (!historyTemplateId) return;
    const confirmed = await confirm({ message: `确定要回滚到版本 v${version} 吗？`, confirmType: 'danger' });
    if (!confirmed) return;
    try {
      await rollbackTemplate(adminApi, historyTemplateId, version);
      setShowHistory(false);
      loadTemplates();
    } catch (err) {
      setError('回滚失败');
      console.error(err);
    }
  };

  return (
    <div className="space-y-4">
      {/* 顶部标题栏 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-md border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">提示词模板</h2>
          <p className="text-xs text-slate-500 font-medium mt-1">管理用于生成故事、图片和语音的 Prompt 模板</p>
        </div>
        <div className="flex items-center gap-2">
          {/* 筛选器 */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <select
                value={filterProvider}
                onChange={(e) => setFilterProvider(e.target.value)}
                className="appearance-none pl-3 pr-8 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary transition-all cursor-pointer hover:bg-slate-100"
              >
                <option value="">全部厂商</option>
                <option value="default">默认</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
                <option value="qwen">阿里千问</option>
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
            </div>
            
            <div className="relative">
              <select
                value={filterScene}
                onChange={(e) => setFilterScene(e.target.value)}
                className="appearance-none pl-3 pr-8 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary transition-all cursor-pointer hover:bg-slate-100"
              >
                <option value="">全部场景</option>
                <option value="text">文本生成</option>
                <option value="image">图像生成</option>
                <option value="audio">语音合成</option>
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
            </div>
          </div>

          <div className="w-px h-6 bg-slate-200 mx-1" />

          <button
            onClick={handleCreate}
            className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            新建模板
          </button>
        </div>
      </div>

      {/* 错误提示 */}
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-md flex items-center gap-2 text-rose-700">
          <AlertCircle className="w-4 h-4" />
          <span className="text-xs font-medium">{error}</span>
          <button onClick={() => setError(null)} className="ml-auto p-1 hover:bg-rose-100 rounded">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 模板列表 (Dense List) */}
      <div className="bg-white rounded-md border border-slate-200 shadow-sm divide-y divide-slate-100">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin" />
            <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-3">加载模板中</p>
          </div>
        ) : templates.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <FileText className="text-slate-200 w-10 h-10 mb-3" />
            <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">暂无模板</p>
          </div>
        ) : (
          templates.map((template) => (
            <div
              key={template.id}
              className="group flex items-center gap-4 p-3 hover:bg-slate-50 transition-colors"
            >
              {/* Icon / Status */}
              <div className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 border ${
                template.is_active ? 'bg-emerald-50 border-emerald-100 text-emerald-600' : 'bg-slate-50 border-slate-200 text-slate-400'
              }`}>
                <FileText className="w-4 h-4" />
              </div>

              {/* Main Info */}
              <div className="flex-1 min-w-0 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                {/* Name & Version */}
                <div className="md:col-span-4 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {template.name || '未命名模板'}
                    </h3>
                    <span className="px-1.5 py-0.5 text-[9px] font-mono bg-slate-100 text-slate-500 rounded border border-slate-200">
                      v{template.version}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400">
                    <span className={template.is_active ? 'text-emerald-600 font-bold' : ''}>
                      {template.is_active ? '已启用' : '已禁用'}
                    </span>
                    <span>•</span>
                    <span>ID: {template.id}</span>
                  </div>
                </div>

                {/* Metadata */}
                <div className="md:col-span-5 flex items-center gap-3 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-50 rounded border border-slate-100">
                    <span className="text-[10px] text-slate-400 font-bold uppercase">Vendor</span>
                    <span className="font-medium">{providerDisplayNames[template.provider_name] || template.provider_name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-50 rounded border border-slate-100">
                    <span className="text-[10px] text-slate-400 font-bold uppercase">Scene</span>
                    <span className="font-medium">{sceneDisplayNames[template.scene] || template.scene}</span>
                  </div>
                </div>

                {/* Function Key */}
                <div className="md:col-span-3 text-right">
                  <span className="text-[10px] font-mono text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded">
                    {functionKeyDisplayNames[template.function_key] || template.function_key}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => handleEdit(template)}
                  className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-md transition-colors"
                  title="编辑"
                >
                  <Edit className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleShowHistory(template.id)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                  title="历史版本"
                >
                  <History className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleDelete(template.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-md transition-colors"
                  title="删除"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* 编辑模态框 */}
      <AnimatePresence>
        {editingTemplate && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setEditingTemplate(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-lg shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col border border-slate-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
                <h2 className="text-base font-bold text-slate-900">
                  {isCreating ? '新建模板' : '编辑模板'}
                </h2>
                <button
                  onClick={() => setEditingTemplate(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto flex-1 space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">模板名称</label>
                    <input
                      type="text"
                      value={editingTemplate.name}
                      onChange={(e) =>
                        setEditingTemplate({ ...editingTemplate, name: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                      placeholder="输入模板名称"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">提供商</label>
                    <div className="relative">
                      <select
                        value={editingTemplate.provider_name}
                        onChange={(e) =>
                          setEditingTemplate({ ...editingTemplate, provider_name: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none"
                        disabled={!isCreating}
                      >
                        <option value="default">默认</option>
                        <option value="gemini">Google Gemini</option>
                        <option value="openai">OpenAI</option>
                        <option value="qwen">阿里千问</option>
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">场景</label>
                    <div className="relative">
                      <select
                        value={editingTemplate.scene}
                        onChange={(e) =>
                          setEditingTemplate({ ...editingTemplate, scene: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none"
                        disabled={!isCreating}
                      >
                        <option value="text">文本生成</option>
                        <option value="image">图像生成</option>
                        <option value="audio">语音合成</option>
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">功能点</label>
                    <div className="relative">
                      <select
                        value={editingTemplate.function_key}
                        onChange={(e) =>
                          setEditingTemplate({ ...editingTemplate, function_key: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none"
                        disabled={!isCreating}
                      >
                        <option value="story_generation">故事生成</option>
                        <option value="cover_image">封面图生成</option>
                        <option value="page_image">页面插图生成</option>
                        <option value="character_image">角色参考图生成</option>
                        <option value="tts_narration">TTS 旁白</option>
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-600">模板内容</label>
                  <textarea
                    value={editingTemplate.template}
                    onChange={(e) => {
                      setEditingTemplate({ ...editingTemplate, template: e.target.value });
                      setPreviewTemplate(e.target.value);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    rows={12}
                    placeholder="输入模板内容，支持 Go template 语法..."
                  />
                </div>

                {/* 预览区域 */}
                <div className="border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">预览测试</h3>
                    <button
                      onClick={handlePreview}
                      className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md transition-colors"
                    >
                      <Play className="w-3 h-3" />
                      渲染预览
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400">测试变量 (JSON)</label>
                      <textarea
                        value={JSON.stringify(previewVariables, null, 2)}
                        onChange={(e) => {
                          try {
                            setPreviewVariables(JSON.parse(e.target.value));
                          } catch { /* ignore */ }
                        }}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md font-mono text-xs focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none"
                        rows={6}
                        placeholder='{"age": "5", "theme": "友谊"}'
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400">渲染结果</label>
                      {previewError ? (
                        <div className="w-full h-full px-3 py-2 border border-rose-200 bg-rose-50 rounded-md text-xs text-rose-600 font-mono overflow-auto">
                          {previewError}
                        </div>
                      ) : (
                        <textarea
                          value={previewResult}
                          readOnly
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md font-mono text-xs focus:outline-none"
                          rows={6}
                          placeholder="点击「渲染预览」查看结果"
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/50 shrink-0">
                <button
                  onClick={() => setEditingTemplate(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-white hover:shadow-sm border border-transparent hover:border-slate-200 rounded-md transition-all"
                >
                  取消
                </button>
                <button
                  onClick={handleSave}
                  className="btn-primary px-4 py-2 text-xs flex items-center gap-2"
                >
                  <Save className="w-3.5 h-3.5" />
                  保存模板
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 版本历史模态框 */}
      <AnimatePresence>
        {showHistory && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setShowHistory(false)}
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="bg-white rounded-lg shadow-2xl w-full max-w-2xl max-h-[80vh] overflow-hidden border border-slate-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-500" />
                  版本历史
                </h2>
                <button
                  onClick={() => setShowHistory(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto max-h-[calc(80vh-60px)] space-y-3">
                {versions.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-xs font-bold uppercase tracking-widest">暂无版本历史</div>
                ) : (
                  versions.map((version, index) => (
                    <div
                      key={version.id}
                      className={`p-3 border rounded-md ${
                        index === 0 ? 'border-indigo-200 bg-indigo-50/50' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-700">v{version.version}</span>
                          {index === 0 && (
                            <span className="px-1.5 py-0.5 text-[9px] bg-indigo-100 text-indigo-700 font-bold rounded uppercase tracking-wider">
                              Current
                            </span>
                          )}
                        </div>
                        {index > 0 && (
                          <button
                            onClick={() => handleRollback(version.version)}
                            className="flex items-center gap-1 px-2 py-1 text-[10px] font-bold text-indigo-600 hover:bg-indigo-100 rounded transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" />
                            回滚
                          </button>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-2 mb-1">
                        <span>{version.changed_by || 'Unknown'}</span>
                        <span className="w-1 h-1 rounded-full bg-slate-300" />
                        <span>{new Date(version.created_at).toLocaleString()}</span>
                      </div>
                      {version.change_note && (
                        <div className="text-xs text-slate-600 bg-slate-50 px-2 py-1.5 rounded mt-2 border border-slate-100">
                          {version.change_note}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
