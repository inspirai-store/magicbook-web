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
    <div className="space-y-4">
      {/* 顶部标题栏 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-md border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">角色形象库</h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            管理可复用的故事角色，保持绘本角色一致性
          </p>
        </div>
        <div className="flex items-center gap-2">
           {characters.length > 0 && (
            <button
              onClick={toggleSelectAll}
              className={`btn-ghost text-xs border border-slate-200 bg-white ${selectedIds.length === characters.length ? 'bg-slate-100 text-slate-900' : ''}`}
            >
              <div className={`w-3.5 h-3.5 rounded border flex items-center justify-center mr-1.5 transition-colors ${selectedIds.length === characters.length ? 'bg-primary border-primary' : 'border-slate-300 bg-white'}`}>
                {selectedIds.length === characters.length && <Check className="w-2.5 h-2.5 text-white" />}
              </div>
              {selectedIds.length === characters.length ? '取消全选' : '全选'}
            </button>
          )}

          <div className="w-px h-6 bg-slate-200 mx-1 hidden md:block" />

          <button
            onClick={handleImportClick}
            disabled={importing}
            className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white border border-slate-200"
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
            className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white border border-slate-200"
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
            className="btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white border border-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

       {/* 批量操作栏 */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="sticky top-4 z-20 flex items-center justify-between bg-slate-900 text-white p-3 rounded-md shadow-xl shadow-slate-900/10"
          >
            <div className="flex items-center gap-3">
              <span className="bg-white/10 px-2 py-1 rounded text-xs font-bold text-white/90">
                已选 {selectedIds.length} 项
              </span>
              <div className="h-4 w-px bg-white/20" />
              <span className="text-xs text-slate-400">批量操作:</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleExport}
                disabled={exporting}
                className="px-3 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                导出
              </button>
              
              <div className="h-4 w-px bg-white/20 mx-1" />

              <button
                onClick={async () => {
                  const confirmed = await confirm({ message: `确定要删除选中的 ${selectedIds.length} 个角色吗？`, confirmType: 'danger' });
                  if (!confirmed) return;
                  // 简单的批量删除实现
                  try {
                    await Promise.all(selectedIds.map(id => deleteCharacter(adminApi, id)));
                    setSelectedIds([]);
                    await loadCharacters();
                  } catch (e) {
                    console.error(e);
                    toast.addToast('error', '批量删除失败');
                  }
                }}
                className="px-3 py-1.5 rounded text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white transition-colors flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                删除
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3 bg-white rounded-md border border-slate-200 flex items-center justify-between shadow-sm">
          <div>
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">全部角色</p>
            <span className="text-xl font-black text-slate-900">{total}</span>
          </div>
          <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center">
            <Users className="w-4 h-4 text-slate-400" />
          </div>
        </div>
        {artStyleTags.slice(0, 3).map(style => {
          const count = characters.filter(c => 
            c.tags?.some(t => t.id === style.id) || 
            (!c.tags?.length && c.art_style === style.name)
          ).length;
          return (
            <div key={style.id} className="p-3 bg-white rounded-md border border-slate-200 flex items-center justify-between shadow-sm">
              <div>
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider truncate">{style.name}</p>
                <span className="text-xl font-black text-slate-900">{count}</span>
              </div>
              <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center">
                <Palette className="w-4 h-4 text-slate-400" />
              </div>
            </div>
          );
        })}
      </div>

      {/* 角色卡片网格 */}
      {loading && characters.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 space-y-3">
          <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin" />
          <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">加载角色库</p>
        </div>
      ) : characters.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center justify-center py-20 bg-white rounded-md border border-slate-200 border-dashed"
        >
          <div className="w-12 h-12 bg-slate-50 rounded-lg flex items-center justify-center mb-3 border border-slate-100">
            <Users className="text-slate-300 w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-1">暂无角色</h3>
          <p className="text-slate-500 text-xs mb-4">点击"新建角色"创建第一个角色形象</p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="btn-primary flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <Sparkles className="w-3.5 h-3.5" />
            生成角色
          </button>
        </motion.div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          <AnimatePresence mode="popLayout">
            {characters.map((char, index) => {
              const isSelected = selectedIds.includes(char.id);
              return (
                <motion.div
                  key={char.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.02 }}
                  className={`group relative flex flex-col bg-white rounded-md border transition-all duration-200 overflow-hidden cursor-pointer ${
                    isSelected 
                      ? 'border-primary ring-1 ring-primary shadow-md z-10' 
                      : 'border-slate-200 hover:border-slate-300 hover:shadow-lg hover:-translate-y-1'
                  }`}
                  onClick={() => setSelectedCharForView(char)}
                >
                  {/* 多选框 */}
                  <div 
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelect(char.id);
                    }}
                    className={`absolute top-2 right-2 z-20 w-5 h-5 rounded border shadow-sm flex items-center justify-center cursor-pointer transition-all ${
                      isSelected 
                        ? 'bg-primary border-primary opacity-100' 
                        : 'bg-white/90 border-slate-300 opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                  </div>

                  {/* 角色图片 (1:1 Aspect Ratio) */}
                  <div className="relative aspect-square bg-slate-50 border-b border-slate-100 overflow-hidden">
                    {char.image_url ? (
                      <img
                        src={char.image_url}
                        alt={char.name}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <User className="w-12 h-12 text-slate-200" />
                      </div>
                    )}
                    
                    {/* View Overlay */}
                    <div className="absolute inset-0 bg-black/10 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                       <div className="bg-white/90 backdrop-blur-sm px-2 py-1 rounded-full text-[10px] font-bold text-slate-700 shadow-sm transform scale-90 group-hover:scale-100 transition-transform">
                        查看详情
                       </div>
                    </div>
                  </div>

                  {/* 角色信息 */}
                  <div className="p-2.5 flex flex-col flex-1">
                    <h3 className="text-sm font-bold text-slate-900 truncate mb-1 group-hover:text-primary transition-colors">
                      {char.name}
                    </h3>
                    
                    <div className="flex flex-wrap gap-1 mb-2 mt-auto">
                      {char.tags?.slice(0, 2).map(tag => (
                        <span key={tag.id} className="inline-block px-1.5 py-0.5 bg-slate-50 text-slate-500 text-[9px] font-medium rounded border border-slate-100">
                          {tag.name}
                        </span>
                      ))}
                      {!char.tags?.length && char.art_style && (
                        <span className="inline-block px-1.5 py-0.5 bg-slate-50 text-slate-500 text-[9px] font-medium rounded border border-slate-100">
                          {char.art_style}
                        </span>
                      )}
                    </div>
                    
                    <div className="pt-2 border-t border-slate-50 flex items-center justify-between text-[10px] text-slate-400">
                      <span>ID: {char.id}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(char.id);
                        }}
                        className="p-1 hover:bg-rose-50 hover:text-rose-500 rounded transition-colors"
                        title="删除"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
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
              className="bg-white rounded-lg shadow-2xl w-full max-w-md overflow-hidden border border-slate-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <h3 className="text-base font-bold text-slate-900">新建角色</h3>
                <button
                  onClick={() => setShowCreateModal(false)}
                  disabled={creating}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {/* 角色名称 */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">角色名称 <span className="text-rose-500">*</span></label>
                  <input
                    type="text"
                    value={createForm.name}
                    onChange={(e) => setCreateForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="如：小兔子乐乐"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    disabled={creating}
                  />
                </div>

                {/* 角色描述 */}
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">角色描述 <span className="text-rose-500">*</span></label>
                    <button
                      type="button"
                      onClick={handleOptimizePrompt}
                      disabled={optimizing || creating || !createForm.name.trim()}
                      className="flex items-center gap-1 text-[10px] font-bold text-primary hover:text-primary/80 disabled:text-slate-400 transition-colors bg-primary/5 px-2 py-0.5 rounded border border-primary/10"
                    >
                      {optimizing ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      AI 优化
                    </button>
                  </div>
                  <textarea
                    value={createForm.description}
                    onChange={(e) => setCreateForm(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="详细描述角色外貌特征、性格特点等..."
                    rows={4}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none transition-all"
                    disabled={creating || optimizing}
                  />
                </div>

                {/* 画风选择 */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">画风标签</label>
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
                        className={`px-2 py-2 text-[10px] font-bold rounded-md border transition-all ${
                          createForm.tag_ids.includes(tag.id)
                            ? 'border-primary bg-primary text-white shadow-sm'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {tag.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 错误提示 */}
                {createError && (
                  <div className="flex items-center gap-2 p-2.5 bg-rose-50 rounded-md border border-rose-100">
                    <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                    <p className="text-xs text-rose-600 font-medium">{createError}</p>
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/50">
                <button
                  onClick={() => setShowCreateModal(false)}
                  disabled={creating}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-white hover:shadow-sm border border-transparent hover:border-slate-200 rounded-md transition-all"
                >
                  取消
                </button>
                <button
                  onClick={handleGenerateCharacter}
                  disabled={creating}
                  className="btn-primary px-4 py-2 text-xs"
                >
                  {creating ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                      生成中...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      立即生成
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
              className="bg-white rounded-lg shadow-2xl w-full max-w-lg overflow-hidden max-h-[85vh] flex flex-col border border-slate-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
                <h3 className="text-base font-bold text-slate-900">AI 角色推荐</h3>
                <button
                  onClick={() => setShowSuggestModal(false)}
                  disabled={suggesting || generatingFromSuggestion}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                {/* 主题输入 */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">故事主题 <span className="text-rose-500">*</span></label>
                  <input
                    type="text"
                    value={suggestForm.theme}
                    onChange={(e) => setSuggestForm(prev => ({ ...prev, theme: e.target.value }))}
                    placeholder="如：勇敢的小狐狸探险记"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    disabled={suggesting}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {/* 角色类型 */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">角色类型</label>
                    <select
                      value={suggestForm.character_type}
                      onChange={(e) => setSuggestForm(prev => ({ ...prev, character_type: e.target.value }))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none"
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
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">画风</label>
                    <select
                      value={suggestForm.art_style}
                      onChange={(e) => setSuggestForm(prev => ({ ...prev, art_style: e.target.value }))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none"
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
                  className="w-full btn-primary py-2.5 text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-2"
                >
                  {suggesting ? (
                    <>
                      <Sparkles className="w-4 h-4 animate-pulse" />
                      AI 思考中...
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4" />
                      开始推荐
                    </>
                  )}
                </button>

                {/* 推荐结果 */}
                {suggestedList.length > 0 && (
                  <div className="space-y-3 pt-4 border-t border-slate-100">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wide">
                      推荐结果
                    </p>
                    {suggestedList.map((suggestion, idx) => (
                      <motion.div
                        key={idx}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.05 }}
                        className="p-3 bg-white rounded-md border border-slate-200 hover:border-primary/40 hover:shadow-sm transition-all group"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <h4 className="text-sm font-bold text-slate-900">{suggestion.name}</h4>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed line-clamp-2 group-hover:line-clamp-none transition-all">
                              {suggestion.description}
                            </p>
                          </div>
                          <button
                            onClick={() => handleGenerateFromSuggestion(suggestion)}
                            disabled={generatingFromSuggestion}
                            className="shrink-0 p-2 bg-slate-50 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-md transition-colors border border-slate-100"
                            title="生成此角色"
                          >
                            {selectedSuggestion?.name === suggestion.name && generatingFromSuggestion ? (
                              <Sparkles className="w-4 h-4 animate-pulse text-primary" />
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

              <div className="p-4 border-t border-slate-100 shrink-0 bg-slate-50/50">
                <button
                  onClick={() => setShowSuggestModal(false)}
                  disabled={suggesting || generatingFromSuggestion}
                  className="w-full px-4 py-2 text-xs font-bold text-slate-500 hover:bg-white hover:text-slate-900 border border-transparent hover:border-slate-200 rounded-md transition-all shadow-sm"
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
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setSelectedCharForView(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white rounded-lg shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col md:flex-row max-h-[85vh] border border-slate-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* 左侧/顶部：图片展示 */}
              <div className="w-full md:w-[45%] aspect-square md:aspect-auto relative bg-slate-100 border-b md:border-b-0 md:border-r border-slate-200 flex items-center justify-center p-6">
                <div className="relative w-full aspect-square rounded-md overflow-hidden shadow-sm bg-white border border-slate-200">
                  {selectedCharForView.image_url ? (
                    <img
                      src={selectedCharForView.image_url}
                      alt={selectedCharForView.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <User className="w-20 h-20 text-slate-200" />
                    </div>
                  )}
                </div>
                
                <button
                  onClick={() => setSelectedCharForView(null)}
                  className="absolute top-4 left-4 p-2 bg-black/50 backdrop-blur-sm rounded-full text-white hover:bg-black/70 transition-colors md:hidden"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 右侧：角色内容 */}
              <div className="flex-1 flex flex-col min-h-0 bg-white">
                <div className="p-6 md:p-8 flex-1 overflow-y-auto">
                  <div className="flex items-start justify-between mb-6">
                    <div>
                      <h3 className="text-2xl font-black text-slate-900 leading-tight">
                        {selectedCharForView.name}
                      </h3>
                      <div className="flex flex-wrap gap-2 mt-3">
                        {selectedCharForView.tags?.map(tag => (
                          <span key={tag.id} className="px-2 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded border border-slate-200">
                            {tag.name}
                          </span>
                        ))}
                        {!selectedCharForView.tags && selectedCharForView.art_style && (
                          <span className="px-2 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded border border-slate-200">
                            {selectedCharForView.art_style}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => setSelectedCharForView(null)}
                      className="hidden md:flex p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="space-y-6">
                    <div className="bg-slate-50 p-4 rounded-md border border-slate-100">
                      <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                        <FileText className="w-3 h-3" /> 角色描述
                      </h4>
                      <p className="text-slate-700 text-sm leading-relaxed whitespace-pre-wrap font-medium">
                        {selectedCharForView.description || '暂无详细描述'}
                      </p>
                    </div>

                    {selectedCharForView.traits && (
                      <div>
                        <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">角色特征</h4>
                        <p className="text-slate-600 text-sm leading-relaxed">
                          {selectedCharForView.traits}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex gap-3">
                  <div className="mr-auto flex flex-col justify-center">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Created At</span>
                    <span className="text-xs font-bold text-slate-600">{new Date(selectedCharForView.created_at).toLocaleDateString()}</span>
                  </div>
                  
                  <button
                    onClick={() => {
                      handleDelete(selectedCharForView.id);
                      setSelectedCharForView(null);
                    }}
                    className="px-4 py-2 border border-rose-200 bg-rose-50 text-rose-600 font-bold text-xs rounded-md hover:bg-rose-100 transition-colors flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    删除
                  </button>
                  <button
                    onClick={() => setSelectedCharForView(null)}
                    className="px-5 py-2 bg-slate-900 text-white font-bold text-xs rounded-md hover:bg-slate-800 transition-colors shadow-sm"
                  >
                    完成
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
