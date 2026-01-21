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
    <div style={{ padding: '24px' }}>
      {/* 页面标题和操作栏 */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '24px'
      }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 600 }}>声音管理</h1>
          <p style={{ margin: '8px 0 0', color: '#666', fontSize: '14px' }}>
            管理复刻音色，用于 TTS 语音合成时选择自定义音色
          </p>
        </div>
        <button
          onClick={() => setShowUploadModal(true)}
          style={{
            padding: '8px 16px',
            backgroundColor: '#1890ff',
            color: '#fff',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <span style={{ fontSize: '16px' }}>+</span>
          添加音色
        </button>
      </div>

      {/* 状态统计 */}
      <div style={{
        display: 'flex',
        gap: '16px',
        marginBottom: '24px',
        flexWrap: 'wrap',
      }}>
        <StatCard label="总数" value={statusCounts.total} color="#1890ff" />
        <StatCard label="可用" value={statusCounts.active} color="#52c41a" />
        <StatCard label="处理中" value={statusCounts.pending} color="#faad14" />
        <StatCard label="失败" value={statusCounts.failed} color="#ff4d4f" />
      </div>

      {/* 音色列表 */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '48px', color: '#999' }}>
          加载中...
        </div>
      ) : voices.length === 0 ? (
        <div style={{
          textAlign: 'center',
          padding: '48px',
          color: '#999',
          backgroundColor: '#fafafa',
          borderRadius: '8px',
        }}>
          <div style={{ fontSize: '48px', marginBottom: '16px', opacity: 0.5 }}>
            &#x1F3A4;
          </div>
          <p>暂无音色，点击上方「添加音色」创建</p>
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
          gap: '16px',
        }}>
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
const StatCard: React.FC<{ label: string; value: number; color: string }> = ({
  label,
  value,
  color,
}) => (
  <div style={{
    padding: '12px 20px',
    backgroundColor: '#fff',
    borderRadius: '8px',
    border: '1px solid #f0f0f0',
    minWidth: '100px',
  }}>
    <div style={{ fontSize: '24px', fontWeight: 600, color }}>{value}</div>
    <div style={{ fontSize: '12px', color: '#999', marginTop: '4px' }}>{label}</div>
  </div>
);

export default VoiceManagePage;
