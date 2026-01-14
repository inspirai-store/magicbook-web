/**
 * AI 服务配置页面
 * 管理 AI 提供商 API Key 和场景配置
 */

import React, { useState, useEffect } from 'react';
import { ApiClient } from '../src/core.ts';
import {
  Settings,
  Key,
  Check,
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
  Network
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
}

// 提供商图标和颜色
const providerMeta: Record<string, { icon: string; color: string }> = {
  gemini: { icon: '🌟', color: 'from-blue-500 to-cyan-500' },
  openai: { icon: '🤖', color: 'from-emerald-500 to-teal-500' },
  claude: { icon: '🧠', color: 'from-orange-500 to-amber-500' },
  deepseek: { icon: '🔍', color: 'from-purple-500 to-violet-500' },
};

// 场景图标
const sceneIcons: Record<string, React.ReactNode> = {
  text: <Sparkles className="w-5 h-5" />,
  image: <Image className="w-5 h-5" />,
  audio: <Volume2 className="w-5 h-5" />,
};

export function AISettingsPage({ adminApi }: AISettingsPageProps) {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [sceneConfigs, setSceneConfigs] = useState<SceneConfig[]>([]);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [providerModels, setProviderModels] = useState<Record<number, ProviderModel[]>>({}); // 每个提供商的模型列表
  const [tunnelEndpoints, setTunnelEndpoints] = useState<TunnelEndpoint[]>([]); // 隧道节点列表
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingScene, setTestingScene] = useState<string | null>(null); // 正在测试的场景
  const [sceneTestResults, setSceneTestResults] = useState<Record<string, {
    success: boolean;
    message: string;
    imageDataUrl?: string;  // 图像预览 Data URL
    audioDataUrl?: string;  // 音频预览 Data URL
  }>>({}); // 每个场景的测试结果
  const [syncingProvider, setSyncingProvider] = useState<number | null>(null); // 正在同步的提供商

  // API Key 编辑状态
  const [editingProvider, setEditingProvider] = useState<number | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);

  // 隧道配置编辑状态
  const [editingTunnelProvider, setEditingTunnelProvider] = useState<number | null>(null);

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

  // 保存 API Key
  const handleSaveApiKey = async (providerId: number) => {
    if (!apiKeyInput.trim()) {
      setEditingProvider(null);
      return;
    }
    
    setSaving(true);
    try {
      await adminApi.put(`/api/admin/ai/providers/${providerId}`, {
        api_key: apiKeyInput,
        is_enabled: true,
      });
      await loadData();
      setEditingProvider(null);
      setApiKeyInput('');
    } catch (error) {
      console.error('保存失败:', error);
      alert('保存失败');
    } finally {
      setSaving(false);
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
      setEditingTunnelProvider(null);
    } catch (error) {
      console.error('更新隧道节点失败:', error);
      alert('更新失败');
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
    // 清除该场景之前的测试结果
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
        image_base64?: string;    // 图像 Base64 数据
        image_mime_type?: string; // 图像 MIME 类型
        audio_base64?: string;    // 音频 Base64 数据
        audio_mime_type?: string; // 音频 MIME 类型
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
            // 文本场景直接显示返回的文本内容
            message = result.response || '文本生成失败：无响应内容';
            break;
          case 'image':
            // 图像场景：需要返回实际的图像数据
            if (result.image_base64 && result.image_mime_type) {
              imageDataUrl = `data:${result.image_mime_type};base64,${result.image_base64}`;
              message = ''; // 不显示文字，只显示图像
            } else {
              // 如果没有返回图像数据，这是一个错误
              message = '图像生成失败：未返回图像数据';
            }
            break;
          case 'audio':
            // 音频场景：需要返回实际的音频数据
            if (result.audio_base64 && result.audio_mime_type) {
              audioDataUrl = `data:${result.audio_mime_type};base64,${result.audio_base64}`;
              message = ''; // 不显示文字，只显示播放器
            } else {
              message = '语音合成失败：未返回音频数据';
            }
            break;
        }
      } else {
        // API 返回错误，直接显示错误信息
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
      const result = await adminApi.post<{ message: string; models_count: number }>(
        `/api/admin/ai/providers/${providerId}/sync-models`,
        {}
      );
      // 重新加载数据
      await loadData();
      // 显示同步成功消息在第一个场景
      setSceneTestResults(prev => ({
        ...prev,
        '_sync': {
          success: true,
          message: `同步成功，共 ${result.models_count} 个模型`,
        }
      }));
      // 3秒后清除同步消息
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-120px)]">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-3 md:space-y-4">
      {/* 页面标题 */}
      <div className="flex justify-between items-center bg-white p-3 md:px-4 md:py-3 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 md:w-10 md:h-10 bg-primary/5 rounded-lg flex items-center justify-center border border-primary/10">
            <Settings className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="text-lg md:text-xl font-black text-slate-900 tracking-tight">AI 服务配置</h2>
            <p className="hidden md:block text-xs text-slate-500 font-medium">管理 AI 提供商 API Key 和场景配置</p>
          </div>
        </div>
      </div>

      {/* 同步成功消息 */}
      {sceneTestResults['_sync'] && (
        <motion.div
          initial={{ opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          className={`p-3 rounded-xl flex items-start gap-2.5 border ${
            sceneTestResults['_sync'].success 
              ? 'bg-emerald-50 border-emerald-100' 
              : 'bg-rose-50 border-rose-100'
          }`}
        >
          {sceneTestResults['_sync'].success ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 min-w-0">
            <p className={`text-xs font-bold ${sceneTestResults['_sync'].success ? 'text-emerald-700' : 'text-rose-700'}`}>
              {sceneTestResults['_sync'].success ? '操作成功' : '操作失败'}
            </p>
            <p className={`text-[11px] mt-0.5 leading-relaxed truncate ${sceneTestResults['_sync'].success ? 'text-emerald-600' : 'text-rose-600'}`}>
              {sceneTestResults['_sync'].message}
            </p>
          </div>
          <button onClick={() => setSceneTestResults(prev => {
            const updated = { ...prev };
            delete updated['_sync'];
            return updated;
          })} className="text-slate-400 hover:text-slate-600">
            <X className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* AI 提供商配置 */}
        <div className="bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-100 bg-slate-50/30 flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Key className="w-4 h-4 text-primary" />
              AI 提供商
            </h3>
          </div>
          
          <div className="p-4 space-y-3">
            {providers.map((provider) => {
              const meta = providerMeta[provider.name] || { icon: '🤖', color: 'from-slate-500 to-slate-600' };
              const isEditing = editingProvider === provider.id;
              
              return (
                <div
                  key={provider.id}
                  className={`p-3 rounded-xl border transition-all ${
                    provider.has_api_key && provider.is_enabled
                      ? 'border-emerald-100 bg-emerald-50/20'
                      : 'border-slate-100 bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-white border border-slate-100 flex items-center justify-center text-xl shadow-sm">
                        {meta.icon}
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-slate-900">{provider.display_name}</h4>
                        <div className="mt-0.5 flex items-center gap-2">
                          {provider.has_api_key ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                              <Check className="w-3 h-3" /> 已配置
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400">
                              <X className="w-3 h-3" /> 未配置
                            </span>
                          )}
                          {providerModels[provider.id]?.length > 0 && (
                            <span className="text-[10px] font-bold text-blue-500">
                              {providerModels[provider.id].length} 个模型
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* 同步模型按钮 */}
                      {provider.has_api_key && (
                        <button
                          onClick={() => handleSyncModels(provider.id)}
                          disabled={syncingProvider === provider.id}
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-slate-400 hover:text-blue-500 transition-colors disabled:opacity-50"
                          title="同步模型列表"
                        >
                          {syncingProvider === provider.id ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : (
                            <Download className="w-4 h-4" />
                          )}
                        </button>
                      )}
                      
                      {/* 启用开关 */}
                      <button
                        onClick={() => handleToggleProvider(provider)}
                        className={`relative w-9 h-5 rounded-full transition-colors ${
                          provider.is_enabled ? 'bg-emerald-500' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${
                            provider.is_enabled ? 'translate-x-[18px]' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                      
                      {/* 编辑按钮 */}
                      <button
                        onClick={() => {
                          setEditingProvider(isEditing ? null : provider.id);
                          setApiKeyInput('');
                        }}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-primary transition-colors"
                        title="配置 API Key"
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* API Key 编辑区域 */}
                  <AnimatePresence>
                    {isEditing && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="mt-3 pt-3 border-t border-slate-100/50 space-y-2">
                          <div className="flex gap-2">
                            <div className="flex-1 relative">
                              <input
                                type={showApiKey ? 'text' : 'password'}
                                value={apiKeyInput}
                                onChange={(e) => setApiKeyInput(e.target.value)}
                                placeholder="输入 API Key"
                                className="w-full bg-white border border-slate-200 px-3 py-1.5 pr-9 rounded-lg focus:ring-1 focus:ring-primary/30 focus:border-primary transition-all outline-none font-mono text-[11px]"
                              />
                              <button
                                onClick={() => setShowApiKey(!showApiKey)}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                              >
                                {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                            <button
                              onClick={() => handleSaveApiKey(provider.id)}
                              disabled={saving || !apiKeyInput.trim()}
                              className="btn-primary px-3 py-1.5 text-[11px] h-fit"
                            >
                              {saving ? '保存中' : '保存'}
                            </button>
                          </div>
                          <p className="text-[10px] text-slate-400">
                            API Key 将加密存储，请妥善保管
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* 隧道配置区域 */}
                  {provider.has_api_key && (
                    <div className="mt-3 pt-3 border-t border-slate-100/50">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Network className="w-3.5 h-3.5 text-slate-400" />
                          <span className="text-[10px] font-bold text-slate-600">隧道转发</span>
                          {provider.use_tunnel && (
                            <span className="text-[9px] px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded font-bold">
                              已启用
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {/* 配置节点按钮 */}
                          {provider.use_tunnel && tunnelEndpoints.length > 0 && (
                            <button
                              onClick={() => setEditingTunnelProvider(
                                editingTunnelProvider === provider.id ? null : provider.id
                              )}
                              className="text-[10px] text-blue-500 hover:text-blue-600 font-bold"
                            >
                              {provider.tunnel_endpoint_ids
                                ? `${provider.tunnel_endpoint_ids.split(',').length} 个节点`
                                : '选择节点'}
                            </button>
                          )}
                          {/* 隧道开关 */}
                          <button
                            onClick={() => handleToggleTunnel(provider)}
                            className={`relative w-8 h-4 rounded-full transition-colors ${
                              provider.use_tunnel ? 'bg-blue-500' : 'bg-slate-200'
                            }`}
                          >
                            <div
                              className={`absolute top-0.5 w-3 h-3 bg-white rounded-full shadow-sm transition-transform ${
                                provider.use_tunnel ? 'translate-x-[18px]' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {/* 节点选择区域 */}
                      <AnimatePresence>
                        {editingTunnelProvider === provider.id && provider.use_tunnel && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="mt-2 space-y-1.5">
                              {tunnelEndpoints.filter(e => e.is_enabled).map((endpoint) => {
                                const selectedIds = provider.tunnel_endpoint_ids
                                  ? provider.tunnel_endpoint_ids.split(',').map(Number)
                                  : [];
                                const isSelected = selectedIds.includes(endpoint.id);

                                return (
                                  <label
                                    key={endpoint.id}
                                    className={`flex items-center gap-2 p-1.5 rounded-lg cursor-pointer transition-colors ${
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
                                        handleUpdateTunnelEndpoints(provider.id, newIds.join(','));
                                      }}
                                      className="w-3 h-3 rounded border-slate-300 text-blue-500 focus:ring-blue-500/20"
                                    />
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[10px] font-bold text-slate-700">{endpoint.name}</span>
                                        <span className="text-[9px] text-slate-400">{endpoint.region}</span>
                                        <div className={`w-1.5 h-1.5 rounded-full ${endpoint.is_healthy ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                      </div>
                                    </div>
                                  </label>
                                );
                              })}
                              {tunnelEndpoints.filter(e => e.is_enabled).length === 0 && (
                                <p className="text-[10px] text-slate-400 text-center py-2">
                                  暂无可用隧道节点
                                </p>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 场景配置 */}
        <div className="bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-100 bg-slate-50/30">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              场景配置
            </h3>
          </div>
          
          <div className="p-3 space-y-2">
            {['text', 'image', 'audio'].map((scene) => {
              const config = sceneConfigs.find(c => c.scene === scene && c.is_default);
              const enabledProviders = providers.filter(p => p.is_enabled && p.has_api_key);
              
              // 获取当前选中提供商的模型列表（优先使用数据库同步的，否则用默认列表）
              const selectedProviderId = config?.provider_id || enabledProviders[0]?.id;
              const dbModels = selectedProviderId ? providerModels[selectedProviderId] || [] : [];
              const sceneModelsFromDb = dbModels.filter(m => m.scene === scene);
              
              // 如果数据库有模型则使用，否则用默认列表
              const sceneModels = sceneModelsFromDb.length > 0
                ? sceneModelsFromDb.map(m => ({ id: m.model_id, name: m.display_name, description: m.description, scene: m.scene }))
                : models.filter(m => m.scene === scene);
              const sceneTestResult = sceneTestResults[scene];
              
              return (
                <div
                  key={scene}
                  className="p-2.5 rounded-lg border border-slate-100 bg-slate-50/30"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-lg bg-primary/5 border border-primary/10 flex items-center justify-center text-primary shrink-0">
                        {React.cloneElement(sceneIcons[scene] as React.ReactElement, { className: 'w-4 h-4' })}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-black text-slate-900 truncate">
                          {scene === 'text' && '文本生成'}
                          {scene === 'image' && '图像生成'}
                          {scene === 'audio' && '语音生成'}
                        </h4>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* 提供商选择 */}
                      <div className="relative">
                        <select
                          value={config?.provider_id || ''}
                          onChange={(e) => {
                            const providerId = parseInt(e.target.value);
                            // 获取新提供商的模型列表
                            const newProviderDbModels = providerModels[providerId] || [];
                            const newSceneModels = newProviderDbModels.filter(m => m.scene === scene);
                            const defaultModel = newSceneModels.length > 0 
                              ? newSceneModels[0].model_id 
                              : models.find(m => m.scene === scene)?.id || '';
                            handleUpdateScene(scene, providerId, defaultModel);
                          }}
                          className="w-28 appearance-none bg-white border border-slate-200 px-2 py-1 pr-6 rounded text-[10px] font-bold focus:ring-1 focus:ring-primary/30 focus:border-primary outline-none"
                        >
                          {enabledProviders.map((p) => (
                            <option key={p.id} value={p.id}>{p.display_name}</option>
                          ))}
                          {enabledProviders.length === 0 && (
                            <option value="">未启用</option>
                          )}
                        </select>
                        <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 text-slate-400 pointer-events-none" />
                      </div>

                      {/* 模型选择 */}
                      <div className="relative">
                        <select
                          value={config?.model || ''}
                          onChange={(e) => {
                            if (config) {
                              handleUpdateScene(scene, config.provider_id, e.target.value);
                            }
                          }}
                          className="w-40 appearance-none bg-white border border-slate-200 px-2 py-1 pr-6 rounded text-[10px] font-bold focus:ring-1 focus:ring-primary/30 focus:border-primary outline-none truncate"
                          title={config?.model || ''}
                        >
                          {sceneModels.map((m) => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                          {sceneModels.length === 0 && (
                            <option value="">请先同步</option>
                          )}
                        </select>
                        <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 text-slate-400 pointer-events-none" />
                      </div>
                      
                      {/* 测试按钮 */}
                      <button
                        onClick={() => handleTestScene(scene)}
                        disabled={testingScene === scene || !config}
                        className="btn-primary flex items-center gap-1 px-2 py-1 text-[10px] disabled:opacity-50"
                        title="测试当前配置"
                      >
                        {testingScene === scene ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <Zap className="w-3 h-3" />
                        )}
                        测试
                      </button>
                    </div>
                  </div>
                  
                  {/* 测试结果 */}
                  {sceneTestResult && (
                    <motion.div
                      initial={{ opacity: 0, height: 0, marginTop: 0 }}
                      animate={{ opacity: 1, height: 'auto', marginTop: 12 }}
                      exit={{ opacity: 0, height: 0, marginTop: 0 }}
                      className={`overflow-hidden`}
                    >
                      <div className={`p-2 rounded-lg text-[10px] ${
                        sceneTestResult.success 
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' 
                          : 'bg-rose-50 text-rose-700 border border-rose-100'
                      }`}>
                        {/* 关闭按钮 */}
                        <div className="flex items-start gap-2 mb-2">
                          {sceneTestResult.success ? (
                            <CheckCircle2 className="w-3 h-3 shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                          )}
                          <span className="flex-1 font-bold">
                            {scene === 'text' && (sceneTestResult.success ? '文本生成成功' : '文本生成失败')}
                            {scene === 'image' && (sceneTestResult.success ? '图像生成成功' : '图像生成失败')}
                            {scene === 'audio' && (sceneTestResult.success ? '语音合成成功' : '语音合成失败')}
                          </span>
                          <button 
                            onClick={() => setSceneTestResults(prev => {
                              const updated = { ...prev };
                              delete updated[scene];
                              return updated;
                            })}
                            className="text-current opacity-50 hover:opacity-100"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                        
                        {/* 文本响应 */}
                        {sceneTestResult.message && (
                          <div className="mt-1 p-2 bg-white/50 rounded text-[10px] leading-relaxed font-medium max-h-24 overflow-y-auto">
                            {sceneTestResult.message}
                          </div>
                        )}
                        
                        {/* 图像预览 */}
                        {sceneTestResult.imageDataUrl && (
                          <div className="mt-2 flex justify-center">
                            <img 
                              src={sceneTestResult.imageDataUrl} 
                              alt="生成的测试图像"
                              className="max-w-full max-h-32 rounded border border-emerald-200"
                            />
                          </div>
                        )}
                        
                        {/* 音频播放器 */}
                        {sceneTestResult.audioDataUrl && (
                          <div className="mt-2">
                            <audio 
                              controls 
                              className="w-full h-8"
                              src={sceneTestResult.audioDataUrl}
                            />
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

