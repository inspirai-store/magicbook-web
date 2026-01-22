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
import { Network, Plus, RefreshCw, Trash2, Edit2, Zap, CheckCircle2, XCircle, Power, Globe, MapPin } from 'lucide-react';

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
      className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <h3 className="text-base font-bold text-slate-900">{endpoint ? '编辑隧道节点' : '添加隧道节点'}</h3>
        </div>
        
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">名称 *</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
              placeholder="例如: 香港节点"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">地址 *</label>
            <input
              type="text"
              value={formData.endpoint}
              onChange={(e) => setFormData({ ...formData, endpoint: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-mono"
              placeholder="例如: https://tunnel.example.com"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              API Key {endpoint ? '(留空保持不变)' : '*'}
            </label>
            <input
              type="password"
              value={formData.api_key}
              onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-mono"
              placeholder="隧道认证密钥"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">区域</label>
              <input
                type="text"
                value={formData.region}
                onChange={(e) => setFormData({ ...formData, region: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                placeholder="例如: 香港、日本"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">优先级</label>
              <input
                type="number"
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value) || 0 })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                placeholder="0"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="isEnabled"
              checked={formData.is_enabled}
              onChange={(e) => setFormData({ ...formData, is_enabled: e.target.checked })}
              className="rounded border-slate-300 text-primary focus:ring-primary/20"
            />
            <label htmlFor="isEnabled" className="text-sm font-medium text-slate-700 cursor-pointer">启用此节点</label>
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 border border-slate-200 rounded-md transition-all"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary px-4 py-2 text-xs disabled:opacity-50"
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
    <div className="space-y-4">
      {/* 顶部标题栏 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-md border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">隧道节点管理</h2>
          <p className="text-xs text-slate-500 font-medium mt-1">管理 API 请求的转发节点，确保网络连通性</p>
        </div>
        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 mr-2">
              <button
                onClick={() => handleBatchUpdate(true)}
                className="px-3 py-1.5 bg-emerald-50 text-emerald-600 border border-emerald-100 rounded-md text-xs font-bold hover:bg-emerald-100 transition-colors"
              >
                批量启用
              </button>
              <button
                onClick={() => handleBatchUpdate(false)}
                className="px-3 py-1.5 bg-rose-50 text-rose-600 border border-rose-100 rounded-md text-xs font-bold hover:bg-rose-100 transition-colors"
              >
                批量禁用
              </button>
            </div>
          )}
          <button
            onClick={handleAdd}
            className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            添加节点
          </button>
          <button
            onClick={loadEndpoints}
            disabled={loading}
            className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white border border-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 节点列表 */}
      <div className="bg-white rounded-md border border-slate-200 shadow-sm overflow-hidden">
        {loading && endpoints.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin" />
            <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-3">加载中</p>
          </div>
        ) : endpoints.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Network className="text-slate-200 w-10 h-10 mb-3" />
            <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">暂无隧道节点</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {/* 表头 */}
            <div className="bg-slate-50 flex items-center px-4 py-3 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <div className="w-10 flex-shrink-0">
                <input
                  type="checkbox"
                  checked={selectedIds.length === endpoints.length && endpoints.length > 0}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                  className="rounded border-slate-300 text-primary focus:ring-primary/20"
                />
              </div>
              <div className="flex-1">节点名称</div>
              <div className="w-48 hidden md:block">地址</div>
              <div className="w-24 text-center">区域</div>
              <div className="w-20 text-center">状态</div>
              <div className="w-20 text-center">健康</div>
              <div className="w-32 hidden md:block text-right">最后检查</div>
              <div className="w-40 text-right">操作</div>
            </div>

            {/* 列表项 */}
            {endpoints.map((endpoint) => (
              <div key={endpoint.id} className="flex items-center px-4 py-3 hover:bg-slate-50 transition-colors">
                <div className="w-10 flex-shrink-0">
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
                    className="rounded border-slate-300 text-primary focus:ring-primary/20"
                  />
                </div>
                <div className="flex-1 min-w-0 pr-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{endpoint.name}</span>
                    <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded border border-slate-200">
                      P{endpoint.priority}
                    </span>
                  </div>
                </div>
                <div className="w-48 hidden md:block text-xs font-mono text-slate-500 truncate pr-4" title={endpoint.endpoint}>
                  {endpoint.endpoint}
                </div>
                <div className="w-24 text-center">
                  <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2 py-1 rounded-full">
                    {endpoint.region || '-'}
                  </span>
                </div>
                <div className="w-20 text-center">
                  <span
                    className={`text-[10px] font-bold px-2 py-1 rounded-full ${
                      endpoint.is_enabled 
                        ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' 
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                    }`}
                  >
                    {endpoint.is_enabled ? '启用' : '禁用'}
                  </span>
                </div>
                <div className="w-20 text-center flex justify-center">
                  {endpoint.is_healthy ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-500" title={endpoint.last_check_error} />
                  )}
                </div>
                <div className="w-32 hidden md:block text-right text-xs text-slate-400 font-mono">
                  {endpoint.last_check_at ? new Date(endpoint.last_check_at).toLocaleTimeString() : '-'}
                </div>
                <div className="w-40 text-right flex justify-end gap-1">
                  <button
                    onClick={() => handleTest(endpoint.id)}
                    disabled={testingId === endpoint.id}
                    className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-md transition-colors"
                    title="测试"
                  >
                    <Zap className={`w-3.5 h-3.5 ${testingId === endpoint.id ? 'animate-pulse text-primary' : ''}`} />
                  </button>
                  <button
                    onClick={() => handleEdit(endpoint)}
                    className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-md transition-colors"
                    title="编辑"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(endpoint.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                    title="删除"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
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
