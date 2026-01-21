/**
 * 角色形象库管理页面
 * 展示角色列表、创建新角色、生成角色参考图
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  CharacterProfile,
  ApiClient,
  listCharacters,
  createCharacter,
  deleteCharacter,
  generateCharacter,
  suggestCharacters,
  optimizeCharacterPrompt,
  SuggestedCharacter,
  Tag,
  listTags,
  exportCharacter,
  exportCharacters,
  importCharacters
} from '../src/core.ts';
import { useToastContext } from '../src/components/Toast';
import { useConfirm } from '../src/components/ConfirmDialog';
import {
  RefreshCw,
  Plus,
  Trash2,
  Users,
  Sparkles,
  User,
  Palette,
  Wand2,
  X,
  Check,
  AlertCircle,
  Tag as TagIcon,
  Download,
  Upload,
  CheckSquare,
  Square,
  Maximize2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface CharactersPageProps {
  adminApi: ApiClient;
}

const characterTypeOptions: { value: string; label: string }[] = [
  { value: 'animal', label: '动物' },
  { value: 'human', label: '小朋友' },
  { value: 'fantasy', label: '奇幻' },
  { value: 'robot', label: '机器人' },
];

export function CharactersPage({ adminApi }: CharactersPageProps) {
  const toast = useToastContext();
  const confirm = useConfirm();
  const [characters, setCharacters] = useState<CharacterProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [selectedCharForView, setSelectedCharForView] = useState<CharacterProfile | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 新建角色相关状态
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createForm, setCreateForm] = useState<{
    name: string;
    description: string;
    art_style: string;
    tag_ids: number[];
  }>({
    name: '',
    description: '',
    art_style: '',
    tag_ids: [],
  });

  // AI 推荐相关状态
  const [showSuggestModal, setShowSuggestModal] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestedList, setSuggestedList] = useState<SuggestedCharacter[]>([]);
  const [selectedSuggestion, setSelectedSuggestion] = useState<SuggestedCharacter | null>(null);
  const [generatingFromSuggestion, setGeneratingFromSuggestion] = useState(false);
  const [suggestForm, setSuggestForm] = useState<{
    theme: string;
    character_type: string;
    art_style: string;
    count: number;
  }>({
    theme: '',
    character_type: '',
    art_style: '',
    count: 3,
  });

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === characters.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(characters.map(c => c.id));
    }
  };

  const handleExport = async () => {
    if (selectedIds.length === 0) return;
    setExporting(true);
    try {
      let blob: Blob;
      let filename = 'magic_characters_export.zip';
      
      if (selectedIds.length === 1) {
        const char = characters.find(c => c.id === selectedIds[0]);
        blob = await exportCharacter(adminApi, selectedIds[0]);
        filename = `character_${char?.name || selectedIds[0]}.zip`;
      } else {
        blob = await exportCharacters(adminApi, selectedIds);
      }

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('导出失败:', error);
      toast.addToast('error', '导出失败');
    } finally {
      setExporting(false);
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    try {
      const resp = await importCharacters(adminApi, file);
      toast.addToast('success', resp.message);
      loadCharacters();
    } catch (error) {
      console.error('导入失败:', error);
      toast.addToast('error', '导入失败');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };
// ...

  const artStyleTags = availableTags.filter(t => t.category === 'art_style');
  const characterTypeTags = availableTags.filter(t => t.category === 'character_type');

  // 加载标签
  const loadTags = useCallback(async () => {
    try {
      const resp = await listTags(adminApi);
      setAvailableTags(resp.tags || []);
      // 设置默认画风
      const defaultArtStyle = resp.tags.find(t => t.category === 'art_style');
      if (defaultArtStyle) {
        setCreateForm(prev => ({ ...prev, art_style: defaultArtStyle.name, tag_ids: [defaultArtStyle.id] }));
        setSuggestForm(prev => ({ ...prev, art_style: defaultArtStyle.name }));
      }
    } catch (err) {
      console.error('加载标签失败:', err);
    }
  }, [adminApi]);

  // 加载角色列表
  const loadCharacters = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await listCharacters(adminApi, { page: 1, page_size: 100 });
      setCharacters(resp.characters || []);
      setTotal(resp.total);
    } catch (err) {
      console.error('加载角色列表失败:', err);
    } finally {
      setLoading(false);
    }
  }, [adminApi]);

  // 初始加载
  useEffect(() => {
    loadTags();
    loadCharacters();
  }, [loadTags, loadCharacters]);

  // 生成角色参考图
  const handleGenerateCharacter = async () => {
    if (!createForm.name.trim() || !createForm.description.trim()) {
      setCreateError('请填写角色名称和描述');
      return;
    }

    setCreating(true);
    setCreateError('');
    try {
      await generateCharacter(adminApi, {
        name: createForm.name.trim(),
        description: createForm.description.trim(),
        art_style: createForm.art_style,
        tag_ids: createForm.tag_ids
      });
      setShowCreateModal(false);
      const defaultArtStyle = artStyleTags[0];
      setCreateForm({ 
        name: '', 
        description: '', 
        art_style: defaultArtStyle?.name || '',
        tag_ids: defaultArtStyle ? [defaultArtStyle.id] : []
      });
      await loadCharacters();
    } catch (err: any) {
      console.error('生成角色失败:', err);
      setCreateError(err.message || '生成失败，请重试');
    } finally {
      setCreating(false);
    }
  };

  // AI 优化角色描述
  const handleOptimizePrompt = async () => {
    if (!createForm.name.trim()) {
      setCreateError('请填写角色名称');
      return;
    }

    setOptimizing(true);
    setCreateError('');
    try {
      const resp = await optimizeCharacterPrompt(adminApi, {
        name: createForm.name.trim(),
        description: createForm.description.trim()
      });
      setCreateForm(prev => ({
        ...prev,
        description: resp.optimized_description
      }));
    } catch (err: any) {
      console.error('优化描述失败:', err);
      setCreateError(err.message || '优化失败，请重试');
    } finally {
      setOptimizing(false);
    }
  };

  // 推测主题角色
  const handleSuggestCharacters = async () => {
    if (!suggestForm.theme.trim()) {
      return;
    }

    setSuggesting(true);
    setSuggestedList([]);
    try {
      const resp = await suggestCharacters(adminApi, {
        theme: suggestForm.theme.trim(),
        character_type: suggestForm.character_type || undefined,
        art_style: suggestForm.art_style,
        count: suggestForm.count
      });
      setSuggestedList(resp.characters || []);
    } catch (err) {
      console.error('推测角色失败:', err);
    } finally {
      setSuggesting(false);
    }
  };

  // 从推荐生成角色
  const handleGenerateFromSuggestion = async (suggestion: SuggestedCharacter) => {
    setSelectedSuggestion(suggestion);
    setGeneratingFromSuggestion(true);
    try {
      // 查找当前选中的画风标签 ID
      const selectedStyleTag = artStyleTags.find(t => t.name === suggestForm.art_style);
      
      await generateCharacter(adminApi, {
        name: suggestion.name,
        description: suggestion.description,
        art_style: suggestForm.art_style,
        tag_ids: selectedStyleTag ? [selectedStyleTag.id] : []
      });
      // 从列表中移除已生成的
      setSuggestedList(prev => prev.filter(s => s.name !== suggestion.name));
      await loadCharacters();
    } catch (err) {
      console.error('生成角色失败:', err);
    } finally {
      setGeneratingFromSuggestion(false);
      setSelectedSuggestion(null);
    }
  };

  // 删除角色
  const handleDelete = async (charId: number) => {
    const confirmed = await confirm({ message: '确定要删除这个角色吗？', confirmType: 'danger' });
    if (!confirmed) return;
    try {
      await deleteCharacter(adminApi, charId);
      await loadCharacters();
    } catch (err) {
      console.error('删除角色失败:', err);
    }
  };

  return (
    <div className="space-y-3 md:space-y-4">
      {/* 顶部标题栏 */}
      <div className="flex justify-between items-center bg-white p-3 md:px-4 md:py-3 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-4">
          <div>
            <h2 className="text-lg md:text-xl font-black text-slate-900 tracking-tight">角色形象库</h2>
            <p className="hidden md:block text-xs text-slate-500 font-medium">
              管理可复用的故事角色，保持绘本角色一致性
            </p>
          </div>
          {characters.length > 0 && (
            <button
              onClick={toggleSelectAll}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 rounded-lg transition-colors border border-slate-100"
            >
              {selectedIds.length === characters.length ? (
                <CheckSquare className="w-3.5 h-3.5 text-primary" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
              {selectedIds.length === characters.length ? '取消全选' : '全选'}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <button
              onClick={handleExport}
              disabled={exporting}
              className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs text-primary bg-primary/5 border-primary/10"
            >
              <Download className={`w-3.5 h-3.5 ${exporting ? 'animate-pulse' : ''}`} />
              导出 ({selectedIds.length})
            </button>
          )}
          <button
            onClick={handleImportClick}
            disabled={importing}
            className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-600 border-slate-200"
          >
            <Upload className={`w-3.5 h-3.5 ${importing ? 'animate-pulse' : ''}`} />
            导入
          </button>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            accept=".zip" 
            className="hidden" 
          />
          <button
            onClick={() => setShowSuggestModal(true)}
            className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">AI 推荐</span>
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            新建角色
          </button>
          <button
            onClick={loadCharacters}
            disabled={loading}
            className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
        <div className="p-3 bg-white rounded-xl border border-slate-200">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" />
            <span className="text-xl font-black text-slate-900">{total}</span>
          </div>
          <p className="text-[10px] font-bold text-slate-500 mt-1">全部角色</p>
        </div>
        {artStyleTags.slice(0, 3).map(style => {
          // 统计逻辑：优先匹配 tags 关系，如果没有 tags 则匹配 art_style 字符串（兼容旧数据）
          const count = characters.filter(c => 
            c.tags?.some(t => t.id === style.id) || 
            (!c.tags?.length && c.art_style === style.name)
          ).length;
          return (
            <div key={style.id} className="p-3 bg-white rounded-xl border border-slate-200">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-slate-400" />
                <span className="text-xl font-black text-slate-900">{count}</span>
              </div>
              <p className="text-[10px] font-bold text-slate-500 mt-1">{style.name}</p>
            </div>
          );
        })}
      </div>

      {/* 角色卡片网格 */}
      {loading && characters.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 md:py-16 space-y-3">
          <div className="w-10 h-10 md:w-12 md:h-12 bg-primary/5 rounded-xl flex items-center justify-center animate-pulse border border-primary/10">
            <Users className="text-primary w-5 h-5 md:w-6 md:h-6" />
          </div>
          <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">加载中</p>
        </div>
      ) : characters.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center justify-center py-12 md:py-16 bg-white rounded-xl border border-slate-200 border-dashed"
        >
          <div className="w-12 h-12 bg-slate-50 rounded-lg flex items-center justify-center mb-3 border border-slate-100">
            <Users className="text-slate-300 w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-1">暂无角色</h3>
          <p className="text-slate-500 text-xs mb-4">点击"新建角色"创建第一个角色形象</p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="btn-primary flex items-center gap-1.5 px-4 py-2 text-sm"
          >
            <Sparkles className="w-4 h-4" />
            生成角色
          </button>
        </motion.div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 md:gap-4">
          <AnimatePresence mode="popLayout">
            {characters.map((char, index) => {
              const isSelected = selectedIds.includes(char.id);
              return (
                <motion.div
                  key={char.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.02 }}
                  className={`magic-card group overflow-hidden relative transition-all cursor-pointer ${isSelected ? 'ring-2 ring-primary ring-inset bg-primary/5 border-primary/20' : ''}`}
                  onClick={() => setSelectedCharForView(char)}
                >
                  {/* 多选框 */}
                  <div 
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelect(char.id);
                    }}
                    className="absolute top-2 left-2 z-10 p-1 cursor-pointer"
                  >
                    {isSelected ? (
                      <CheckSquare className="w-5 h-5 text-primary bg-white rounded shadow-sm" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                    )}
                  </div>

                  {/* 角色图片 */}
                  <div className="aspect-square bg-gradient-to-br from-slate-50 to-slate-100 relative overflow-hidden">
                  {char.image_url ? (
                    <img
                      src={char.image_url}
                      alt={char.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <User className="w-12 h-12 text-slate-300" />
                    </div>
                  )}
                  {/* 查看详情指示 */}
                  <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                    <div className="bg-white/90 backdrop-blur-sm p-2 rounded-full shadow-lg transform scale-90 group-hover:scale-100 transition-transform">
                      <Maximize2 className="w-5 h-5 text-primary" />
                    </div>
                  </div>
                  {/* 删除按钮 */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(char.id);
                    }}
                    className="absolute top-2 right-2 p-1.5 bg-white/90 backdrop-blur-sm rounded-lg opacity-0 group-hover:opacity-100 transition-opacity hover:bg-rose-50 text-rose-500 border border-rose-100"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {/* 角色信息 */}
                <div className="p-3">
                  <h3 className="text-sm font-black text-slate-900 truncate">{char.name}</h3>
                  <p className="text-[10px] text-slate-500 line-clamp-2 mt-1 leading-relaxed">
                    {char.description || '暂无描述'}
                  </p>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {char.tags?.map(tag => (
                      <span key={tag.id} className="inline-block px-1.5 py-0.5 bg-primary/5 text-primary text-[9px] font-bold rounded border border-primary/10">
                        {tag.name}
                      </span>
                    ))}
                    {!char.tags && char.art_style && (
                      <span className="inline-block px-1.5 py-0.5 bg-primary/5 text-primary text-[9px] font-bold rounded border border-primary/10">
                        {char.art_style}
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* 创建角色弹窗 */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => !creating && setShowCreateModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-lg font-black text-slate-900">新建角色</h3>
                <button
                  onClick={() => setShowCreateModal(false)}
                  disabled={creating}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-4">
                {/* 角色名称 */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">角色名称 *</label>
                  <input
                    type="text"
                    value={createForm.name}
                    onChange={(e) => setCreateForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="如：小兔子乐乐"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    disabled={creating}
                  />
                </div>

                {/* 角色描述 */}
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="block text-xs font-bold text-slate-700">角色描述 *</label>
                    <button
                      type="button"
                      onClick={handleOptimizePrompt}
                      disabled={optimizing || creating || !createForm.name.trim()}
                      className="flex items-center gap-1 text-[10px] font-bold text-primary hover:text-primary/80 disabled:text-slate-400 transition-colors"
                    >
                      {optimizing ? (
                        <>
                          <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                          优化中...
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-2.5 h-2.5" />
                          AI 优化描述
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    value={createForm.description}
                    onChange={(e) => setCreateForm(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="详细描述角色外貌特征、性格特点等，用于生成参考图..."
                    rows={4}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
                    disabled={creating || optimizing}
                  />
                </div>

                {/* 画风选择 */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">画风标签</label>
                  <div className="grid grid-cols-3 gap-2">
                    {artStyleTags.map((tag) => (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => {
                          setCreateForm(prev => {
                            const isSelected = prev.tag_ids.includes(tag.id);
                            const newTagIds = isSelected 
                              ? prev.tag_ids.filter(id => id !== tag.id)
                              : [...prev.tag_ids, tag.id];
                            return { ...prev, tag_ids: newTagIds, art_style: tag.name };
                          });
                        }}
                        disabled={creating}
                        className={`px-2 py-1.5 text-xs font-medium rounded-lg border transition-all ${
                          createForm.tag_ids.includes(tag.id)
                            ? 'border-primary bg-primary/5 text-primary'
                            : 'border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {tag.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 错误提示 */}
                {createError && (
                  <div className="flex items-center gap-2 p-2.5 bg-rose-50 rounded-lg border border-rose-100">
                    <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                    <p className="text-xs text-rose-600 font-medium">{createError}</p>
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-slate-100 flex justify-end gap-2">
                <button
                  onClick={() => setShowCreateModal(false)}
                  disabled={creating}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleGenerateCharacter}
                  disabled={creating}
                  className="btn-primary px-4 py-2 text-sm flex items-center gap-2"
                >
                  {creating ? (
                    <>
                      <Sparkles className="w-4 h-4 animate-pulse" />
                      生成中...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      AI 生成
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI 推荐角色弹窗 */}
      <AnimatePresence>
        {showSuggestModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => !suggesting && !generatingFromSuggestion && setShowSuggestModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden max-h-[80vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-100 flex items-center justify-between shrink-0">
                <h3 className="text-lg font-black text-slate-900">AI 角色推荐</h3>
                <button
                  onClick={() => setShowSuggestModal(false)}
                  disabled={suggesting || generatingFromSuggestion}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-4 overflow-y-auto flex-1">
                {/* 主题输入 */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">故事主题 *</label>
                  <input
                    type="text"
                    value={suggestForm.theme}
                    onChange={(e) => setSuggestForm(prev => ({ ...prev, theme: e.target.value }))}
                    placeholder="如：勇敢的小狐狸探险记"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    disabled={suggesting}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {/* 角色类型 */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">角色类型</label>
                    <select
                      value={suggestForm.character_type}
                      onChange={(e) => setSuggestForm(prev => ({ ...prev, character_type: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                      disabled={suggesting}
                    >
                      <option value="">不限</option>
                      {characterTypeOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>

                  {/* 画风 */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">画风</label>
                    <select
                      value={suggestForm.art_style}
                      onChange={(e) => setSuggestForm(prev => ({ ...prev, art_style: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                      disabled={suggesting}
                    >
                      <option value="">不限</option>
                      {artStyleTags.map((tag) => (
                        <option key={tag.id} value={tag.name}>{tag.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 推荐按钮 */}
                <button
                  onClick={handleSuggestCharacters}
                  disabled={suggesting || !suggestForm.theme.trim()}
                  className="w-full btn-primary py-2.5 text-sm flex items-center justify-center gap-2"
                >
                  {suggesting ? (
                    <>
                      <Sparkles className="w-4 h-4 animate-pulse" />
                      AI 思考中...
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4" />
                      推荐角色
                    </>
                  )}
                </button>

                {/* 推荐结果 */}
                {suggestedList.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <p className="text-xs font-bold text-slate-500">
                      推荐角色（点击生成参考图）
                    </p>
                    {suggestedList.map((suggestion, idx) => (
                      <motion.div
                        key={idx}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.05 }}
                        className="p-3 bg-slate-50 rounded-xl border border-slate-100 hover:border-primary/30 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <h4 className="text-sm font-black text-slate-900">{suggestion.name}</h4>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                              {suggestion.description}
                            </p>
                          </div>
                          <button
                            onClick={() => handleGenerateFromSuggestion(suggestion)}
                            disabled={generatingFromSuggestion}
                            className="shrink-0 p-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
                          >
                            {selectedSuggestion?.name === suggestion.name && generatingFromSuggestion ? (
                              <Sparkles className="w-4 h-4 animate-pulse" />
                            ) : (
                              <Sparkles className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-slate-100 shrink-0">
                <button
                  onClick={() => setShowSuggestModal(false)}
                  disabled={suggesting || generatingFromSuggestion}
                  className="w-full px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  关闭
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 角色详情弹窗 */}
      <AnimatePresence>
        {selectedCharForView && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4"
            onClick={() => setSelectedCharForView(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col md:flex-row max-h-[90vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* 左侧/顶部：图片展示 */}
              <div className="w-full md:w-1/2 aspect-square md:aspect-auto relative bg-slate-50">
                {selectedCharForView.image_url ? (
                  <img
                    src={selectedCharForView.image_url}
                    alt={selectedCharForView.name}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <User className="w-24 h-24 text-slate-200" />
                  </div>
                )}
                <button
                  onClick={() => setSelectedCharForView(null)}
                  className="absolute top-4 left-4 p-2 bg-white/80 backdrop-blur-sm rounded-full text-slate-600 hover:bg-white transition-colors md:hidden"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 右侧：角色内容 */}
              <div className="flex-1 p-6 md:p-8 overflow-y-auto flex flex-col">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="text-2xl font-black text-slate-900 leading-tight">
                      {selectedCharForView.name}
                    </h3>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {selectedCharForView.tags?.map(tag => (
                        <span key={tag.id} className="px-2 py-1 bg-primary/10 text-primary text-xs font-bold rounded-lg border border-primary/10">
                          {tag.name}
                        </span>
                      ))}
                      {!selectedCharForView.tags && selectedCharForView.art_style && (
                        <span className="px-2 py-1 bg-primary/10 text-primary text-xs font-bold rounded-lg border border-primary/10">
                          {selectedCharForView.art_style}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedCharForView(null)}
                    className="hidden md:flex p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>

                <div className="space-y-6">
                  <div>
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">角色描述</h4>
                    <p className="text-slate-600 text-sm leading-relaxed whitespace-pre-wrap">
                      {selectedCharForView.description || '暂无详细描述'}
                    </p>
                  </div>

                  {selectedCharForView.traits && (
                    <div>
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">角色特征</h4>
                      <p className="text-slate-600 text-sm leading-relaxed">
                        {selectedCharForView.traits}
                      </p>
                    </div>
                  )}

                  <div className="pt-4 border-t border-slate-100 mt-auto">
                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-medium">
                      <span>创建于 {new Date(selectedCharForView.created_at).toLocaleDateString()}</span>
                      <span>ID: {selectedCharForView.id}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-8 flex gap-3">
                  <button
                    onClick={() => {
                      handleDelete(selectedCharForView.id);
                      setSelectedCharForView(null);
                    }}
                    className="flex-1 py-3 px-4 border border-rose-100 text-rose-500 font-bold text-sm rounded-xl hover:bg-rose-50 transition-colors flex items-center justify-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    删除角色
                  </button>
                  <button
                    onClick={() => setSelectedCharForView(null)}
                    className="flex-[2] py-3 px-4 bg-slate-900 text-white font-bold text-sm rounded-xl hover:bg-slate-800 transition-colors"
                  >
                    返回列表
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

