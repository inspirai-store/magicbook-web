/**
 * AI 设置页面
 * 支持 AI 提供商配置、隧道配置和连接测试
 */

import React, { useEffect, useState, useCallback } from 'react';
import { ApiClient } from '../../api/client';
import {
  AIProvider,
  getAIProviders,
  updateAIProvider,
  testProviderConnection,
  UpdateProviderRequest,
  TestProviderConnectionResponse,
} from '../../api/aiProvidersApi';
import {
  TunnelEndpoint,
  listTunnelEndpoints,
} from '../../api/tunnelEndpointsApi';
import { useToast, Toast } from '../../components/Toast';

interface AISettingsPageProps {
  client: ApiClient;
}

// 提供商编辑弹窗
interface ProviderEditModalProps {
  provider: AIProvider;
  tunnelEndpoints: TunnelEndpoint[];
  onSave: (data: UpdateProviderRequest) => Promise<void>;
  onClose: () => void;
  toast: Toast;
}

const ProviderEditModal: React.FC<ProviderEditModalProps> = ({
  provider,
  tunnelEndpoints,
  onSave,
  onClose,
  toast,
}) => {
  const [formData, setFormData] = useState({
    api_key: '',
    api_base_url: provider.api_base_url || '',
    is_enabled: provider.is_enabled,
    use_tunnel: provider.use_tunnel,
    tunnel_endpoint_ids: provider.tunnel_endpoint_ids || '',
  });
  const [saving, setSaving] = useState(false);

  // 解析已选择的节点 ID
  const selectedEndpointIds = formData.tunnel_endpoint_ids
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s)
    .map((s) => parseInt(s));

  // 切换节点选择
  const toggleEndpoint = (id: number) => {
    let ids = [...selectedEndpointIds];
    if (ids.includes(id)) {
      ids = ids.filter((i) => i !== id);
    } else {
      ids.push(id);
    }
    setFormData({ ...formData, tunnel_endpoint_ids: ids.join(',') });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const data: UpdateProviderRequest = {
        is_enabled: formData.is_enabled,
        use_tunnel: formData.use_tunnel,
        tunnel_endpoint_ids: formData.tunnel_endpoint_ids,
      };
      if (formData.api_key) {
        data.api_key = formData.api_key;
      }
      if (formData.api_base_url) {
        data.api_base_url = formData.api_base_url;
      }
      await onSave(data);
      onClose();
    } catch (error) {
      console.error('保存失败:', error);
      toast.error('保存失败');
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
          backgroundColor: '#fff',
          padding: '24px',
          borderRadius: '8px',
          width: '600px',
          maxHeight: '80vh',
          overflow: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ margin: '0 0 16px 0' }}>配置 {provider.display_name}</h3>
        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '4px' }}>
              API Key {provider.has_api_key ? '(留空保持不变)' : '*'}
            </label>
            <input
              type="password"
              value={formData.api_key}
              onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
              style={{ width: '100%', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}
              placeholder={provider.has_api_key ? '已配置，留空保持不变' : '请输入 API Key'}
            />
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '4px' }}>API 地址 (可选)</label>
            <input
              type="text"
              value={formData.api_base_url}
              onChange={(e) => setFormData({ ...formData, api_base_url: e.target.value })}
              style={{ width: '100%', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}
              placeholder="留空使用默认地址"
            />
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={formData.is_enabled}
                onChange={(e) => setFormData({ ...formData, is_enabled: e.target.checked })}
                style={{ marginRight: '8px' }}
              />
              启用此提供商
            </label>
          </div>

          <div style={{ marginBottom: '16px', padding: '16px', backgroundColor: '#f5f5f5', borderRadius: '8px' }}>
            <h4 style={{ margin: '0 0 12px 0' }}>隧道配置</h4>
            <div style={{ marginBottom: '12px' }}>
              <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={formData.use_tunnel}
                  onChange={(e) => setFormData({ ...formData, use_tunnel: e.target.checked })}
                  style={{ marginRight: '8px' }}
                />
                启用隧道转发
              </label>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#666' }}>
                启用后，AI 请求将通过隧道节点转发
              </p>
            </div>

            {formData.use_tunnel && (
              <div>
                <label style={{ display: 'block', marginBottom: '8px' }}>选择隧道节点（可多选）</label>
                {tunnelEndpoints.length === 0 ? (
                  <p style={{ color: '#999' }}>暂无可用隧道节点，请先添加</p>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {tunnelEndpoints.map((ep) => (
                      <label
                        key={ep.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          padding: '8px 12px',
                          border: selectedEndpointIds.includes(ep.id)
                            ? '2px solid #1890ff'
                            : '1px solid #d9d9d9',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          backgroundColor: selectedEndpointIds.includes(ep.id) ? '#e6f7ff' : '#fff',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedEndpointIds.includes(ep.id)}
                          onChange={() => toggleEndpoint(ep.id)}
                          style={{ marginRight: '8px' }}
                        />
                        <span>{ep.name}</span>
                        {ep.region && <span style={{ marginLeft: '4px', color: '#666' }}>({ep.region})</span>}
                        <span
                          style={{
                            marginLeft: '8px',
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            backgroundColor: ep.is_healthy ? '#52c41a' : '#ff4d4f',
                          }}
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '8px 16px',
                border: '1px solid #d9d9d9',
                backgroundColor: '#fff',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              style={{
                padding: '8px 16px',
                border: 'none',
                backgroundColor: '#1890ff',
                color: '#fff',
                borderRadius: '4px',
                cursor: saving ? 'not-allowed' : 'pointer',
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

export const AISettingsPage: React.FC<AISettingsPageProps> = ({ client }) => {
  const toast = useToast();
  const [providers, setProviders] = useState<AIProvider[]>([]);
  const [tunnelEndpoints, setTunnelEndpoints] = useState<TunnelEndpoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingProvider, setEditingProvider] = useState<AIProvider | null>(null);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [testResults, setTestResults] = useState<Record<number, TestProviderConnectionResponse>>({});
  const [visibleApiKeys, setVisibleApiKeys] = useState<Set<number>>(new Set()); // 记录哪些 API Key 正在显示

  // 切换 API Key 显示/隐藏
  const toggleApiKeyVisibility = (providerId: number) => {
    setVisibleApiKeys(prev => {
      const next = new Set(prev);
      if (next.has(providerId)) {
        next.delete(providerId);
      } else {
        next.add(providerId);
      }
      return next;
    });
  };

  // 复制 API Key
  const copyApiKey = async (apiKey: string) => {
    try {
      await navigator.clipboard.writeText(apiKey);
      toast.success('API Key 已复制');
    } catch {
      toast.error('复制失败');
    }
  };

  // 加载提供商列表
  const loadProviders = useCallback(async () => {
    setLoading(true);
    try {
      const [providersResp, endpoints] = await Promise.all([
        getAIProviders(client),
        listTunnelEndpoints(client),
      ]);
      setProviders(providersResp.providers);
      setTunnelEndpoints(endpoints);
    } catch (error) {
      console.error('加载数据失败:', error);
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    loadProviders();
  }, [loadProviders]);

  // 编辑提供商
  const handleEdit = (provider: AIProvider) => {
    setEditingProvider(provider);
    setEditModalVisible(true);
  };

  // 保存提供商
  const handleSave = async (data: UpdateProviderRequest) => {
    if (!editingProvider) return;
    await updateAIProvider(client, editingProvider.id, data);
    await loadProviders();
  };

  // 测试连接
  const handleTest = async (provider: AIProvider) => {
    setTestingId(provider.id);
    try {
      const result = await testProviderConnection(client, provider.id, 'all');
      setTestResults({ ...testResults, [provider.id]: result });
      await loadProviders();
    } catch (error) {
      console.error('测试失败:', error);
      toast.error('测试失败');
    } finally {
      setTestingId(null);
    }
  };

  // 格式化测试结果
  const renderTestResult = (result?: TestProviderConnectionResponse) => {
    if (!result) return null;
    return (
      <div style={{ marginTop: '8px', fontSize: '12px' }}>
        {result.direct_test && (
          <div>
            直连: {result.direct_test.success ? (
              <span style={{ color: '#52c41a' }}>成功 ({result.direct_test.latency}ms)</span>
            ) : (
              <span style={{ color: '#ff4d4f' }}>失败 ({result.direct_test.error})</span>
            )}
          </div>
        )}
        {result.tunnel_test && (
          <div>
            隧道: {result.tunnel_test.success ? (
              <span style={{ color: '#52c41a' }}>成功 ({result.tunnel_test.latency}ms)</span>
            ) : (
              <span style={{ color: '#ff4d4f' }}>失败 ({result.tunnel_test.error})</span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ padding: '24px' }}>
      <h2 style={{ margin: '0 0 16px 0' }}>AI 设置</h2>

      {/* 提供商列表 */}
      <div>
        <h3 style={{ margin: '0 0 12px 0' }}>AI 提供商</h3>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}>加载中...</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
            {providers.map((provider) => (
              <div
                key={provider.id}
                style={{
                  padding: '16px',
                  border: '1px solid #e8e8e8',
                  borderRadius: '8px',
                  backgroundColor: provider.is_enabled ? '#fff' : '#fafafa',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <h4 style={{ margin: 0 }}>{provider.display_name}</h4>
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: '4px',
                      backgroundColor: provider.is_enabled ? '#52c41a' : '#d9d9d9',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  >
                    {provider.is_enabled ? '启用' : '禁用'}
                  </span>
                </div>

                <div style={{ fontSize: '14px', color: '#666', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span>API Key:</span>
                    {provider.has_api_key && provider.api_key ? (
                      <>
                        <code style={{
                          padding: '2px 6px',
                          backgroundColor: '#f5f5f5',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontFamily: 'monospace',
                          maxWidth: '200px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}>
                          {visibleApiKeys.has(provider.id) ? provider.api_key : '********'}
                        </code>
                        <button
                          onClick={() => toggleApiKeyVisibility(provider.id)}
                          style={{
                            padding: '2px 6px',
                            fontSize: '12px',
                            border: '1px solid #d9d9d9',
                            backgroundColor: '#fff',
                            borderRadius: '4px',
                            cursor: 'pointer',
                          }}
                          title={visibleApiKeys.has(provider.id) ? '隐藏' : '显示'}
                        >
                          {visibleApiKeys.has(provider.id) ? '隐藏' : '显示'}
                        </button>
                        <button
                          onClick={() => copyApiKey(provider.api_key!)}
                          style={{
                            padding: '2px 6px',
                            fontSize: '12px',
                            border: '1px solid #d9d9d9',
                            backgroundColor: '#fff',
                            borderRadius: '4px',
                            cursor: 'pointer',
                          }}
                          title="复制"
                        >
                          复制
                        </button>
                      </>
                    ) : (
                      <span style={{ color: '#999' }}>未配置</span>
                    )}
                  </div>
                  {provider.api_base_url && <div>自定义地址: {provider.api_base_url}</div>}
                  <div>
                    隧道: {provider.use_tunnel ? (
                      <span style={{ color: '#1890ff' }}>启用</span>
                    ) : (
                      <span>禁用</span>
                    )}
                  </div>
                  {provider.last_test_at && (
                    <div>
                      上次测试: {new Date(provider.last_test_at).toLocaleString('zh-CN')}
                      {provider.last_test_status === 'success' ? (
                        <span style={{ marginLeft: '8px', color: '#52c41a' }}>成功</span>
                      ) : (
                        <span style={{ marginLeft: '8px', color: '#ff4d4f' }}>
                          失败 {provider.last_test_error && `(${provider.last_test_error})`}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {renderTestResult(testResults[provider.id])}

                <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                  <button
                    onClick={() => handleTest(provider)}
                    disabled={testingId === provider.id || !provider.has_api_key}
                    style={{
                      flex: 1,
                      padding: '8px',
                      border: '1px solid #1890ff',
                      backgroundColor: '#fff',
                      color: '#1890ff',
                      borderRadius: '4px',
                      cursor: testingId === provider.id || !provider.has_api_key ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {testingId === provider.id ? '测试中...' : '测试连接'}
                  </button>
                  <button
                    onClick={() => handleEdit(provider)}
                    style={{
                      flex: 1,
                      padding: '8px',
                      border: 'none',
                      backgroundColor: '#1890ff',
                      color: '#fff',
                      borderRadius: '4px',
                      cursor: 'pointer',
                    }}
                  >
                    配置
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 编辑弹窗 */}
      {editModalVisible && editingProvider && (
        <ProviderEditModal
          provider={editingProvider}
          tunnelEndpoints={tunnelEndpoints.filter((e) => e.is_enabled)}
          onSave={handleSave}
          onClose={() => {
            setEditModalVisible(false);
            setEditingProvider(null);
          }}
          toast={toast}
        />
      )}
    </div>
  );
};

export default AISettingsPage;
