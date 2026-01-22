/**
 * 标签管理页面
 * 允许动态管理画风、故事类型等标签
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Tag,
  ApiClient,
  listTags,
  createTag,
  updateTag,
  deleteTag
} from '../src/core.ts';
import { useToastContext } from '../src/components/Toast';
import { useConfirm } from '../src/components/ConfirmDialog';
import {
  Plus,
  Trash2,
  Tag as TagIcon,
  RefreshCw,
  X,
  Palette,
  BookOpen,
  Heart,
  Lightbulb,
  User,
  MapPin,
  Edit2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface TagsPageProps {
  adminApi: ApiClient;
}

// 标签分类定义
const CATEGORIES = [
  { value: 'art_style', label: '画风偏好', icon: Palette, color: 'text-purple-500', bg: 'bg-purple-50' },
  { value: 'story_type', label: '故事类型', icon: BookOpen, color: 'text-blue-500', bg: 'bg-blue-50' },
  { value: 'emotion_tone', label: '情感色调', icon: Heart, color: 'text-rose-500', bg: 'bg-rose-50' },
  { value: 'edu_theme', label: '教育主题', icon: Lightbulb, color: 'text-amber-500', bg: 'bg-amber-50' },
  { value: 'character_type', label: '角色类型', icon: User, color: 'text-emerald-500', bg: 'bg-emerald-50' },
  { value: 'scene_setting', label: '场景设定', icon: MapPin, color: 'text-cyan-500', bg: 'bg-cyan-50' },
];

export function TagsPage({ adminApi }: TagsPageProps) {
  const toast = useToastContext();
  const confirm = useConfirm();
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('art_style');

  // 创建/编辑弹窗状态
  const [showModal, setShowModal] = useState(false);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [form, setForm] = useState({ name: '', category: 'art_style' });
  const [submitting, setSubmitting] = useState(false);

  const loadTags = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await listTags(adminApi);
      setTags(resp.tags || []);
    } catch (err) {
      console.error('加载标签失败:', err);
    } finally {
      setLoading(false);
    }
  }, [adminApi]);

  useEffect(() => {
    loadTags();
  }, [loadTags]);

  const handleSubmit = async () => {
    if (!form.name.trim()) return;
    setSubmitting(true);
    try {
      if (editingTag) {
        await updateTag(adminApi, editingTag.id, form);
      } else {
        await createTag(adminApi, form);
      }
      setShowModal(false);
      setEditingTag(null);
      setForm({ name: '', category: selectedCategory });
      await loadTags();
    } catch (err) {
      console.error('保存标签失败:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (tagId: number) => {
    const confirmed = await confirm({ message: '确定要删除这个标签吗？', confirmType: 'danger' });
    if (!confirmed) return;
    try {
      await deleteTag(adminApi, tagId);
      await loadTags();
    } catch (err) {
      console.error('删除标签失败:', err);
    }
  };

  const filteredTags = tags.filter(t => t.category === selectedCategory);

  return (
    <div className="space-y-4">
      {/* 顶部标题栏 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-md border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">标签管理</h2>
          <p className="text-xs text-slate-500 font-medium mt-1">配置绘本生成时可用的画风、类型等动态标签</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setEditingTag(null);
              setForm({ name: '', category: selectedCategory });
              setShowModal(true);
            }}
            className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            新建标签
          </button>
          <button
            onClick={loadTags}
            disabled={loading}
            className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white border border-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 分类切换 */}
      <div className="flex flex-wrap gap-2 pb-2">
        {CATEGORIES.map(cat => {
          const isActive = selectedCategory === cat.value;
          return (
            <button
              key={cat.value}
              onClick={() => setSelectedCategory(cat.value)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full border transition-all text-xs font-bold ${
                isActive
                  ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                  : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <cat.icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
              {cat.label}
              <span className={`ml-1 text-[10px] ${isActive ? 'text-slate-400' : 'text-slate-300'}`}>
                {tags.filter(t => t.category === cat.value).length}
              </span>
            </button>
          );
        })}
      </div>

      {/* 标签列表 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
        {loading && tags.length === 0 ? (
          <div className="col-span-full py-20 flex flex-col items-center">
            <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin" />
            <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-3">加载标签库</p>
          </div>
        ) : filteredTags.length === 0 ? (
          <div className="col-span-full py-20 bg-white rounded-md border border-slate-200 border-dashed flex flex-col items-center">
            <TagIcon className="w-10 h-10 text-slate-200 mb-3" />
            <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">暂无标签</p>
          </div>
        ) : (
          filteredTags.map(tag => (
            <motion.div
              key={tag.id}
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="group relative bg-white p-3 rounded-md border border-slate-200 hover:border-primary/40 hover:shadow-md transition-all flex items-center justify-between"
            >
              <span className="text-sm font-bold text-slate-700 truncate pr-2">{tag.name}</span>
              
              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity absolute right-2 bg-white/90 backdrop-blur-sm pl-2">
                <button
                  onClick={() => {
                    setEditingTag(tag);
                    setForm({ name: tag.name, category: tag.category });
                    setShowModal(true);
                  }}
                  className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/5 rounded transition-colors"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleDelete(tag.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          ))
        )}
      </div>

      {/* 弹窗 */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => !submitting && setShowModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-lg shadow-2xl w-full max-w-sm overflow-hidden border border-slate-200"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <h3 className="text-base font-bold text-slate-900">{editingTag ? '编辑标签' : '新建标签'}</h3>
                <button onClick={() => setShowModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">分类</label>
                  <select
                    value={form.category}
                    onChange={e => setForm(prev => ({ ...prev, category: e.target.value }))}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-md text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                  >
                    {CATEGORIES.map(cat => (
                      <option key={cat.value} value={cat.value}>{cat.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">标签名称</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="如：勇敢、水彩风、睡前故事"
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-md text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    autoFocus
                  />
                </div>
              </div>

              <div className="p-4 border-t border-slate-100 flex justify-end gap-2 bg-slate-50/50">
                <button
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-white hover:shadow-sm border border-transparent hover:border-slate-200 rounded-md transition-all"
                >
                  取消
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={submitting || !form.name.trim()}
                  className="btn-primary px-4 py-2 text-xs flex items-center gap-2"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  {editingTag ? '保存修改' : '立即创建'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
