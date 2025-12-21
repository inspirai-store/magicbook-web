/**
 * AI 服务配置页面
 * 管理 AI 提供商 API Key 和场景配置
 */

import React, { useState, useEffect } from 'react';
import { ApiClient } from '@yuni-ai/core';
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
  EyeOff
} from 'lucide-react';
import { motion } from 'framer-motion';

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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  
  // API Key 编辑状态
  const [editingProvider, setEditingProvider] = useState<number | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);

  // 加载数据
  const loadData = async () => {
    setLoading(true);
    try {
      const [providersRes, scenesRes, modelsRes] = await Promise.all([
        adminApi.get<{ providers: Provider[] }>('/api/admin/ai/providers'),
        adminApi.get<{ configs: SceneConfig[] }>('/api/admin/ai/scenes'),
        adminApi.get<{ models: ModelInfo[] }>('/api/admin/ai/models'),
      ]);
      setProviders(providersRes.providers || []);
      setSceneConfigs(scenesRes.configs || []);
      setModels(modelsRes.models || []);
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

  // 测试连接
  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await adminApi.post<{ success: boolean; response?: string; error?: string }>(
        '/api/admin/ai/test',
        {}
      );
      setTestResult({
        success: result.success,
        message: result.success ? result.response || '连接成功' : result.error || '连接失败',
      });
    } catch (error: any) {
      setTestResult({
        success: false,
        message: error.message || '测试失败',
      });
    } finally {
      setTesting(false);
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
    <div className="space-y-8">
      {/* 页面标题 */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
            <Settings className="w-8 h-8 text-primary" />
            AI 服务配置
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            管理 AI 提供商 API Key 和生成场景配置
          </p>
        </div>
        <button
          onClick={handleTestConnection}
          disabled={testing}
          className="flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-2xl font-bold shadow-lg shadow-primary/20 hover:shadow-xl transition-all active:scale-95 disabled:opacity-50"
        >
          {testing ? (
            <RefreshCw className="w-5 h-5 animate-spin" />
          ) : (
            <Zap className="w-5 h-5" />
          )}
          测试连接
        </button>
      </div>

      {/* 测试结果 */}
      {testResult && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`p-4 rounded-2xl flex items-start gap-3 ${
            testResult.success 
              ? 'bg-emerald-50 border border-emerald-100' 
              : 'bg-rose-50 border border-rose-100'
          }`}
        >
          {testResult.success ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          )}
          <div>
            <p className={`font-bold ${testResult.success ? 'text-emerald-700' : 'text-rose-700'}`}>
              {testResult.success ? 'AI 连接正常' : 'AI 连接失败'}
            </p>
            <p className={`text-sm mt-1 ${testResult.success ? 'text-emerald-600' : 'text-rose-600'}`}>
              {testResult.message}
            </p>
          </div>
        </motion.div>
      )}

      {/* AI 提供商配置 */}
      <div className="bg-white rounded-[32px] shadow-magic border border-slate-100 p-8">
        <h3 className="text-lg font-black text-slate-900 mb-6 flex items-center gap-2">
          <Key className="w-5 h-5 text-primary" />
          AI 提供商
        </h3>
        
        <div className="space-y-4">
          {providers.map((provider) => {
            const meta = providerMeta[provider.name] || { icon: '🤖', color: 'from-slate-500 to-slate-600' };
            const isEditing = editingProvider === provider.id;
            
            return (
              <div
                key={provider.id}
                className={`p-6 rounded-2xl border-2 transition-all ${
                  provider.has_api_key && provider.is_enabled
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : 'border-slate-100 bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${meta.color} flex items-center justify-center text-2xl`}>
                      {meta.icon}
                    </div>
                    <div>
                      <h4 className="font-black text-slate-900">{provider.display_name}</h4>
                      <p className="text-sm text-slate-500">
                        {provider.has_api_key ? (
                          <span className="flex items-center gap-1 text-emerald-600">
                            <Check className="w-4 h-4" /> 已配置
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-slate-400">
                            <X className="w-4 h-4" /> 未配置
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* 启用开关 */}
                    <button
                      onClick={() => handleToggleProvider(provider)}
                      className={`relative w-12 h-7 rounded-full transition-colors ${
                        provider.is_enabled ? 'bg-emerald-500' : 'bg-slate-200'
                      }`}
                    >
                      <div
                        className={`absolute top-1 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                          provider.is_enabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                    
                    {/* 编辑按钮 */}
                    <button
                      onClick={() => {
                        setEditingProvider(isEditing ? null : provider.id);
                        setApiKeyInput('');
                      }}
                      className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-sm hover:bg-slate-200 transition-colors"
                    >
                      {isEditing ? '取消' : '配置'}
                    </button>
                  </div>
                </div>

                {/* API Key 编辑区域 */}
                {isEditing && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="mt-4 pt-4 border-t border-slate-100"
                  >
                    <div className="flex gap-3">
                      <div className="flex-1 relative">
                        <input
                          type={showApiKey ? 'text' : 'password'}
                          value={apiKeyInput}
                          onChange={(e) => setApiKeyInput(e.target.value)}
                          placeholder="输入 API Key"
                          className="w-full bg-white border border-slate-200 px-4 py-3 pr-12 rounded-xl focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all outline-none font-mono text-sm"
                        />
                        <button
                          onClick={() => setShowApiKey(!showApiKey)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          {showApiKey ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                        </button>
                      </div>
                      <button
                        onClick={() => handleSaveApiKey(provider.id)}
                        disabled={saving || !apiKeyInput.trim()}
                        className="px-6 py-3 bg-primary text-white rounded-xl font-bold disabled:opacity-50 transition-all hover:shadow-lg"
                      >
                        {saving ? '保存中...' : '保存'}
                      </button>
                    </div>
                    <p className="text-xs text-slate-400 mt-2">
                      API Key 将加密存储，请妥善保管
                    </p>
                  </motion.div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 场景配置 */}
      <div className="bg-white rounded-[32px] shadow-magic border border-slate-100 p-8">
        <h3 className="text-lg font-black text-slate-900 mb-6 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary" />
          场景配置
        </h3>
        
        <div className="space-y-4">
          {['text', 'image', 'audio'].map((scene) => {
            const config = sceneConfigs.find(c => c.scene === scene && c.is_default);
            const sceneModels = models.filter(m => m.scene === scene);
            const enabledProviders = providers.filter(p => p.is_enabled && p.has_api_key);
            
            return (
              <div
                key={scene}
                className="p-6 rounded-2xl border-2 border-slate-100 bg-slate-50/50"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-magic flex items-center justify-center text-white">
                      {sceneIcons[scene]}
                    </div>
                    <div>
                      <h4 className="font-black text-slate-900">
                        {scene === 'text' && '文本生成'}
                        {scene === 'image' && '图像生成'}
                        {scene === 'audio' && '语音生成'}
                      </h4>
                      <p className="text-sm text-slate-500">
                        {config ? `${config.provider_name} / ${config.model}` : '未配置'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* 提供商选择 */}
                    <div className="relative">
                      <select
                        value={config?.provider_id || ''}
                        onChange={(e) => {
                          const providerId = parseInt(e.target.value);
                          const defaultModel = sceneModels.find(m => 
                            providers.find(p => p.id === providerId)?.name === m.id.split('-')[0].toLowerCase()
                          );
                          handleUpdateScene(scene, providerId, defaultModel?.id || sceneModels[0]?.id || '');
                        }}
                        className="appearance-none bg-white border border-slate-200 px-4 py-2 pr-10 rounded-xl text-sm font-bold focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all outline-none"
                      >
                        {enabledProviders.map((p) => (
                          <option key={p.id} value={p.id}>{p.display_name}</option>
                        ))}
                        {enabledProviders.length === 0 && (
                          <option value="">请先配置 API Key</option>
                        )}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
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
                        className="appearance-none bg-white border border-slate-200 px-4 py-2 pr-10 rounded-xl text-sm font-bold focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all outline-none"
                      >
                        {sceneModels.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

