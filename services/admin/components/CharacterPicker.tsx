/**
 * CharacterPicker - 角色选择器
 * 用于从角色库中选择已有的角色形象，并支持生成新角色
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  ApiClient, 
  CharacterProfile, 
  listCharacters, 
  generateCharacter,
  suggestCharacters,
  SuggestedCharacter
} from '../src/core.ts';
import { 
  Users, 
  Plus, 
  X, 
  Check, 
  ChevronDown, 
  Sparkles,
  Wand2,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface CharacterPickerProps {
  adminApi: ApiClient;
  selectedCharacterIds: number[];
  onSelectionChange: (ids: number[]) => void;
  artStyle?: string; // 画风名称（用于 AI 生成提示词）
  artStyleId?: number; // 按画风标签 ID 筛选
  maxSelection?: number; // 最多选择数量
  theme?: string; // 故事主题（用于 AI 推荐）
  onCharacterGenerated?: (character: CharacterProfile) => void; // 新角色生成后回调
}

export function CharacterPicker({
  adminApi,
  selectedCharacterIds,
  onSelectionChange,
  artStyle,
  artStyleId,
  maxSelection = 5,
  theme,
  onCharacterGenerated
}: CharacterPickerProps) {
  const [characters, setCharacters] = useState<CharacterProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState('');

  // 生成新角色相关状态
  const [showCreatePanel, setShowCreatePanel] = useState(false);
  const [createMode, setCreateMode] = useState<'manual' | 'suggest'>('suggest');
  const [createForm, setCreateForm] = useState({ name: '', description: '' });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  // AI 推荐角色状态
  const [suggesting, setSuggesting] = useState(false);
  const [suggestedList, setSuggestedList] = useState<SuggestedCharacter[]>([]);
  const [generatingCharId, setGeneratingCharId] = useState<string | null>(null);

  // 加载角色列表
  const loadCharacters = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await listCharacters(adminApi, {
        include_public: true,
        tag_id: artStyleId,
        page_size: 50
      });
      setCharacters(response.characters || []);
    } catch (err: any) {
      console.error('加载角色列表失败:', err);
      setError('加载失败');
    } finally {
      setLoading(false);
    }
  }, [adminApi, artStyleId]);

  useEffect(() => {
    loadCharacters();
  }, [loadCharacters]);

  // AI 推荐角色
  const handleSuggest = async () => {
    if (!theme?.trim()) return;
    setSuggesting(true);
    setSuggestedList([]);
    try {
      const resp = await suggestCharacters(adminApi, {
        theme: theme.trim(),
        art_style: artStyle,
        count: 3
      });
      setSuggestedList(resp.characters || []);
    } catch (err) {
      console.error('推荐角色失败:', err);
    } finally {
      setSuggesting(false);
    }
  };

  // 手动创建角色
  const handleCreate = async () => {
    if (!createForm.name.trim() || !createForm.description.trim()) {
      setCreateError('请填写角色名称和描述');
      return;
    }
    setCreating(true);
    setCreateError('');
    try {
      const newChar = await generateCharacter(adminApi, {
        name: createForm.name.trim(),
        description: createForm.description.trim(),
        art_style: artStyle,
        tag_ids: artStyleId ? [artStyleId] : []
      });
      setCreateForm({ name: '', description: '' });
      setShowCreatePanel(false);
      await loadCharacters();
      // 自动选中新创建的角色
      if (selectedCharacterIds.length < maxSelection) {
        onSelectionChange([...selectedCharacterIds, newChar.id]);
      }
      onCharacterGenerated?.(newChar);
    } catch (err: any) {
      console.error('创建角色失败:', err);
      setCreateError(err.message || '创建失败');
    } finally {
      setCreating(false);
    }
  };

  // 从推荐生成角色
  const handleGenerateFromSuggestion = async (suggestion: SuggestedCharacter) => {
    const charId = `${suggestion.name}-${Date.now()}`;
    setGeneratingCharId(charId);
    try {
      const newChar = await generateCharacter(adminApi, {
        name: suggestion.name,
        description: suggestion.description,
        art_style: artStyle,
        tag_ids: artStyleId ? [artStyleId] : []
      });
      // 从推荐列表移除
      setSuggestedList(prev => prev.filter(s => s.name !== suggestion.name));
      await loadCharacters();
      // 自动选中
      if (selectedCharacterIds.length < maxSelection) {
        onSelectionChange([...selectedCharacterIds, newChar.id]);
      }
      onCharacterGenerated?.(newChar);
    } catch (err) {
      console.error('生成角色失败:', err);
    } finally {
      setGeneratingCharId(null);
    }
  };

  const toggleCharacter = (id: number) => {
    if (selectedCharacterIds.includes(id)) {
      onSelectionChange(selectedCharacterIds.filter(cid => cid !== id));
    } else if (selectedCharacterIds.length < maxSelection) {
      onSelectionChange([...selectedCharacterIds, id]);
    }
  };

  const selectedCharacters = characters.filter(c => selectedCharacterIds.includes(c.id));

  return (
    <div className="space-y-2">
      {/* 标签 */}
      <div className="flex items-center gap-1.5">
        <Users className="w-3.5 h-3.5 text-amber-500" />
        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
          历史角色
        </span>
        {selectedCharacterIds.length > 0 && (
          <span className="text-[9px] text-primary font-bold">
            ({selectedCharacterIds.length}/{maxSelection})
          </span>
        )}
      </div>

      {/* 已选角色预览 */}
      {selectedCharacters.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {selectedCharacters.map(char => (
            <div 
              key={char.id}
              className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-full px-2 py-1"
            >
              {char.image_url && (
                <img 
                  src={char.image_url}
                  alt={char.name}
                  className="w-5 h-5 rounded-full object-cover border border-white"
                />
              )}
              <span className="text-[10px] font-medium text-amber-700">
                {char.name}
              </span>
              <button
                onClick={() => toggleCharacter(char.id)}
                className="text-amber-400 hover:text-amber-600"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 操作按钮组 */}
      <div className="flex gap-2">
        {/* 展开/收起按钮 */}
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 border border-dashed border-slate-300 rounded-lg text-slate-500 hover:border-primary hover:text-primary transition-colors"
        >
          {loading ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              <span className="text-[10px] font-bold">
                {expanded ? '收起' : '选择角色'}
              </span>
              <ChevronDown className={`w-3 h-3 transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </>
          )}
        </button>

        {/* 生成新角色按钮 */}
        <button
          onClick={() => setShowCreatePanel(!showCreatePanel)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold transition-colors ${
            showCreatePanel 
              ? 'bg-primary text-white' 
              : 'bg-primary/5 text-primary hover:bg-primary/10'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>生成新角色</span>
        </button>
      </div>

      {/* 生成新角色面板 */}
      <AnimatePresence>
        {showCreatePanel && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-gradient-to-br from-primary/5 to-amber-50/50 rounded-lg border border-primary/20 p-3 space-y-3">
              {/* 模式切换 */}
              <div className="flex gap-2">
                <button
                  onClick={() => setCreateMode('suggest')}
                  className={`flex-1 py-1.5 text-[10px] font-bold rounded-md transition-colors ${
                    createMode === 'suggest' 
                      ? 'bg-white text-primary shadow-sm' 
                      : 'text-slate-500 hover:text-primary'
                  }`}
                >
                  <Wand2 className="w-3 h-3 inline-block mr-1" />
                  AI 推荐
                </button>
                <button
                  onClick={() => setCreateMode('manual')}
                  className={`flex-1 py-1.5 text-[10px] font-bold rounded-md transition-colors ${
                    createMode === 'manual' 
                      ? 'bg-white text-primary shadow-sm' 
                      : 'text-slate-500 hover:text-primary'
                  }`}
                >
                  <Plus className="w-3 h-3 inline-block mr-1" />
                  手动创建
                </button>
              </div>

              {/* AI 推荐模式 */}
              {createMode === 'suggest' && (
                <div className="space-y-2">
                  {theme ? (
                    <>
                      <button
                        onClick={handleSuggest}
                        disabled={suggesting}
                        className="w-full py-2 bg-white rounded-lg text-[10px] font-bold text-primary hover:bg-primary/5 transition-colors border border-primary/20 flex items-center justify-center gap-1.5"
                      >
                        {suggesting ? (
                          <>
                            <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                            AI 思考中...
                          </>
                        ) : (
                          <>
                            <Wand2 className="w-3.5 h-3.5" />
                            根据主题推荐角色
                          </>
                        )}
                      </button>

                      {/* 推荐结果 */}
                      {suggestedList.length > 0 && (
                        <div className="space-y-2">
                          {suggestedList.map((suggestion, idx) => {
                            const isGenerating = generatingCharId === `${suggestion.name}-${Date.now()}`;
                            return (
                              <div
                                key={idx}
                                className="bg-white rounded-lg p-2 border border-slate-100 flex items-start gap-2"
                              >
                                <div className="flex-1 min-w-0">
                                  <p className="text-[10px] font-bold text-slate-900">{suggestion.name}</p>
                                  <p className="text-[9px] text-slate-500 line-clamp-2">{suggestion.description}</p>
                                </div>
                                <button
                                  onClick={() => handleGenerateFromSuggestion(suggestion)}
                                  disabled={generatingCharId !== null}
                                  className="shrink-0 p-1.5 bg-primary text-white rounded-md hover:bg-primary/90 transition-colors disabled:opacity-50"
                                >
                                  {generatingCharId === `${suggestion.name}-${Date.now()}` ? (
                                    <Sparkles className="w-3 h-3 animate-pulse" />
                                  ) : (
                                    <Sparkles className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-[9px] text-slate-400 text-center italic py-2">
                      请先填写故事主题，才能使用 AI 推荐
                    </p>
                  )}
                </div>
              )}

              {/* 手动创建模式 */}
              {createMode === 'manual' && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={createForm.name}
                    onChange={(e) => setCreateForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="角色名称（如：小兔子乐乐）"
                    className="w-full px-2.5 py-1.5 text-[10px] border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary"
                    disabled={creating}
                  />
                  <textarea
                    value={createForm.description}
                    onChange={(e) => setCreateForm(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="角色描述（外貌、性格、特征...）"
                    rows={2}
                    className="w-full px-2.5 py-1.5 text-[10px] border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary resize-none"
                    disabled={creating}
                  />
                  {createError && (
                    <p className="text-[9px] text-rose-500">{createError}</p>
                  )}
                  <button
                    onClick={handleCreate}
                    disabled={creating}
                    className="w-full py-1.5 bg-primary text-white rounded-md text-[10px] font-bold hover:bg-primary/90 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {creating ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                        生成中...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        生成角色
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 角色网格 */}
      {expanded && (
        <div className="bg-slate-50 rounded-lg border border-slate-200 p-3 max-h-60 overflow-y-auto">
          {error ? (
            <p className="text-[10px] text-rose-500 text-center">{error}</p>
          ) : characters.length === 0 ? (
            <p className="text-[10px] text-slate-400 text-center italic">
              暂无可用角色
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {characters.map(char => {
                const isSelected = selectedCharacterIds.includes(char.id);
                const isDisabled = !isSelected && selectedCharacterIds.length >= maxSelection;

                return (
                  <button
                    key={char.id}
                    onClick={() => toggleCharacter(char.id)}
                    disabled={isDisabled}
                    className={`
                      relative flex flex-col items-center gap-1 p-2 rounded-lg border-2 transition-all
                      ${isSelected 
                        ? 'border-primary bg-primary/5' 
                        : 'border-transparent bg-white hover:border-slate-200'
                      }
                      ${isDisabled ? 'opacity-40 cursor-not-allowed' : ''}
                    `}
                  >
                    {/* 选中标记 */}
                    {isSelected && (
                      <div className="absolute -top-1 -right-1 w-4 h-4 bg-primary rounded-full flex items-center justify-center">
                        <Check className="w-2.5 h-2.5 text-white" />
                      </div>
                    )}

                    {/* 角色图片 */}
                    {char.image_url ? (
                      <img 
                        src={char.image_url}
                        alt={char.name}
                        className="w-12 h-12 rounded-lg object-cover border border-slate-100"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center">
                        <Users className="w-5 h-5 text-slate-300" />
                      </div>
                    )}

                    {/* 角色名称 */}
                    <span className="text-[9px] font-bold text-slate-900 text-center line-clamp-1">
                      {char.name}
                    </span>

                    {/* 标签 */}
                    <div className="flex flex-wrap gap-0.5 justify-center">
                      {char.tags?.map(tag => (
                        <span key={tag.id} className="text-[7px] bg-primary/5 text-primary px-1 rounded">
                          {tag.name}
                        </span>
                      ))}
                      {!char.tags && char.art_style && (
                        <span className="text-[7px] text-slate-400">
                          {char.art_style}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 提示文字 */}
      <p className="text-[9px] text-slate-400 leading-relaxed">
        选择已有角色可保持角色形象一致性。不选择将自动从故事中提取角色。
      </p>
    </div>
  );
}

