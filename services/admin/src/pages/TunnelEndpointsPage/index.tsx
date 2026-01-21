/**
 * 隧道节点管理页面
 */

import React, { useEffect, useState, useCallback } from 'react';
import { ApiClient } from '../../api/client';
import { useToast, Toast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmDialog';
import {
  TunnelEndpoint,
  listTunnelEndpoints,
  createTunnelEndpoint,
  updateTunnelEndpoint,
  deleteTunnelEndpoint,
  testTunnelEndpoint,
  batchUpdateTunnelEndpoints,
  CreateTunnelEndpointRequest,
  UpdateTunnelEndpointRequest,
} from '../../api/tunnelEndpointsApi';

// 健康状态颜色
const HEALTH_COLORS = {
  healthy: '#52c41a',
  unhealthy: '#ff4d4f',
};

interface TunnelEndpointsPageProps {
  client: ApiClient;
}

// 编辑弹窗组件
interface EditModalProps {
  endpoint?: TunnelEndpoint;
  onSave: (data: CreateTunnelEndpointRequest | UpdateTunnelEndpointRequest) => Promise<void>;
  onClose: () => void;
  toast: Toast;
}

const EditModal: React.FC<EditModalProps> = ({ endpoint, onSave, onClose, toast }) => {
  const [formData, setFormData] = useState({
    name: endpoint?.name || '',
    endpoint: endpoint?.endpoint || '',
    api_key: '',
    priority: endpoint?.priority ?? 0,
    is_enabled: endpoint?.is_enabled ?? true,
    region: endpoint?.region || '',
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.endpoint) {
      toast.warning('请填写名称和地址');
      return;
    }
    if (!endpoint && !formData.api_key) {
      toast.warning('请填写 API Key');
      return;
    }

    setSaving(true);
    try {
      const data: any = {
        name: formData.name,
        endpoint: formData.endpoint,
        priority: formData.priority,
        is_enabled: formData.is_enabled,
        region: formData.region,
      };
      if (formData.api_key) {
        data.api_key = formData.api_key;
      }
      await onSave(data);
      toast.success('保存成功');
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
          width: '500px',
          maxHeight: '80vh',
          overflow: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ margin: '0 0 16px 0' }}>{endpoint ? '编辑隧道节点' : '添加隧道节点'}</h3>
        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '4px' }}>名称 *</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              style={{ width: '100%', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}
              placeholder="例如: 香港节点"
            />
          </div>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '4px' }}>地址 *</label>
            <input
              type="text"
              value={formData.endpoint}
              onChange={(e) => setFormData({ ...formData, endpoint: e.target.value })}
              style={{ width: '100%', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}
              placeholder="例如: https://tunnel.example.com"
            />
          </div>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '4px' }}>
              API Key {endpoint ? '(留空保持不变)' : '*'}
            </label>
            <input
              type="password"
              value={formData.api_key}
              onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
              style={{ width: '100%', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}
              placeholder="隧道认证密钥"
            />
          </div>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '4px' }}>区域</label>
            <input
              type="text"
              value={formData.region}
              onChange={(e) => setFormData({ ...formData, region: e.target.value })}
              style={{ width: '100%', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}
              placeholder="例如: 香港、日本"
            />
          </div>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '4px' }}>优先级</label>
            <input
              type="number"
              value={formData.priority}
              onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value) || 0 })}
              style={{ width: '100%', padding: '8px', border: '1px solid #d9d9d9', borderRadius: '4px' }}
              placeholder="数值越大优先级越高"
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
              启用
            </label>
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

