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
    <div className="p-6 max-w-7xl mx-auto">
      {/* 页面标题 */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <FileText className="w-8 h-8 text-indigo-600" />
          <h1 className="text-2xl font-bold text-gray-900">提示词模板管理</h1>
        </div>
        <button
          onClick={handleCreate}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          新建模板
        </button>
      </div>

      {/* 错误提示 */}
      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-700">
          <AlertCircle className="w-5 h-5" />
          {error}
          <button onClick={() => setError(null)} className="ml-auto">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 筛选器 */}
      <div className="flex gap-4 mb-6">
        <select
          value={filterProvider}
          onChange={(e) => setFilterProvider(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
        >
          <option value="">全部提供商</option>
          <option value="default">默认</option>
          <option value="gemini">Google Gemini</option>
          <option value="openai">OpenAI</option>
          <option value="qwen">阿里千问</option>
        </select>
        <select
          value={filterScene}
          onChange={(e) => setFilterScene(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
        >
          <option value="">全部场景</option>
          <option value="text">文本生成</option>
          <option value="image">图像生成</option>
          <option value="audio">语音合成</option>
        </select>
      </div>

      {/* 模板列表 */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      ) : templates.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          暂无模板，点击"新建模板"创建第一个
        </div>
      ) : (
        <div className="grid gap-4">
          {templates.map((template) => (
            <div
              key={template.id}
              className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <h3 className="text-lg font-semibold text-gray-900">
                      {template.name || '未命名模板'}
                    </h3>
                    <span
                      className={`px-2 py-0.5 text-xs rounded-full ${
                        template.is_active
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {template.is_active ? '启用' : '禁用'}
                    </span>
                    <span className="px-2 py-0.5 text-xs bg-indigo-100 text-indigo-700 rounded-full">
                      v{template.version}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-gray-600">
                    <span>
                      提供商: {providerDisplayNames[template.provider_name] || template.provider_name}
                    </span>
                    <span>
                      场景: {sceneDisplayNames[template.scene] || template.scene}
                    </span>
                    <span>
                      功能: {functionKeyDisplayNames[template.function_key] || template.function_key}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleEdit(template)}
                    className="p-2 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                    title="编辑"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleShowHistory(template.id)}
                    className="p-2 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                    title="版本历史"
                  >
                    <History className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(template.id)}
                    className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="删除"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 编辑模态框 */}
      <AnimatePresence>
        {editingTemplate && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={() => setEditingTemplate(null)}
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-lg font-semibold">
                  {isCreating ? '新建模板' : '编辑模板'}
                </h2>
                <button
                  onClick={() => setEditingTemplate(null)}
                  className="p-1 hover:bg-gray-100 rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto max-h-[calc(90vh-120px)]">
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      模板名称
                    </label>
                    <input
                      type="text"
                      value={editingTemplate.name}
                      onChange={(e) =>
                        setEditingTemplate({ ...editingTemplate, name: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      placeholder="输入模板名称"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      提供商
                    </label>
                    <select
                      value={editingTemplate.provider_name}
                      onChange={(e) =>
                        setEditingTemplate({ ...editingTemplate, provider_name: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      disabled={!isCreating}
                    >
                      <option value="default">默认</option>
                      <option value="gemini">Google Gemini</option>
                      <option value="openai">OpenAI</option>
                      <option value="qwen">阿里千问</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      场景
                    </label>
                    <select
                      value={editingTemplate.scene}
                      onChange={(e) =>
                        setEditingTemplate({ ...editingTemplate, scene: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      disabled={!isCreating}
                    >
                      <option value="text">文本生成</option>
                      <option value="image">图像生成</option>
                      <option value="audio">语音合成</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      功能点
                    </label>
                    <select
                      value={editingTemplate.function_key}
                      onChange={(e) =>
                        setEditingTemplate({ ...editingTemplate, function_key: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      disabled={!isCreating}
                    >
                      <option value="story_generation">故事生成</option>
                      <option value="cover_image">封面图生成</option>
                      <option value="page_image">页面插图生成</option>
                      <option value="character_image">角色参考图生成</option>
                      <option value="tts_narration">TTS 旁白</option>
                    </select>
                  </div>
                </div>

                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    模板内容
                  </label>
                  <textarea
                    value={editingTemplate.template}
                    onChange={(e) => {
                      setEditingTemplate({ ...editingTemplate, template: e.target.value });
                      setPreviewTemplate(e.target.value);
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent font-mono text-sm"
                    rows={12}
                    placeholder="输入模板内容，支持 Go template 语法，如 {{.age}}, {{if .condition}}...{{end}}"
                  />
                </div>

                {/* 预览区域 */}
                <div className="border-t border-gray-200 pt-4">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-medium text-gray-700">预览测试</h3>
                    <button
                      onClick={handlePreview}
                      className="flex items-center gap-1 px-3 py-1 text-sm bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                    >
                      <Play className="w-3 h-3" />
                      渲染预览
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">
                        测试变量 (JSON)
                      </label>
                      <textarea
                        value={JSON.stringify(previewVariables, null, 2)}
                        onChange={(e) => {
                          try {
                            setPreviewVariables(JSON.parse(e.target.value));
                          } catch {
                            // 忽略解析错误
                          }
                        }}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-xs"
                        rows={4}
                        placeholder='{"age": "5", "theme": "友谊"}'
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">渲染结果</label>
                      {previewError ? (
                        <div className="w-full px-3 py-2 border border-red-300 bg-red-50 rounded-lg text-xs text-red-600">
                          {previewError}
                        </div>
                      ) : (
                        <textarea
                          value={previewResult}
                          readOnly
                          className="w-full px-3 py-2 border border-gray-300 bg-gray-50 rounded-lg font-mono text-xs"
                          rows={4}
                          placeholder="点击「渲染预览」查看结果"
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-gray-200 flex justify-end gap-3">
                <button
                  onClick={() => setEditingTemplate(null)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleSave}
                  className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
                >
                  <Save className="w-4 h-4" />
                  保存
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
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={() => setShowHistory(false)}
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[80vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <History className="w-5 h-5" />
                  版本历史
                </h2>
                <button
                  onClick={() => setShowHistory(false)}
                  className="p-1 hover:bg-gray-100 rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto max-h-[calc(80vh-60px)]">
                {versions.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">暂无版本历史</div>
                ) : (
                  <div className="space-y-3">
                    {versions.map((version, index) => (
                      <div
                        key={version.id}
                        className={`p-3 border rounded-lg ${
                          index === 0 ? 'border-indigo-200 bg-indigo-50' : 'border-gray-200'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">v{version.version}</span>
                            {index === 0 && (
                              <span className="px-2 py-0.5 text-xs bg-indigo-100 text-indigo-700 rounded-full">
                                当前版本
                              </span>
                            )}
                          </div>
                          {index > 0 && (
                            <button
                              onClick={() => handleRollback(version.version)}
                              className="flex items-center gap-1 px-2 py-1 text-xs text-indigo-600 hover:bg-indigo-100 rounded transition-colors"
                            >
                              <RotateCcw className="w-3 h-3" />
                              回滚
                            </button>
                          )}
                        </div>
                        <div className="text-sm text-gray-600">
                          <span>修改人: {version.changed_by || '未知'}</span>
                          <span className="mx-2">|</span>
                          <span>
                            时间: {new Date(version.created_at).toLocaleString()}
                          </span>
                        </div>
                        {version.change_note && (
                          <div className="mt-1 text-sm text-gray-500">
                            备注: {version.change_note}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
