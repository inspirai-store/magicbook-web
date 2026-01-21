/**
 * AI 服务配置页面
 * 管理 AI 提供商 API Key 和场景配置
 * Chatbox 风格三栏布局
 */

import React, { useState, useEffect } from 'react';
import { ApiClient } from '../src/core.ts';
import { useToastContext } from '../src/components/Toast';
import { useConfirm } from '../src/components/ConfirmDialog';
import {
  Settings,
  Key,
  X,
  RefreshCw,
  Zap,
  Sparkles,
  Image,
  Volume2,
  ChevronDown,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Download,
  Network,
  Plus,
  Trash2,
  Power,
  Package,
  ExternalLink,
  Layers,
  MessageSquare,
  Bot,
  Brain,
  Cloud,
  Search,
  Copy
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface AISettingsPageProps {
  adminApi: ApiClient;
}

// 提供商信息
interface Provider {
  id: number;
  name: string;
  display_name: string;
  has_api_key: boolean;
  api_key?: string; // 完整 API Key（用于显示和复制）
  api_base_url: string;
  is_enabled: boolean;
  use_tunnel: boolean;
  tunnel_endpoint_ids: string;
}

// 隧道节点信息
interface TunnelEndpoint {
  id: number;
  name: string;
  endpoint: string;
  region: string;
  priority: number;
  is_enabled: boolean;
  is_healthy: boolean;
}

// 场景配置信息
interface SceneConfig {
  id: number;
  scene: string;
  scene_name: string;
  provider_id: number;
  provider_name: string;
  model: string;
  is_default: boolean;
}

// 模型信息
interface ModelInfo {
  id: string;
  name: string;
  description: string;
  scene: string;
  provider_id?: number;
}

// 提供商模型（数据库存储的格式）
interface ProviderModel {
  id: number;
  provider_id: number;
  model_id: string;
  display_name: string;
  description: string;
  scene: string;
  input_limit: number;
  output_limit: number;
  is_available: boolean;
  is_synced: boolean;
}

// 提供商图标和颜色
const providerMeta: Record<string, { icon: React.ReactNode; color: string }> = {
  gemini: { icon: <Sparkles className="w-5 h-5" />, color: 'from-blue-500 to-cyan-500' },
  openai: { icon: <Bot className="w-5 h-5" />, color: 'from-emerald-500 to-teal-500' },
  claude: { icon: <Brain className="w-5 h-5" />, color: 'from-orange-500 to-amber-500' },
  deepseek: { icon: <Search className="w-5 h-5" />, color: 'from-purple-500 to-violet-500' },
  qwen: { icon: <Cloud className="w-5 h-5" />, color: 'from-orange-500 to-red-500' },
};

// 场景图标
const sceneIcons: Record<string, React.ReactNode> = {
  text: <Sparkles className="w-5 h-5" />,
  image: <Image className="w-5 h-5" />,
  audio: <Volume2 className="w-5 h-5" />,
};

// 左侧导航分类
type CategoryType = 'providers' | 'scenes' | 'tunnels';

export function AISettingsPage({ adminApi }: AISettingsPageProps) {
  const toast = useToastContext();
  const confirm = useConfirm();

  // 导航状态
  const [activeCategory, setActiveCategory] = useState<CategoryType>('providers');
  const [selectedProviderId, setSelectedProviderId] = useState<number | null>(null);

  // 数据状态
  const [providers, setProviders] = useState<Provider[]>([]);
  const [sceneConfigs, setSceneConfigs] = useState<SceneConfig[]>([]);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [providerModels, setProviderModels] = useState<Record<number, ProviderModel[]>>({});
  const [tunnelEndpoints, setTunnelEndpoints] = useState<TunnelEndpoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingScene, setTestingScene] = useState<string | null>(null);
  const [sceneTestResults, setSceneTestResults] = useState<Record<string, {
    success: boolean;
    message: string;
    imageDataUrl?: string;
    audioDataUrl?: string;
  }>>({});
  const [syncingProvider, setSyncingProvider] = useState<number | null>(null);
  const [testingApiKey, setTestingApiKey] = useState(false);

  // API Key 编辑状态
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [apiUrlInput, setApiUrlInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);

  // 模型管理状态
  const [addModelModal, setAddModelModal] = useState<{ providerId: number } | null>(null);
  const [newModelForm, setNewModelForm] = useState({
    model_id: '',
    display_name: '',
    description: '',
    scenes: ['text', 'image', 'audio'] as string[],
  });
  const [togglingModel, setTogglingModel] = useState<string | null>(null);
  const [deletingModel, setDeletingModel] = useState<string | null>(null);

  // 加载数据
  const loadData = async () => {
    setLoading(true);
    try {
      const [providersRes, scenesRes, modelsRes, tunnelsRes] = await Promise.all([
        adminApi.get<{ providers: Provider[] }>('/api/admin/ai/providers'),
        adminApi.get<{ configs: SceneConfig[] }>('/api/admin/ai/scenes'),
        adminApi.get<{ models: ModelInfo[] }>('/api/admin/ai/models'),
        adminApi.get<{ endpoints: TunnelEndpoint[] }>('/api/admin/tunnel-endpoints'),
      ]);
      setProviders(providersRes.providers || []);
      setSceneConfigs(scenesRes.configs || []);
      setModels(modelsRes.models || []);
      setTunnelEndpoints(tunnelsRes.endpoints || []);
      
      // 默认选中第一个提供商
      if ((providersRes.providers || []).length > 0 && !selectedProviderId) {
        setSelectedProviderId(providersRes.providers[0].id);
      }
      
      // 加载每个提供商的模型列表
      const providerModelMap: Record<number, ProviderModel[]> = {};
      for (const provider of providersRes.providers || []) {
        try {
          const res = await adminApi.get<{ models: ProviderModel[] }>(`/api/admin/ai/providers/${provider.id}/models`);
          providerModelMap[provider.id] = res.models || [];
        } catch {
          providerModelMap[provider.id] = [];
        }
      }
      setProviderModels(providerModelMap);
    } catch (error: any) {
      console.error('加载 AI 配置失败:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // 当选中提供商变化时，初始化输入框
  useEffect(() => {
    if (selectedProviderId) {
      const provider = providers.find(p => p.id === selectedProviderId);
      if (provider) {
        setApiKeyInput('');
        setApiUrlInput(provider.api_base_url || '');
      }
    }
  }, [selectedProviderId, providers]);

  // 保存 API Key 和 API URL
  const handleSaveApiKey = async (providerId: number) => {
    const currentProvider = providers.find(p => p.id === providerId);
    const currentUrl = currentProvider?.api_base_url || '';
    const urlChanged = apiUrlInput !== currentUrl;

    if (!apiKeyInput.trim() && !urlChanged) {
      return;
    }

    setSaving(true);
    try {
      const updateData: Record<string, any> = {};
      if (apiKeyInput.trim()) {
        updateData.api_key = apiKeyInput;
        updateData.is_enabled = true;
      }
      if (urlChanged) {
        updateData.api_base_url = apiUrlInput;
      }

      await adminApi.put(`/api/admin/ai/providers/${providerId}`, updateData);
      await loadData();
      setApiKeyInput('');
    } catch (error) {
      console.error('保存失败:', error);
      toast.addToast('error', '保存失败');
    } finally {
      setSaving(false);
    }
  };

  // 测试 API Key
  const handleTestApiKey = async (providerId: number) => {
    setTestingApiKey(true);
    try {
      const provider = providers.find(p => p.id === providerId);
      if (!provider) return;
      
      // 使用场景测试来验证 API Key
      const result = await adminApi.post<{ success: boolean; error?: string }>('/api/admin/ai/test', { 
        scene: 'text',
        provider_id: providerId 
      });
      
      if (result.success) {
        setSceneTestResults(prev => ({
          ...prev,
          '_api_test': { success: true, message: 'API Key 验证成功' }
        }));
      } else {
        setSceneTestResults(prev => ({
          ...prev,
          '_api_test': { success: false, message: result.error || '验证失败' }
        }));
      }
      
      setTimeout(() => {
        setSceneTestResults(prev => {
          const updated = { ...prev };
          delete updated['_api_test'];
          return updated;
        });
      }, 3000);
    } catch (error: any) {
      setSceneTestResults(prev => ({
        ...prev,
        '_api_test': { success: false, message: error.message || '验证失败' }
      }));
    } finally {
      setTestingApiKey(false);
    }
  };

  // 切换提供商启用状态
  const handleToggleProvider = async (provider: Provider) => {
    try {
      await adminApi.put(`/api/admin/ai/providers/${provider.id}`, {
        is_enabled: !provider.is_enabled,
      });
      await loadData();
    } catch (error) {
      console.error('更新失败:', error);
    }
  };

  // 切换隧道启用状态
  const handleToggleTunnel = async (provider: Provider) => {
    try {
      await adminApi.put(`/api/admin/ai/providers/${provider.id}`, {
        use_tunnel: !provider.use_tunnel,
      });
      await loadData();
    } catch (error) {
      console.error('更新隧道配置失败:', error);
    }
  };

  // 更新隧道节点配置
  const handleUpdateTunnelEndpoints = async (providerId: number, endpointIds: string) => {
    setSaving(true);
    try {
      await adminApi.put(`/api/admin/ai/providers/${providerId}`, {
        tunnel_endpoint_ids: endpointIds,
      });
      await loadData();
    } catch (error) {
      console.error('更新隧道节点失败:', error);
      toast.addToast('error', '更新失败');
    } finally {
      setSaving(false);
    }
  };

  // 更新场景配置
  const handleUpdateScene = async (scene: string, providerId: number, model: string) => {
    try {
      await adminApi.put(`/api/admin/ai/scenes/${scene}`, {
        provider_id: providerId,
        model: model,
      });
      await loadData();
    } catch (error) {
      console.error('更新失败:', error);
    }
  };

  // 测试场景连接
  const handleTestScene = async (scene: string) => {
    setTestingScene(scene);
    setSceneTestResults(prev => {
      const updated = { ...prev };
      delete updated[scene];
      return updated;
    });
    
    try {
      const result = await adminApi.post<{ 
        success: boolean; 
        scene: string;
        response?: string;
        error?: string;
        image_base64?: string;
        image_mime_type?: string;
        audio_base64?: string;
        audio_mime_type?: string;
        duration?: number;
      }>(
        '/api/admin/ai/test',
        { scene }
      );
      
      let message = '';
      let imageDataUrl = '';
      let audioDataUrl = '';
      
      if (result.success) {
        switch (scene) {
          case 'text':
            message = result.response || '文本生成失败：无响应内容';
            break;
          case 'image':
            if (result.image_base64 && result.image_mime_type) {
              imageDataUrl = `data:${result.image_mime_type};base64,${result.image_base64}`;
              message = '';
            } else {
              message = '图像生成失败：未返回图像数据';
            }
            break;
          case 'audio':
            if (result.audio_base64 && result.audio_mime_type) {
              audioDataUrl = `data:${result.audio_mime_type};base64,${result.audio_base64}`;
              message = '';
            } else {
              message = '语音合成失败：未返回音频数据';
            }
            break;
        }
      } else {
        message = result.error || '测试失败：未知错误';
      }
      
      setSceneTestResults(prev => ({
        ...prev,
        [scene]: {
          success: result.success && (scene === 'text' ? !!result.response : 
                                       scene === 'image' ? !!result.image_base64 : 
                                       !!result.audio_base64),
          message,
          imageDataUrl,
          audioDataUrl,
        }
      }));
    } catch (error: any) {
      setSceneTestResults(prev => ({
        ...prev,
        [scene]: {
          success: false,
          message: error.message || '测试失败：网络错误',
        }
      }));
    } finally {
      setTestingScene(null);
    }
  };

  // 同步提供商模型
  const handleSyncModels = async (providerId: number) => {
    setSyncingProvider(providerId);
    try {
      const result = await adminApi.post<{ message: string; total_count: number; new_count: number }>(
        `/api/admin/ai/providers/${providerId}/sync-models`,
        {}
      );
      await loadData();
      setSceneTestResults(prev => ({
        ...prev,
        '_sync': {
          success: true,
          message: `同步成功，共 ${result.total_count} 个模型，新增 ${result.new_count} 个`,
        }
      }));
      setTimeout(() => {
        setSceneTestResults(prev => {
          const updated = { ...prev };
          delete updated['_sync'];
          return updated;
        });
      }, 3000);
    } catch (error: any) {
      setSceneTestResults(prev => ({
        ...prev,
        '_sync': {
          success: false,
          message: error.message || '同步失败',
        }
      }));
    } finally {
      setSyncingProvider(null);
    }
  };

  // 手动添加模型
  const handleAddModel = async (providerId: number) => {
    if (!newModelForm.model_id.trim()) {
      toast.addToast('warning', '请输入模型 ID');
      return;
    }

    setSaving(true);
    try {
      const requestData: any = {
        model_id: newModelForm.model_id.trim(),
        display_name: newModelForm.display_name.trim() || newModelForm.model_id.trim(),
        description: newModelForm.description.trim(),
      };

      if (newModelForm.scenes.length === 1) {
        requestData.scene = newModelForm.scenes[0];
      } else if (newModelForm.scenes.length < 3) {
        for (const scene of newModelForm.scenes) {
          await adminApi.post(`/api/admin/ai/providers/${providerId}/models`, {
            ...requestData,
            scene,
          });
        }
        await loadData();
        setAddModelModal(null);
        setNewModelForm({ model_id: '', display_name: '', description: '', scenes: ['text', 'image', 'audio'] });
        return;
      }

      await adminApi.post(`/api/admin/ai/providers/${providerId}/models`, requestData);
      await loadData();
      setAddModelModal(null);
      setNewModelForm({ model_id: '', display_name: '', description: '', scenes: ['text', 'image', 'audio'] });
    } catch (error: any) {
      toast.addToast('error', error.message || '添加失败');
    } finally {
      setSaving(false);
    }
  };

  // 切换模型激活状态
  const handleToggleModel = async (providerId: number, modelId: string, currentStatus: boolean) => {
    setTogglingModel(modelId);
    try {
      await adminApi.put(`/api/admin/ai/providers/${providerId}/models/${encodeURIComponent(modelId)}/toggle`, {
        is_available: !currentStatus,
      });
      await loadData();
    } catch (error: any) {
      toast.addToast('error', error.message || '更新失败');
    } finally {
      setTogglingModel(null);
    }
  };

  // 删除模型
  const handleDeleteModel = async (providerId: number, modelId: string) => {
    const confirmed = await confirm({ message: `确定删除模型 "${modelId}" 吗？此操作将删除该模型在所有场景的记录。`, confirmType: 'danger' });
    if (!confirmed) return;

    setDeletingModel(modelId);
    try {
      await adminApi.delete(`/api/admin/ai/providers/${providerId}/models/${encodeURIComponent(modelId)}`);
      await loadData();
    } catch (error: any) {
      toast.addToast('error', error.message || '删除失败');
    } finally {
      setDeletingModel(null);
    }
  };

  // 获取去重后的模型列表
  const getUniqueModels = (models: ProviderModel[]) => {
    const modelMap = new Map<string, { model: ProviderModel; scenes: string[] }>();
    for (const m of models) {
      const existing = modelMap.get(m.model_id);
      if (existing) {
        existing.scenes.push(m.scene);
      } else {
        modelMap.set(m.model_id, { model: m, scenes: [m.scene] });
      }
    }
    return Array.from(modelMap.values());
  };

  // 格式化 token 数量
  const formatTokens = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${Math.round(num / 1000)}K`;
    return num.toString();
  };

  // 获取当前选中的提供商
  const selectedProvider = providers.find(p => p.id === selectedProviderId);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-120px)]">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-120px)] flex bg-white rounded-xl border border-slate-200 overflow-hidden">
      {/* 左侧导航栏 */}
      <div className="w-48 border-r border-slate-100 bg-slate-50/50 flex flex-col">
        <div className="p-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-primary" />
            <span className="font-bold text-slate-900">AI 设置</span>
          </div>
        </div>
        
        <nav className="flex-1 p-2 space-y-1">
          <button
            onClick={() => setActiveCategory('providers')}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors ${
              activeCategory === 'providers' 
                ? 'bg-primary/10 text-primary' 
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Key className="w-4 h-4" />
            <span className="text-sm font-medium">模型提供方</span>
          </button>
          
          <button
            onClick={() => setActiveCategory('scenes')}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors ${
              activeCategory === 'scenes' 
                ? 'bg-primary/10 text-primary' 
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span className="text-sm font-medium">场景配置</span>
          </button>
          
          <button
            onClick={() => setActiveCategory('tunnels')}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors ${
              activeCategory === 'tunnels' 
                ? 'bg-primary/10 text-primary' 
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Network className="w-4 h-4" />
            <span className="text-sm font-medium">隧道设置</span>
          </button>
        </nav>
      </div>

      {/* 中间提供商列表 (仅在 providers 分类时显示) */}
      {activeCategory === 'providers' && (
        <div className="w-64 border-r border-slate-100 flex flex-col">
          <div className="p-3 border-b border-slate-100 bg-slate-50/30">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wide">提供商列表</h3>
          </div>
          
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {providers.map((provider) => {
              const meta = providerMeta[provider.name] || { icon: '🤖', color: 'from-slate-500 to-slate-600' };
              const isSelected = selectedProviderId === provider.id;
              const isConfigured = provider.has_api_key && provider.is_enabled;
              
              return (
                <button
                  key={provider.id}
                  onClick={() => setSelectedProviderId(provider.id)}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl text-left transition-all ${
                    isSelected 
                      ? 'bg-primary/10 border border-primary/20' 
                      : 'hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg bg-white border border-slate-100 flex items-center justify-center text-lg shadow-sm">
                    {meta.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-bold truncate ${isSelected ? 'text-primary' : 'text-slate-700'}`}>
                        {provider.display_name}
                      </span>
                      {isConfigured && (
                        <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      )}
                    </div>
                    {provider.api_base_url && (
                      <span className="text-[10px] text-orange-500 font-medium">自定义地址</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          
          <div className="p-3 border-t border-slate-100">
            <button 
              disabled
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-slate-400 bg-slate-50 cursor-not-allowed"
            >
              <Plus className="w-4 h-4" />
              <span className="text-sm">添加</span>
            </button>
          </div>
        </div>
      )}

      {/* 右侧详情面板 */}
      <div className="flex-1 overflow-y-auto">
        {/* 提供商配置面板 */}
        {activeCategory === 'providers' && selectedProvider && (
          <div className="p-6 space-y-6">
            {/* 提供商标题 */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-bold text-slate-900">{selectedProvider.display_name}</h2>
                <a 
                  href="#" 
                  className="text-slate-400 hover:text-primary transition-colors"
                  title="访问官方文档"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
              
              <div className="flex items-center gap-3">
                {/* 启用开关 */}
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">启用</span>
                  <button
                    onClick={() => handleToggleProvider(selectedProvider)}
                    className={`relative w-10 h-5 rounded-full transition-colors ${
                      selectedProvider.is_enabled ? 'bg-emerald-500' : 'bg-slate-200'
                    }`}
                  >
                    <div
                      className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${
                        selectedProvider.is_enabled ? 'translate-x-[22px]' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* API 测试结果提示 */}
            <AnimatePresence>
              {sceneTestResults['_api_test'] && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className={`p-3 rounded-lg flex items-center gap-2 ${
                    sceneTestResults['_api_test'].success 
                      ? 'bg-emerald-50 text-emerald-700' 
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {sceneTestResults['_api_test'].success 
                    ? <CheckCircle2 className="w-4 h-4" /> 
                    : <AlertCircle className="w-4 h-4" />
                  }
                  <span className="text-sm font-medium">{sceneTestResults['_api_test'].message}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* API 密钥 */}
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-700">API 密钥</label>
              {/* 已配置的 API Key 显示 */}
              {selectedProvider.has_api_key && selectedProvider.api_key && (
                <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-100 rounded-lg">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <code className="flex-1 font-mono text-sm text-slate-700 truncate">
                    {showApiKey ? selectedProvider.api_key : '••••••••••••••••'}
                  </code>
                  <button
                    onClick={() => setShowApiKey(!showApiKey)}
                    className="p-1.5 rounded hover:bg-emerald-100 text-slate-500 hover:text-slate-700 transition-colors"
                    title={showApiKey ? '隐藏' : '显示'}
                  >
                    {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(selectedProvider.api_key!);
                        toast.addToast('success', 'API Key 已复制');
                      } catch {
                        toast.addToast('error', '复制失败');
                      }
                    }}
                    className="p-1.5 rounded hover:bg-emerald-100 text-slate-500 hover:text-slate-700 transition-colors"
                    title="复制"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              )}
              {/* 输入新 API Key */}
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder={selectedProvider.has_api_key ? '输入新值覆盖' : '输入 API Key'}
                    className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none font-mono text-sm"
                  />
                </div>
                <button
                  onClick={() => handleTestApiKey(selectedProvider.id)}
                  disabled={testingApiKey || !selectedProvider.has_api_key}
                  className="btn-primary px-4 py-2.5 text-sm flex items-center gap-2 disabled:opacity-50"
                >
                  {testingApiKey ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                  检查
                </button>
              </div>
            </div>

            {/* API 主机 */}
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-700">API 主机</label>
              <input
                type="text"
                value={apiUrlInput}
                onChange={(e) => setApiUrlInput(e.target.value)}
                placeholder="留空使用默认地址"
                className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none font-mono text-sm"
              />
              <p className="text-xs text-slate-400">
                https://generativelanguage.googleapis.com/v1beta/models/[model]
              </p>
            </div>

            {/* 保存按钮 */}
            {(apiKeyInput.trim() || apiUrlInput !== (selectedProvider.api_base_url || '')) && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <button
                  onClick={() => handleSaveApiKey(selectedProvider.id)}
                  disabled={saving}
                  className="btn-primary px-6 py-2.5 text-sm"
                >
                  {saving ? '保存中...' : '保存配置'}
                </button>
              </motion.div>
            )}

            {/* 隧道配置 */}
            {selectedProvider.has_api_key && (
              <div className="pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Network className="w-4 h-4 text-slate-400" />
                    <span className="text-sm font-bold text-slate-700">隧道转发</span>
                    {selectedProvider.use_tunnel && (
                      <span className="text-[10px] px-2 py-0.5 bg-blue-50 text-blue-600 rounded-full font-bold">
                        已启用
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => handleToggleTunnel(selectedProvider)}
                    className={`relative w-10 h-5 rounded-full transition-colors ${
                      selectedProvider.use_tunnel ? 'bg-blue-500' : 'bg-slate-200'
                    }`}
                  >
                    <div
                      className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${
                        selectedProvider.use_tunnel ? 'translate-x-[22px]' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
                
                {selectedProvider.use_tunnel && tunnelEndpoints.filter(e => e.is_enabled).length > 0 && (
                  <div className="space-y-2">
                    {tunnelEndpoints.filter(e => e.is_enabled).map((endpoint) => {
                      const selectedIds = selectedProvider.tunnel_endpoint_ids
                        ? selectedProvider.tunnel_endpoint_ids.split(',').map(Number)
                        : [];
                      const isSelected = selectedIds.includes(endpoint.id);

                      return (
                        <label
                          key={endpoint.id}
                          className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-colors ${
                            isSelected ? 'bg-blue-50 border border-blue-200' : 'bg-slate-50 border border-transparent hover:border-slate-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {
                              const newIds = isSelected
                                ? selectedIds.filter(id => id !== endpoint.id)
                                : [...selectedIds, endpoint.id];
                              handleUpdateTunnelEndpoints(selectedProvider.id, newIds.join(','));
                            }}
                            className="w-4 h-4 rounded border-slate-300 text-blue-500 focus:ring-blue-500/20"
                          />
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-slate-700">{endpoint.name}</span>
                              <span className="text-xs text-slate-400">{endpoint.region}</span>
                              <div className={`w-2 h-2 rounded-full ${endpoint.is_healthy ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 模型列表 */}
            {selectedProvider.has_api_key && (
              <div className="pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm font-bold text-slate-700">模型</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setAddModelModal({ providerId: selectedProvider.id });
                        setNewModelForm({ model_id: '', display_name: '', description: '', scenes: ['text', 'image', 'audio'] });
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      新建
                    </button>
                    <button
                      onClick={() => handleSyncModels(selectedProvider.id)}
                      disabled={syncingProvider === selectedProvider.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors disabled:opacity-50"
                    >
                      {syncingProvider === selectedProvider.id ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      获取
                    </button>
                  </div>
                </div>

                {/* 同步消息 */}
                <AnimatePresence>
                  {sceneTestResults['_sync'] && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className={`mb-4 p-3 rounded-lg flex items-center gap-2 ${
                        sceneTestResults['_sync'].success ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {sceneTestResults['_sync'].success ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                      <span className="text-sm font-medium">{sceneTestResults['_sync'].message}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* 模型列表 */}
                <div className="space-y-2">
                  {getUniqueModels(providerModels[selectedProvider.id] || []).map(({ model, scenes }) => (
                    <div
                      key={model.model_id}
                      className={`flex items-center gap-3 p-3 rounded-xl transition-colors ${
                        model.is_available
                          ? 'bg-slate-50 hover:bg-slate-100'
                          : 'bg-slate-50/50 opacity-50'
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-700 truncate">
                            {model.display_name || model.model_id}
                          </span>
                          {!model.is_synced && (
                            <span className="text-[9px] px-1.5 py-0.5 bg-orange-100 text-orange-600 rounded font-bold shrink-0">
                              手动
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          {scenes.includes('text') && <span title="文本"><MessageSquare className="w-3 h-3 text-slate-400" /></span>}
                          {scenes.includes('image') && <span title="图像"><Image className="w-3 h-3 text-slate-400" /></span>}
                          {scenes.includes('audio') && <span title="音频"><Volume2 className="w-3 h-3 text-slate-400" /></span>}
                          <span className="text-[10px] text-slate-400">
                            {model.input_limit > 0 && `入 ${formatTokens(model.input_limit)}`}
                            {model.input_limit > 0 && model.output_limit > 0 && ' · '}
                            {model.output_limit > 0 && `出 ${formatTokens(model.output_limit)}`}
                          </span>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleToggleModel(selectedProvider.id, model.model_id, model.is_available)}
                          disabled={togglingModel === model.model_id}
                          className={`p-2 rounded-lg transition-colors ${
                            model.is_available
                              ? 'text-emerald-500 hover:bg-emerald-50'
                              : 'text-slate-400 hover:bg-slate-100'
                          } disabled:opacity-50`}
                          title={model.is_available ? '停用' : '激活'}
                        >
                          {togglingModel === model.model_id ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : (
                            <Power className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          onClick={() => handleDeleteModel(selectedProvider.id, model.model_id)}
                          disabled={deletingModel === model.model_id}
                          className="p-2 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-500 transition-colors disabled:opacity-50"
                          title="删除"
                        >
                          {deletingModel === model.model_id ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                  
                  {(providerModels[selectedProvider.id] || []).length === 0 && (
                    <div className="text-center py-8 text-slate-400">
                      <Package className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      <p className="text-sm">暂无模型，点击"获取"同步</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 场景配置面板 */}
        {activeCategory === 'scenes' && (
          <div className="p-6 space-y-4">
            <h2 className="text-xl font-bold text-slate-900 mb-6">场景配置</h2>
            
            {['text', 'image', 'audio'].map((scene) => {
              const config = sceneConfigs.find(c => c.scene === scene && c.is_default);
              const enabledProviders = providers.filter(p => p.is_enabled && p.has_api_key);
              const selectedProviderId = config?.provider_id || enabledProviders[0]?.id;
              const dbModels = selectedProviderId ? providerModels[selectedProviderId] || [] : [];
              const sceneModelsFromDb = dbModels.filter(m => m.scene === scene && m.is_available);
              const sceneModels = sceneModelsFromDb.length > 0
                ? sceneModelsFromDb.map(m => ({ id: m.model_id, name: m.display_name, description: m.description, scene: m.scene }))
                : models.filter(m => m.scene === scene);
              const sceneTestResult = sceneTestResults[scene];

              return (
                <div key={scene} className="p-4 rounded-xl border border-slate-200 bg-white">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-10 h-10 rounded-lg bg-primary/5 border border-primary/10 flex items-center justify-center text-primary">
                      {sceneIcons[scene]}
                    </div>
                    <div className="flex-1">
                      <h4 className="text-sm font-bold text-slate-900">
                        {scene === 'text' && '文本生成'}
                        {scene === 'image' && '图像生成'}
                        {scene === 'audio' && '语音生成'}
                      </h4>
                    </div>
                    <button
                      onClick={() => handleTestScene(scene)}
                      disabled={testingScene === scene || !config}
                      className="btn-primary flex items-center gap-2 px-4 py-2 text-sm disabled:opacity-50"
                    >
                      {testingScene === scene ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                      测试
                    </button>
                  </div>
                  
                  <div className="flex items-center gap-3">
                    <div className="relative flex-1">
                      <select
                        value={config?.provider_id || ''}
                        onChange={(e) => {
                          const providerId = parseInt(e.target.value);
                          const newProviderDbModels = providerModels[providerId] || [];
                          const newSceneModels = newProviderDbModels.filter(m => m.scene === scene);
                          const defaultModel = newSceneModels.length > 0 
                            ? newSceneModels[0].model_id 
                            : models.find(m => m.scene === scene)?.id || '';
                          handleUpdateScene(scene, providerId, defaultModel);
                        }}
                        className="w-full appearance-none bg-slate-50 border border-slate-200 px-4 py-2.5 pr-10 rounded-lg text-sm font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                      >
                        {enabledProviders.map((p) => (
                          <option key={p.id} value={p.id}>{p.display_name}</option>
                        ))}
                        {enabledProviders.length === 0 && (
                          <option value="">未启用任何提供商</option>
                        )}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    </div>
                    
                    <div className="relative flex-1">
                      <select
                        value={config?.model || ''}
                        onChange={(e) => {
                          if (config) {
                            handleUpdateScene(scene, config.provider_id, e.target.value);
                          }
                        }}
                        className="w-full appearance-none bg-slate-50 border border-slate-200 px-4 py-2.5 pr-10 rounded-lg text-sm font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none truncate"
                      >
                        {sceneModels.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                        {sceneModels.length === 0 && (
                          <option value="">请先同步模型</option>
                        )}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    </div>
                  </div>
                  
                  {/* 测试结果 */}
                  <AnimatePresence>
                    {sceneTestResult && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-4"
                      >
                        <div className={`p-3 rounded-lg ${
                          sceneTestResult.success 
                            ? 'bg-emerald-50 border border-emerald-100' 
                            : 'bg-rose-50 border border-rose-100'
                        }`}>
                          <div className="flex items-start gap-2">
                            {sceneTestResult.success 
                              ? <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5" /> 
                              : <AlertCircle className="w-4 h-4 text-rose-500 mt-0.5" />
                            }
                            <div className="flex-1">
                              <span className={`text-sm font-bold ${sceneTestResult.success ? 'text-emerald-700' : 'text-rose-700'}`}>
                                {sceneTestResult.success ? '测试成功' : '测试失败'}
                              </span>
                              {sceneTestResult.message && (
                                <p className={`mt-1 text-xs ${sceneTestResult.success ? 'text-emerald-600' : 'text-rose-600'}`}>
                                  {sceneTestResult.message}
                                </p>
                              )}
                              {sceneTestResult.imageDataUrl && (
                                <img 
                                  src={sceneTestResult.imageDataUrl} 
                                  alt="生成的测试图像"
                                  className="mt-2 max-w-full max-h-40 rounded border border-emerald-200"
                                />
                              )}
                              {sceneTestResult.audioDataUrl && (
                                <audio 
                                  controls 
                                  className="mt-2 w-full h-10"
                                  src={sceneTestResult.audioDataUrl}
                                />
                              )}
                            </div>
                            <button 
                              onClick={() => setSceneTestResults(prev => {
                                const updated = { ...prev };
                                delete updated[scene];
                                return updated;
                              })}
                              className="text-slate-400 hover:text-slate-600"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}

        {/* 隧道设置面板 */}
        {activeCategory === 'tunnels' && (
          <div className="p-6 space-y-4">
            <h2 className="text-xl font-bold text-slate-900 mb-6">隧道设置</h2>
            
            {tunnelEndpoints.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <Network className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p className="text-sm">暂无隧道节点</p>
              </div>
            ) : (
              <div className="space-y-3">
                {tunnelEndpoints.map((endpoint) => (
                  <div
                    key={endpoint.id}
                    className={`p-4 rounded-xl border ${
                      endpoint.is_enabled ? 'border-slate-200 bg-white' : 'border-slate-100 bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-3 h-3 rounded-full ${
                        endpoint.is_healthy ? 'bg-emerald-500' : 'bg-rose-500'
                      }`} />
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-700">{endpoint.name}</span>
                          <span className="text-xs text-slate-400">{endpoint.region}</span>
                          {!endpoint.is_enabled && (
                            <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded">已禁用</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 font-mono mt-0.5">{endpoint.endpoint}</p>
                      </div>
                      <div className="text-xs text-slate-400">
                        优先级: {endpoint.priority}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 添加模型弹窗 */}
      <AnimatePresence>
        {addModelModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4"
            onClick={() => setAddModelModal(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-xl shadow-xl w-full max-w-md"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900">添加模型</h3>
                <button
                  onClick={() => setAddModelModal(null)}
                  className="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-600 mb-1.5 block">
                    模型 ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newModelForm.model_id}
                    onChange={(e) => setNewModelForm(prev => ({ ...prev, model_id: e.target.value }))}
                    placeholder="例如：gemini-2.0-flash"
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none font-mono text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-600 mb-1.5 block">显示名称</label>
                  <input
                    type="text"
                    value={newModelForm.display_name}
                    onChange={(e) => setNewModelForm(prev => ({ ...prev, display_name: e.target.value }))}
                    placeholder="留空则使用模型 ID"
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-600 mb-1.5 block">描述</label>
                  <input
                    type="text"
                    value={newModelForm.description}
                    onChange={(e) => setNewModelForm(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="可选"
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-600 mb-2 block">适用场景</label>
                  <div className="flex items-center gap-3">
                    {[
                      { id: 'text', label: '文本', icon: <Sparkles className="w-4 h-4" /> },
                      { id: 'image', label: '图像', icon: <Image className="w-4 h-4" /> },
                      { id: 'audio', label: '音频', icon: <Volume2 className="w-4 h-4" /> },
                    ].map((scene) => (
                      <label
                        key={scene.id}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg cursor-pointer transition-colors ${
                          newModelForm.scenes.includes(scene.id)
                            ? 'bg-primary/10 text-primary border border-primary/20'
                            : 'bg-slate-50 text-slate-500 border border-slate-100 hover:border-slate-200'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={newModelForm.scenes.includes(scene.id)}
                          onChange={() => {
                            setNewModelForm(prev => ({
                              ...prev,
                              scenes: prev.scenes.includes(scene.id)
                                ? prev.scenes.filter(s => s !== scene.id)
                                : [...prev.scenes, scene.id]
                            }));
                          }}
                          className="hidden"
                        />
                        {scene.icon}
                        <span className="text-sm font-bold">{scene.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  onClick={() => setAddModelModal(null)}
                  className="px-4 py-2 rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={() => handleAddModel(addModelModal.providerId)}
                  disabled={saving || !newModelForm.model_id.trim() || newModelForm.scenes.length === 0}
                  className="btn-primary px-4 py-2 text-sm disabled:opacity-50"
                >
                  {saving ? '添加中...' : '添加并激活'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