export const TunnelEndpointsPage: React.FC<TunnelEndpointsPageProps> = ({ client }) => {
  const toast = useToast();
  const confirm = useConfirm();
  const [endpoints, setEndpoints] = useState<TunnelEndpoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingEndpoint, setEditingEndpoint] = useState<TunnelEndpoint | undefined>();
  const [testingId, setTestingId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // 加载节点列表
  const loadEndpoints = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listTunnelEndpoints(client);
      setEndpoints(data);
    } catch (error) {
      console.error('加载节点列表失败:', error);
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    loadEndpoints();
  }, [loadEndpoints]);

  // 添加节点
  const handleAdd = () => {
    setEditingEndpoint(undefined);
    setEditModalVisible(true);
  };

  // 编辑节点
  const handleEdit = (endpoint: TunnelEndpoint) => {
    setEditingEndpoint(endpoint);
    setEditModalVisible(true);
  };

  // 保存节点
  const handleSave = async (data: CreateTunnelEndpointRequest | UpdateTunnelEndpointRequest) => {
    if (editingEndpoint) {
      await updateTunnelEndpoint(client, editingEndpoint.id, data);
    } else {
      await createTunnelEndpoint(client, data as CreateTunnelEndpointRequest);
    }
    await loadEndpoints();
  };

  // 删除节点
  const handleDelete = async (id: number) => {
    const confirmed = await confirm({ message: '确定要删除此节点吗？', confirmType: 'danger' });
    if (!confirmed) return;
    try {
      await deleteTunnelEndpoint(client, id);
      toast.success('删除成功');
      await loadEndpoints();
    } catch (error) {
      console.error('删除失败:', error);
      toast.error('删除失败');
    }
  };

  // 测试节点
  const handleTest = async (id: number) => {
    setTestingId(id);
    try {
      const result = await testTunnelEndpoint(client, id);
      if (result.success) {
        toast.success(`测试成功！延迟: ${result.latency}ms`);
      } else {
        toast.error(`测试失败: ${result.error}`);
      }
      await loadEndpoints();
    } catch (error) {
      console.error('测试失败:', error);
      toast.error('测试失败');
    } finally {
      setTestingId(null);
    }
  };

  // 批量启用/禁用
  const handleBatchUpdate = async (isEnabled: boolean) => {
    if (selectedIds.length === 0) {
      toast.warning('请先选择节点');
      return;
    }
    try {
      await batchUpdateTunnelEndpoints(client, {
        ids: selectedIds,
        is_enabled: isEnabled,
      });
      toast.success(`批量${isEnabled ? '启用' : '禁用'}成功`);
      setSelectedIds([]);
      await loadEndpoints();
    } catch (error) {
      console.error('批量更新失败:', error);
      toast.error('批量更新失败');
    }
  };

  // 全选/取消全选
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(endpoints.map((e) => e.id));
    } else {
      setSelectedIds([]);
    }
  };

  // 格式化时间
  const formatTime = (timeStr?: string): string => {
    if (!timeStr) return '-';
    return new Date(timeStr).toLocaleString('zh-CN');
  };

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
        <h2 style={{ margin: 0 }}>隧道节点管理</h2>
        <div style={{ display: 'flex', gap: '8px' }}>
          {selectedIds.length > 0 && (
            <>
              <button
                onClick={() => handleBatchUpdate(true)}
                style={{
                  padding: '8px 16px',
                  border: '1px solid #52c41a',
                  backgroundColor: '#fff',
                  color: '#52c41a',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
              >
                批量启用
              </button>
              <button
                onClick={() => handleBatchUpdate(false)}
                style={{
                  padding: '8px 16px',
                  border: '1px solid #ff4d4f',
                  backgroundColor: '#fff',
                  color: '#ff4d4f',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
              >
                批量禁用
              </button>
            </>
          )}
          <button
            onClick={handleAdd}
            style={{
              padding: '8px 16px',
              border: 'none',
              backgroundColor: '#1890ff',
              color: '#fff',
              borderRadius: '4px',
              cursor: 'pointer',
            }}
          >
            添加节点
          </button>
        </div>
      </div>

      {/* 节点列表 */}
      <div>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}>加载中...</div>
        ) : endpoints.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>
            暂无隧道节点，点击右上角按钮添加
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#fafafa' }}>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8', width: '40px' }}>
                  <input
                    type="checkbox"
                    checked={selectedIds.length === endpoints.length && endpoints.length > 0}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                  />
                </th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8' }}>名称</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8' }}>地址</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8' }}>区域</th>
                <th style={{ padding: '12px', textAlign: 'center', borderBottom: '1px solid #e8e8e8' }}>优先级</th>
                <th style={{ padding: '12px', textAlign: 'center', borderBottom: '1px solid #e8e8e8' }}>状态</th>
                <th style={{ padding: '12px', textAlign: 'center', borderBottom: '1px solid #e8e8e8' }}>健康</th>
                <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid #e8e8e8' }}>最后检查</th>
                <th style={{ padding: '12px', textAlign: 'center', borderBottom: '1px solid #e8e8e8' }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {endpoints.map((endpoint) => (
                <tr key={endpoint.id} style={{ borderBottom: '1px solid #e8e8e8' }}>
                  <td style={{ padding: '12px' }}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(endpoint.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds([...selectedIds, endpoint.id]);
                        } else {
                          setSelectedIds(selectedIds.filter((id) => id !== endpoint.id));
                        }
                      }}
                    />
                  </td>
                  <td style={{ padding: '12px' }}>{endpoint.name}</td>
                  <td style={{ padding: '12px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {endpoint.endpoint}
                  </td>
                  <td style={{ padding: '12px' }}>{endpoint.region || '-'}</td>
                  <td style={{ padding: '12px', textAlign: 'center' }}>{endpoint.priority}</td>
                  <td style={{ padding: '12px', textAlign: 'center' }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: '4px',
                        backgroundColor: endpoint.is_enabled ? '#52c41a' : '#d9d9d9',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                    >
                      {endpoint.is_enabled ? '启用' : '禁用'}
                    </span>
                  </td>
                  <td style={{ padding: '12px', textAlign: 'center' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        width: '10px',
                        height: '10px',
                        borderRadius: '50%',
                        backgroundColor: endpoint.is_healthy ? HEALTH_COLORS.healthy : HEALTH_COLORS.unhealthy,
                      }}
                      title={endpoint.is_healthy ? '健康' : `不健康: ${endpoint.last_check_error || '未知错误'}`}
                    />
                  </td>
                  <td style={{ padding: '12px' }}>{formatTime(endpoint.last_check_at)}</td>
                  <td style={{ padding: '12px', textAlign: 'center' }}>
                    <button
                      onClick={() => handleTest(endpoint.id)}
                      disabled={testingId === endpoint.id}
                      style={{
                        marginRight: '8px',
                        padding: '4px 12px',
                        cursor: testingId === endpoint.id ? 'not-allowed' : 'pointer',
                        border: '1px solid #1890ff',
                        backgroundColor: '#fff',
                        color: '#1890ff',
                        borderRadius: '4px',
                      }}
                    >
                      {testingId === endpoint.id ? '测试中...' : '测试'}
                    </button>
                    <button
                      onClick={() => handleEdit(endpoint)}
                      style={{
                        marginRight: '8px',
                        padding: '4px 12px',
                        cursor: 'pointer',
                        border: '1px solid #faad14',
                        backgroundColor: '#fff',
                        color: '#faad14',
                        borderRadius: '4px',
                      }}
                    >
                      编辑
                    </button>
                    <button
                      onClick={() => handleDelete(endpoint.id)}
                      style={{
                        padding: '4px 12px',
                        cursor: 'pointer',
                        border: '1px solid #ff4d4f',
                        backgroundColor: '#fff',
                        color: '#ff4d4f',
                        borderRadius: '4px',
                      }}
                    >
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* 编辑弹窗 */}
      {editModalVisible && (
        <EditModal
          endpoint={editingEndpoint}
          onSave={handleSave}
          onClose={() => {
            setEditModalVisible(false);
            setEditingEndpoint(undefined);
          }}
          toast={toast}
        />
      )}
    </div>
  );
};

export default TunnelEndpointsPage;
