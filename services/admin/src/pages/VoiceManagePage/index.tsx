/**
 * 声音管理页面
 * 管理复刻音色，用于 TTS 语音合成
 */

import React, { useState, useEffect, useCallback } from 'react';
import { ApiClient } from '../../api/client';
import { VoiceClone, listVoices, deleteVoice } from '../../api/voiceApi';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmDialog';
import { VoiceCard } from './VoiceCard';
import { UploadVoiceModal } from './UploadVoiceModal';
import { RefreshCw, Plus, Mic, CheckCircle2, Clock, XCircle, AlertCircle } from 'lucide-react';

interface VoiceManagePageProps {
  client: ApiClient;
}

export const VoiceManagePage: React.FC<VoiceManagePageProps> = ({ client }) => {
  const [voices, setVoices] = useState<VoiceClone[]>([]);
  const [loading, setLoading] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();

  // 加载音色列表
  const loadVoices = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listVoices(client);
      setVoices(data);
    } catch (error) {
      console.error('加载音色列表失败:', error);
      toast.error('加载音色列表失败');
    } finally {
      setLoading(false);
    }
  }, [client, toast]);

  useEffect(() => {
    loadVoices();
  }, [loadVoices]);

  // 删除音色
  const handleDelete = async (voice: VoiceClone) => {
    const confirmed = await confirm({
      title: '删除音色',
      message: `确定要删除音色「${voice.name}」吗？此操作不可恢复。`,
      confirmText: '删除',
      confirmType: 'danger',
    });

    if (!confirmed) return;

    try {
      await deleteVoice(client, voice.id);
      toast.success('删除成功');
      loadVoices();
    } catch (error) {
      console.error('删除失败:', error);
      toast.error('删除失败');
    }
  };

  // 创建成功后刷新列表
  const handleCreateSuccess = () => {
    setShowUploadModal(false);
    loadVoices();
    toast.success('音色创建中，请稍候刷新查看状态');
  };

  // 状态统计
  const statusCounts = {
    total: voices.length,
    active: voices.filter(v => v.status === 'active').length,
    pending: voices.filter(v => v.status === 'pending').length,
    failed: voices.filter(v => v.status === 'failed').length,
  };

  return (
    <div className="space-y-4">
      {/* 页面标题和操作栏 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-md border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">声音管理</h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            管理复刻音色，用于 TTS 语音合成时选择自定义音色
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowUploadModal(true)}
            className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            添加音色
          </button>
          <button
            onClick={loadVoices}
            disabled={loading}
            className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white border border-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 状态统计 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="总音色" value={statusCounts.total} icon={Mic} color="text-primary" bg="bg-primary/5" />
        <StatCard label="可用" value={statusCounts.active} icon={CheckCircle2} color="text-emerald-500" bg="bg-emerald-50" />
        <StatCard label="处理中" value={statusCounts.pending} icon={Clock} color="text-amber-500" bg="bg-amber-50" />
        <StatCard label="失败" value={statusCounts.failed} icon={XCircle} color="text-rose-500" bg="bg-rose-50" />
      </div>

      {/* 音色列表 */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 space-y-3">
          <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin" />
          <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">加载中</p>
        </div>
      ) : voices.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-md border border-slate-200 border-dashed">
          <Mic className="text-slate-200 w-10 h-10 mb-3" />
          <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">暂无音色</p>
          <button
            onClick={() => setShowUploadModal(true)}
            className="mt-4 btn-primary flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            创建音色
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {voices.map(voice => (
            <VoiceCard
              key={voice.id}
              voice={voice}
              onDelete={() => handleDelete(voice)}
              onRefresh={loadVoices}
            />
          ))}
        </div>
      )}

      {/* 上传弹窗 */}
      {showUploadModal && (
        <UploadVoiceModal
          client={client}
          onClose={() => setShowUploadModal(false)}
          onSuccess={handleCreateSuccess}
        />
      )}
    </div>
  );
};

// 状态统计卡片
const StatCard: React.FC<{ label: string; value: number; icon: any; color: string; bg: string }> = ({
  label,
  value,
  icon: Icon,
  color,
  bg,
}) => (
  <div className="p-3 bg-white rounded-md border border-slate-200 flex items-center justify-between shadow-sm">
    <div>
      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{label}</p>
      <span className="text-xl font-black text-slate-900">{value}</span>
    </div>
    <div className={`w-8 h-8 rounded-full flex items-center justify-center ${bg} ${color}`}>
      <Icon className="w-4 h-4" />
    </div>
  </div>
);

export default VoiceManagePage;
