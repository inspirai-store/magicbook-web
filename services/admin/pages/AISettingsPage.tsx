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
    <div className="flex flex-col h-[calc(100vh-100px)] -m-4 md:-m-6 lg:-m-8">
      {/* 顶部标题栏 (仅移动端显示，或作为全局标题) */}
      <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">AI 服务配置</h2>
        <div className="text-xs text-slate-500 font-medium">
          管理模型接入、场景路由及网络隧道
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden bg-white">
        {/* 左侧一级导航 */}
        <div className="w-48 border-r border-slate-200 bg-slate-50 flex flex-col pt-4">
          <nav className="flex-1 px-3 space-y-1">
            <button
              onClick={() => setActiveCategory('providers')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-all ${
                activeCategory === 'providers' 
                  ? 'bg-white text-primary shadow-sm ring-1 ring-slate-200' 
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Key className="w-4 h-4" />
              模型接入
            </button>
            
            <button
              onClick={() => setActiveCategory('scenes')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-all ${
                activeCategory === 'scenes' 
                  ? 'bg-white text-primary shadow-sm ring-1 ring-slate-200' 
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Layers className="w-4 h-4" />
              场景路由
            </button>
            
            <button
              onClick={() => setActiveCategory('tunnels')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-all ${
                activeCategory === 'tunnels' 
                  ? 'bg-white text-primary shadow-sm ring-1 ring-slate-200' 
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Network className="w-4 h-4" />
              网络隧道
            </button>
          </nav>
        </div>

        {/* 中间二级导航 (仅 Providers 模式显示) */}
        {activeCategory === 'providers' && (
          <div className="w-64 border-r border-slate-200 bg-white flex flex-col">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/30">
              <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">服务提供商</h3>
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
                    className={`w-full flex items-center gap-3 p-2.5 rounded-md text-left transition-all ${
                      isSelected 
                        ? 'bg-slate-100 text-slate-900' 
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 text-lg shadow-sm border transition-colors ${
                      isSelected ? 'bg-white border-slate-200' : 'bg-slate-50 border-transparent'
                    }`}>
                      {meta.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold truncate">{provider.display_name}</span>
                        {isConfigured && <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                      </div>
                      {provider.api_base_url && (
                        <p className="text-[10px] text-slate-400 font-mono truncate mt-0.5">Custom URL</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 右侧详情内容区 */}
        <div className="flex-1 bg-white overflow-y-auto">
          {/* PROVIDER DETAIL PANEL */}
          {activeCategory === 'providers' && selectedProvider && (
            <div className="max-w-3xl mx-auto p-8 space-y-8">
              {/* Header */}
              <div className="flex items-center justify-between pb-6 border-b border-slate-100">
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${providerMeta[selectedProvider.name]?.color || 'from-slate-500 to-slate-600'} flex items-center justify-center text-white shadow-md`}>
                    {providerMeta[selectedProvider.name]?.icon}
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-slate-900">{selectedProvider.display_name}</h2>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                        selectedProvider.is_enabled 
                          ? 'bg-emerald-50 text-emerald-600 border-emerald-100' 
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}>
                        {selectedProvider.is_enabled ? 'Active' : 'Disabled'}
                      </span>
                      {selectedProvider.use_tunnel && (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-blue-600 border border-blue-100">
                          Tunnel
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-600 cursor-pointer">
                    <span>启用服务</span>
                    <button
                      onClick={() => handleToggleProvider(selectedProvider)}
                      className={`relative w-9 h-5 rounded-full transition-colors ${
                        selectedProvider.is_enabled ? 'bg-primary' : 'bg-slate-200'
                      }`}
                    >
                      <div className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${
                        selectedProvider.is_enabled ? 'translate-x-4' : 'translate-x-0'
                      }`} />
                    </button>
                  </label>
                </div>
              </div>

              {/* API Configuration */}
              <div className="space-y-5">
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Key className="w-4 h-4" /> 认证配置
                </h3>
                
                <div className="grid gap-5 bg-slate-50/50 p-5 rounded-md border border-slate-100">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500">API Key</label>
                    <div className="flex gap-2">
                      <div className="flex-1 relative">
                        <input
                          type={showApiKey ? "text" : "password"}
                          value={apiKeyInput}
                          onChange={(e) => setApiKeyInput(e.target.value)}
                          placeholder={selectedProvider.has_api_key ? '•••••••••••••••• (已配置)' : '输入 API Key'}
                          className="w-full h-9 px-3 bg-white border border-slate-200 rounded-md text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                        />
                        {selectedProvider.has_api_key && (
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                            <button onClick={() => setShowApiKey(!showApiKey)} className="p-1 text-slate-400 hover:text-slate-600">
                              {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        )}
                      </div>
                      <button
                        onClick={() => handleTestApiKey(selectedProvider.id)}
                        disabled={testingApiKey || !selectedProvider.has_api_key}
                        className="px-3 h-9 bg-white border border-slate-200 text-slate-600 rounded-md text-xs font-bold hover:bg-slate-50 hover:text-slate-900 transition-colors disabled:opacity-50"
                      >
                        {testingApiKey ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : '验证'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500">API Endpoint (Optional)</label>
                    <input
                      type="text"
                      value={apiUrlInput}
                      onChange={(e) => setApiUrlInput(e.target.value)}
                      placeholder={selectedProvider.api_base_url || "https://api.example.com/v1"}
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-md text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    />
                  </div>

                  {(apiKeyInput.trim() || apiUrlInput !== (selectedProvider.api_base_url || '')) && (
                    <div className="flex justify-end pt-2">
                      <button
                        onClick={() => handleSaveApiKey(selectedProvider.id)}
                        disabled={saving}
                        className="btn-primary px-4 py-2 text-xs h-8"
                      >
                        {saving ? '保存中...' : '保存更改'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Models Configuration */}
              {selectedProvider.has_api_key && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <Package className="w-4 h-4" /> 模型列表
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleSyncModels(selectedProvider.id)}
                        disabled={syncingProvider === selectedProvider.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                      >
                        {syncingProvider === selectedProvider.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                        同步
                      </button>
                      <button
                        onClick={() => {
                          setAddModelModal({ providerId: selectedProvider.id });
                          setNewModelForm({ model_id: '', display_name: '', description: '', scenes: ['text', 'image', 'audio'] });
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-primary bg-primary/5 hover:bg-primary/10 rounded-md transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        添加
                      </button>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-md divide-y divide-slate-100 overflow-hidden">
                    {getUniqueModels(providerModels[selectedProvider.id] || []).map(({ model, scenes }) => (
                      <div
                        key={model.model_id}
                        className="flex items-center gap-4 p-3 hover:bg-slate-50 transition-colors bg-white"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-sm font-bold text-slate-900">{model.display_name || model.model_id}</span>
                            {!model.is_synced && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-600 border border-amber-100">
                                Manual
                              </span>
                            )}
                            <span className="text-xs font-mono text-slate-400">{model.model_id}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1 text-slate-400">
                              {scenes.includes('text') && <MessageSquare className="w-3 h-3" />}
                              {scenes.includes('image') && <Image className="w-3 h-3" />}
                              {scenes.includes('audio') && <Volume2 className="w-3 h-3" />}
                            </div>
                            {(model.input_limit > 0 || model.output_limit > 0) && (
                              <span className="text-[10px] text-slate-400 font-mono">
                                {formatTokens(model.input_limit)} / {formatTokens(model.output_limit)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleToggleModel(selectedProvider.id, model.model_id, model.is_available)}
                            className={`p-1.5 rounded-md transition-colors ${
                              model.is_available 
                                ? 'text-emerald-500 hover:bg-emerald-50' 
                                : 'text-slate-300 hover:text-slate-500 hover:bg-slate-100'
                            }`}
                            title={model.is_available ? "Disable Model" : "Enable Model"}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteModel(selectedProvider.id, model.model_id)}
                            className="p-1.5 rounded-md text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {(providerModels[selectedProvider.id] || []).length === 0 && (
                      <div className="p-8 text-center text-slate-400 text-sm">
                        暂无模型配置
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SCENES CONFIG PANEL */}
          {activeCategory === 'scenes' && (
            <div className="max-w-4xl mx-auto p-8 space-y-8">
              <div className="pb-6 border-b border-slate-100">
                <h2 className="text-xl font-black text-slate-900">场景路由</h2>
                <p className="text-sm text-slate-500 mt-1">配置不同业务场景使用的默认 AI 模型</p>
              </div>

              <div className="grid gap-4">
                {['text', 'image', 'audio'].map((scene) => {
                  const config = sceneConfigs.find(c => c.scene === scene && c.is_default);
                  const enabledProviders = providers.filter(p => p.is_enabled && p.has_api_key);
                  const currentProviderId = config?.provider_id || enabledProviders[0]?.id;
                  const dbModels = currentProviderId ? providerModels[currentProviderId] || [] : [];
                  const sceneModels = dbModels.filter(m => m.scene === scene && m.is_available);
                  const sceneTestResult = sceneTestResults[scene];

                  return (
                    <div key={scene} className="bg-white border border-slate-200 rounded-md p-5 shadow-sm">
                      <div className="flex items-start gap-5">
                        <div className="w-10 h-10 rounded-md bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-600 shrink-0">
                          {sceneIcons[scene]}
                        </div>
                        
                        <div className="flex-1 space-y-4">
                          <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-slate-900">
                              {scene === 'text' && '文本生成 (Story)'}
                              {scene === 'image' && '图像生成 (Illustration)'}
                              {scene === 'audio' && '语音合成 (TTS)'}
                            </h3>
                            <button
                              onClick={() => handleTestScene(scene)}
                              disabled={testingScene === scene}
                              className="text-xs font-bold text-primary hover:text-primary-dark flex items-center gap-1"
                            >
                              {testingScene === scene ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                              测试连接
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">提供商</label>
                              <div className="relative">
                                <select
                                  value={currentProviderId || ''}
                                  onChange={(e) => {
                                    const providerId = parseInt(e.target.value);
                                    const newModels = providerModels[providerId]?.filter(m => m.scene === scene && m.is_available) || [];
                                    handleUpdateScene(scene, providerId, newModels[0]?.model_id || '');
                                  }}
                                  className="w-full h-9 pl-3 pr-8 bg-slate-50 border border-slate-200 rounded-md text-sm font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary appearance-none outline-none"
                                >
                                  {enabledProviders.map(p => (
                                    <option key={p.id} value={p.id}>{p.display_name}</option>
                                  ))}
                                  {enabledProviders.length === 0 && <option value="">无可用服务</option>}
                                </select>
                                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">模型</label>
                              <div className="relative">
                                <select
                                  value={config?.model || ''}
                                  onChange={(e) => config && handleUpdateScene(scene, config.provider_id, e.target.value)}
                                  className="w-full h-9 pl-3 pr-8 bg-slate-50 border border-slate-200 rounded-md text-sm font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary appearance-none outline-none truncate"
                                >
                                  {sceneModels.map(m => (
                                    <option key={m.model_id} value={m.model_id}>{m.display_name || m.model_id}</option>
                                  ))}
                                  {sceneModels.length === 0 && <option value="">无可用模型</option>}
                                </select>
                                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                              </div>
                            </div>
                          </div>

                          {/* Test Result Display */}
                          <AnimatePresence>
                            {sceneTestResult && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                className={`rounded-md p-3 text-xs ${
                                  sceneTestResult.success ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                                }`}
                              >
                                <div className="flex items-start gap-2">
                                  {sceneTestResult.success ? <CheckCircle2 className="w-4 h-4 mt-0.5" /> : <AlertCircle className="w-4 h-4 mt-0.5" />}
                                  <div className="flex-1">
                                    <p className="font-bold">{sceneTestResult.success ? '测试成功' : '测试失败'}</p>
                                    {sceneTestResult.message && <p className="mt-1 opacity-90">{sceneTestResult.message}</p>}
                                    {sceneTestResult.imageDataUrl && (
                                      <img src={sceneTestResult.imageDataUrl} className="mt-2 h-20 rounded border border-black/10" alt="Test" />
                                    )}
                                    {sceneTestResult.audioDataUrl && (
                                      <audio controls src={sceneTestResult.audioDataUrl} className="mt-2 w-full h-8" />
                                    )}
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TUNNELS PANEL */}
          {activeCategory === 'tunnels' && (
            <div className="max-w-3xl mx-auto p-8 space-y-8">
              <div className="pb-6 border-b border-slate-100">
                <h2 className="text-xl font-black text-slate-900">网络隧道</h2>
                <p className="text-sm text-slate-500 mt-1">配置 API 请求的转发规则</p>
              </div>

              <div className="border border-slate-200 rounded-md overflow-hidden bg-white shadow-sm">
                <div className="grid grid-cols-12 bg-slate-50 px-4 py-3 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  <div className="col-span-4">节点名称</div>
                  <div className="col-span-5">Endpoint</div>
                  <div className="col-span-2">区域</div>
                  <div className="col-span-1 text-right">状态</div>
                </div>
                <div className="divide-y divide-slate-100">
                  {tunnelEndpoints.map((endpoint) => (
                    <div key={endpoint.id} className="grid grid-cols-12 px-4 py-3 items-center text-sm hover:bg-slate-50 transition-colors">
                      <div className="col-span-4 font-bold text-slate-900">{endpoint.name}</div>
                      <div className="col-span-5 font-mono text-xs text-slate-500 truncate pr-4" title={endpoint.endpoint}>
                        {endpoint.endpoint}
                      </div>
                      <div className="col-span-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                          {endpoint.region}
                        </span>
                      </div>
                      <div className="col-span-1 text-right flex justify-end">
                        <div className={`w-2.5 h-2.5 rounded-full ${endpoint.is_healthy ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                      </div>
                    </div>
                  ))}
                  {tunnelEndpoints.length === 0 && (
                    <div className="p-8 text-center text-slate-400">暂无配置</div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 添加模型弹窗 (保持原样，仅微调样式) */}
      <AnimatePresence>
        {addModelModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setAddModelModal(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-lg shadow-2xl w-full max-w-md border border-slate-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">添加模型</h3>
                <button
                  onClick={() => setAddModelModal(null)}
                  className="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-600 mb-1.5 block">模型 ID *</label>
                  <input
                    type="text"
                    value={newModelForm.model_id}
                    onChange={(e) => setNewModelForm(prev => ({ ...prev, model_id: e.target.value }))}
                    className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 mb-1.5 block">显示名称</label>
                  <input
                    type="text"
                    value={newModelForm.display_name}
                    onChange={(e) => setNewModelForm(prev => ({ ...prev, display_name: e.target.value }))}
                    className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 mb-2 block">适用场景</label>
                  <div className="flex gap-2">
                    {[
                      { id: 'text', label: '文本' },
                      { id: 'image', label: '图像' },
                      { id: 'audio', label: '音频' },
                    ].map((scene) => (
                      <label
                        key={scene.id}
                        className={`flex-1 flex items-center justify-center gap-2 px-2 py-2 rounded-md cursor-pointer transition-all border text-xs font-bold ${
                          newModelForm.scenes.includes(scene.id)
                            ? 'bg-primary text-white border-primary'
                            : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'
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
                        {scene.label}
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/50 rounded-b-lg">
                <button
                  onClick={() => setAddModelModal(null)}
                  className="px-4 h-8 rounded-md text-xs font-bold text-slate-600 hover:bg-white hover:shadow-sm border border-transparent hover:border-slate-200 transition-all"
                >
                  取消
                </button>
                <button
                  onClick={() => handleAddModel(addModelModal.providerId)}
                  disabled={saving || !newModelForm.model_id.trim()}
                  className="btn-primary px-4 h-8 text-xs disabled:opacity-50"
                >
                  {saving ? '添加中...' : '确认添加'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
