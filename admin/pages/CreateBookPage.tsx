/**
 * 创建/编辑绘本页面
 * 采用分屏设计：左侧输入，右侧预览
 */

import React, { useState, useMemo } from 'react';
import { 
  Book, 
  ApiClient, 
  StoryType, 
  EmotionTone, 
  EduTheme, 
  CharacterType, 
  SceneSetting 
} from '@yuni-ai/core';
import { 
  ArrowLeft, 
  Sparkles, 
  Settings2, 
  Palette, 
  BookType, 
  Rocket,
  CheckCircle2,
  AlertCircle,
  Eye,
  Type,
  BookOpen,
  Heart,
  GraduationCap,
  Users,
  MapPin,
  FileText
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface CreateBookPageProps {
  adminApi: ApiClient;
  editingBook?: Book | null;
  onSuccess: () => void;
  onCancel: () => void;
}

type CreateMode = 'genai' | 'manual';

// 画风选项
const artStyles = [
  { id: 'Watercolor', name: '水彩风格', emoji: '🎨' },
  { id: 'Cartoon', name: '卡通风格', emoji: '🧸' },
  { id: 'Anime', name: '日式动漫', emoji: '🌸' },
  { id: '3D Render', name: '3D 渲染', emoji: '👓' },
  { id: 'Flat Illustration', name: '扁平插画', emoji: '📐' },
];

// 故事长度选项
const pageCounts = [
  { id: '5', name: '5 页', desc: '简短故事' },
  { id: '8', name: '8 页', desc: '标准故事' },
  { id: '10', name: '10 页', desc: '中篇故事' },
  { id: '12', name: '12 页', desc: '长篇故事' },
];

// 故事类型选项
const storyTypes: { id: StoryType; name: string; emoji: string }[] = [
  { id: 'adventure', name: '冒险故事', emoji: '🗺️' },
  { id: 'education', name: '教育故事', emoji: '📚' },
  { id: 'bedtime', name: '睡前故事', emoji: '🌙' },
  { id: 'fable', name: '寓言故事', emoji: '🦊' },
];

// 情感色调选项
const emotionTones: { id: EmotionTone; name: string; emoji: string }[] = [
  { id: 'warm', name: '温馨治愈', emoji: '🌸' },
  { id: 'brave', name: '勇敢坚强', emoji: '💪' },
  { id: 'funny', name: '搞笑欢乐', emoji: '😄' },
  { id: 'inspiring', name: '励志成长', emoji: '⭐' },
];

// 教育主题选项
const eduThemes: { id: EduTheme; name: string; emoji: string }[] = [
  { id: 'kindness', name: '友善待人', emoji: '💝' },
  { id: 'honesty', name: '诚实守信', emoji: '🤝' },
  { id: 'courage', name: '勇于挑战', emoji: '🦁' },
  { id: 'sharing', name: '乐于分享', emoji: '🎁' },
];

// 角色类型选项
const characterTypes: { id: CharacterType; name: string; emoji: string }[] = [
  { id: 'animal', name: '可爱动物', emoji: '🐰' },
  { id: 'human', name: '小朋友', emoji: '👧' },
  { id: 'fantasy', name: '奇幻生物', emoji: '🦄' },
  { id: 'robot', name: '机器人', emoji: '🤖' },
];

// 场景设定选项
const sceneSettings: { id: SceneSetting; name: string; emoji: string }[] = [
  { id: 'forest', name: '神秘森林', emoji: '🌲' },
  { id: 'city', name: '繁华都市', emoji: '🏙️' },
  { id: 'space', name: '浩瀚太空', emoji: '🚀' },
  { id: 'ocean', name: '蔚蓝海洋', emoji: '🌊' },
  { id: 'magic', name: '魔法世界', emoji: '✨' },
];

export function CreateBookPage({ adminApi, editingBook, onSuccess, onCancel }: CreateBookPageProps) {
  const isEditing = !!editingBook;
  const [mode, setMode] = useState<CreateMode>(isEditing ? 'manual' : 'genai');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // 基础表单数据
  const [title, setTitle] = useState(editingBook?.title || '');
  const [theme, setTheme] = useState(editingBook?.theme || '');
  const [artStyle, setArtStyle] = useState(editingBook?.art_style || editingBook?.artStyle || 'Watercolor');
  const [age, setAge] = useState(editingBook?.age?.toString() || '5');
  const [interests, setInterests] = useState('');
  
  // 增强配置选项
  const [pageCount, setPageCount] = useState<'5' | '8' | '10' | '12'>('8');
  const [storyType, setStoryType] = useState<StoryType>('adventure');
  const [emotionTone, setEmotionTone] = useState<EmotionTone>('warm');
  const [eduTheme, setEduTheme] = useState<EduTheme>('kindness');
  const [characterType, setCharacterType] = useState<CharacterType>('animal');
  const [sceneSetting, setSceneSetting] = useState<SceneSetting>('forest');

  // 预览数据
  const previewData = useMemo(() => ({
    title: title || (theme ? `${theme}的奇妙故事` : '新绘本标题'),
    theme: theme || '奇妙冒险',
    artStyle: artStyles.find(s => s.id === artStyle)?.name || '经典风格',
    age: `${age} 岁`,
    pageCount: pageCounts.find(p => p.id === pageCount)?.name || '8 页',
    storyTypeName: storyTypes.find(s => s.id === storyType)?.name || '冒险故事',
    emotionToneName: emotionTones.find(e => e.id === emotionTone)?.name || '温馨治愈',
    characterTypeName: characterTypes.find(c => c.id === characterType)?.name || '可爱动物',
    sceneSettingName: sceneSettings.find(s => s.id === sceneSetting)?.name || '神秘森林',
  }), [title, theme, artStyle, age, pageCount, storyType, emotionTone, characterType, sceneSetting]);

  // GenAI 生成
  const handleGenAICreate = async () => {
    if (!theme) {
      setError('请填写故事主题');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const genaiPayload = {
        age,
        theme,
        interests,
        art_style: artStyle,
        // 增强配置选项
        page_count: pageCount,
        story_type: storyType,
        emotion_tone: emotionTone,
        edu_theme: eduTheme,
        character_type: characterType,
        scene_setting: sceneSetting,
      };
      const response = await adminApi.post<{ book: Book }>('/api/genai/generate', genaiPayload);
      await adminApi.post('/api/admin/books', {
        title: response.book?.title || `${theme}的奇妙故事`,
        theme,
        art_style: artStyle,
        status: 'draft',
      });
      onSuccess();
    } catch (err: any) {
      setError(err.message || '生成失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  // 手动保存
  const handleSave = async () => {
    if (mode === 'manual' && !title) {
      setError('请填写绘本标题');
      return;
    }
    setLoading(true);
    setError('');
    try {
      if (isEditing) {
        await adminApi.put(`/api/admin/books/${editingBook!.id}`, {
          title,
          theme,
          art_style: artStyle,
        });
      } else {
        await adminApi.post('/api/admin/books', {
          title: mode === 'genai' ? previewData.title : title,
          theme,
          art_style: artStyle,
          status: 'draft',
        });
      }
      onSuccess();
    } catch (err: any) {
      setError(err.message || '操作失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3 md:space-y-4 flex flex-col min-h-0 pb-4">
      {/* 顶部标题栏 */}
      <div className="flex justify-between items-center bg-white p-3 md:px-4 md:py-2.5 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <button 
            onClick={onCancel} 
            className="p-1.5 bg-slate-50 rounded-lg border border-slate-200 text-slate-500 hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-base md:text-lg font-black text-slate-900 tracking-tight">
              {isEditing ? '编辑绘本' : '创作绘本'}
            </h2>
          </div>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 lg:gap-6 min-h-0">
        {/* 左侧表单区 */}
        <div className="flex-1 bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col overflow-hidden">
          {/* 模式选择 - 仅在创建时显示 */}
          {!isEditing && (
            <div className="p-1 m-2 bg-slate-50 rounded-lg flex gap-1 border border-slate-100">
              <button
                onClick={() => setMode('genai')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-[11px] md:text-xs font-black transition-all ${
                  mode === 'genai' ? 'bg-white shadow-sm text-primary border border-slate-200' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Sparkles className="w-3 h-3 md:w-3.5 md:h-3.5" />
                AI 生成
              </button>
              <button
                onClick={() => setMode('manual')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-[11px] md:text-xs font-black transition-all ${
                  mode === 'manual' ? 'bg-white shadow-sm text-primary border border-slate-200' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Type className="w-3 h-3 md:w-3.5 md:h-3.5" />
                手动创建
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 md:space-y-5 scrollbar-hide">
            <AnimatePresence mode="wait">
              <motion.div
                key={mode}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                className="space-y-4 md:space-y-5"
              >
                {/* 手动模式：绘本标题 */}
                {(mode === 'manual' || isEditing) && (
                  <div className="space-y-1">
                    <label className="text-[11px] md:text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                      <BookType className="w-3 h-3 text-primary" /> 绘本标题
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-lg focus:ring-1 focus:ring-primary/30 focus:border-primary focus:bg-white transition-all outline-none text-xs md:text-sm"
                      placeholder="为绘本起一个好听的名字"
                    />
                  </div>
                )}

                {/* 基础设置区 */}
                <div className="space-y-3 md:space-y-4 bg-slate-50/50 p-3 rounded-lg border border-slate-100">
                  <h3 className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                    <Settings2 className="w-2.5 h-2.5" /> 基础设置
                  </h3>
                  
                  {/* 故事主题 */}
                  <div className="space-y-1">
                    <label className="text-[11px] md:text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                      <Rocket className="w-3 h-3 text-primary" /> 故事主题 <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={theme}
                      onChange={e => setTheme(e.target.value)}
                      className="w-full bg-white border border-slate-200 px-3 py-2 rounded-lg focus:ring-1 focus:ring-primary/30 focus:border-primary transition-all outline-none text-xs md:text-sm"
                      placeholder="如：勇敢的小猫咪、星际旅行"
                    />
                  </div>

                  {/* 年龄和页数 */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] md:text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                        <Settings2 className="w-3 h-3 text-primary" /> 目标年龄
                      </label>
                      <select
                        value={age}
                        onChange={e => setAge(e.target.value)}
                        className="w-full bg-white border border-slate-200 px-3 py-2 rounded-lg focus:ring-1 focus:ring-primary/30 focus:border-primary transition-all outline-none appearance-none text-xs md:text-sm"
                      >
                        {[3, 4, 5, 6, 7, 8, 9, 10].map(a => (
                          <option key={a} value={a}>{a} 岁</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] md:text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                        <FileText className="w-3 h-3 text-primary" /> 故事长度
                      </label>
                      <select
                        value={pageCount}
                        onChange={e => setPageCount(e.target.value as '5' | '8' | '10' | '12')}
                        className="w-full bg-white border border-slate-200 px-3 py-2 rounded-lg focus:ring-1 focus:ring-primary/30 focus:border-primary transition-all outline-none appearance-none text-xs md:text-sm"
                      >
                        {pageCounts.map(p => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* AI 模式专属配置 */}
                {mode === 'genai' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                    {/* 故事类型 */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] md:text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                        <BookOpen className="w-3 h-3 text-primary" /> 故事类型
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {storyTypes.map(s => (
                          <button
                            key={s.id}
                            onClick={() => setStoryType(s.id)}
                            className={`p-1.5 rounded-lg border transition-all flex items-center gap-1.5 ${
                              storyType === s.id 
                                ? 'border-primary bg-primary/5 text-primary' 
                                : 'border-slate-100 bg-slate-50 text-slate-500 hover:border-slate-200'
                            }`}
                          >
                            <span className="text-sm">{s.emoji}</span>
                            <span className="text-[9px] md:text-[10px] font-black uppercase">{s.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 情感色调 */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] md:text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                        <Heart className="w-3 h-3 text-primary" /> 情感色调
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {emotionTones.map(e => (
                          <button
                            key={e.id}
                            onClick={() => setEmotionTone(e.id)}
                            className={`p-1.5 rounded-lg border transition-all flex items-center gap-1.5 ${
                              emotionTone === e.id 
                                ? 'border-primary bg-primary/5 text-primary' 
                                : 'border-slate-100 bg-slate-50 text-slate-500 hover:border-slate-200'
                            }`}
                          >
                            <span className="text-sm">{e.emoji}</span>
                            <span className="text-[9px] md:text-[10px] font-black uppercase">{e.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* 画风偏好 */}
                <div className="space-y-1.5">
                  <label className="text-[11px] md:text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                    <Palette className="w-3.5 h-3.5 text-primary" /> 画风偏好
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {artStyles.map(s => (
                      <button
                        key={s.id}
                        onClick={() => setArtStyle(s.id)}
                        className={`p-1.5 rounded-lg border transition-all flex flex-col items-center gap-1 ${
                          artStyle === s.id 
                            ? 'border-primary bg-primary/5 text-primary' 
                            : 'border-slate-100 bg-slate-50 text-slate-500 hover:border-slate-200'
                        }`}
                      >
                        <span className="text-base">{s.emoji}</span>
                        <span className="text-[9px] font-black uppercase text-center leading-tight">{s.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="p-3 md:p-4 border-t border-slate-100 flex gap-2 md:gap-3 bg-slate-50/30">
            <button
              onClick={onCancel}
              className="px-4 py-1.5 rounded-lg font-bold text-slate-500 hover:bg-slate-100 transition-colors text-[11px] border border-slate-200"
            >
              取消
            </button>
            <button
              onClick={mode === 'genai' ? handleGenAICreate : handleSave}
              disabled={loading}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg font-black text-white transition-all ${
                mode === 'genai' 
                  ? 'bg-magic border border-magic/10' 
                  : 'bg-primary border border-primary/10'
              } active:scale-95 disabled:opacity-50 text-[11px] uppercase tracking-wider`}
            >
              {loading ? (
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>处理中</span>
                </div>
              ) : (
                <>
                  {mode === 'genai' ? <Sparkles className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{mode === 'genai' ? '生成绘本' : (isEditing ? '保存修改' : '创建绘本')}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 右侧预览区 */}
        <div className="w-full lg:w-[280px] xl:w-[320px] flex flex-col gap-3 md:gap-4">
          <div className="flex items-center gap-1.5 text-slate-500 ml-1">
            <Eye className="w-3 h-3 md:w-3.5 md:h-3.5" />
            <span className="text-[9px] md:text-[10px] font-black uppercase tracking-widest">实时预览</span>
          </div>
          
          <div className={`flex-1 glass-panel rounded-xl p-4 md:p-6 flex flex-col items-center justify-center relative overflow-hidden min-h-[320px]`}>
            {/* 绘本模拟卡片 */}
            <motion.div 
              layout
              className="w-full max-w-[220px] aspect-[3/4] bg-white rounded-lg shadow-lg relative overflow-hidden group border border-slate-200"
            >
              <div className="absolute inset-0 bg-slate-900/40 z-10" />
              <div className="w-full h-full bg-slate-100 flex items-center justify-center text-5xl md:text-6xl grayscale opacity-20">
                {artStyles.find(s => s.id === artStyle)?.emoji || '📖'}
              </div>
              
              <div className="absolute bottom-4 left-4 right-4 z-20 text-white">
                <p className="text-[8px] font-black text-white/70 mb-0.5 uppercase tracking-widest">
                  {previewData.artStyle} • {previewData.age}
                </p>
                <h3 className="text-sm md:text-base font-black leading-tight mb-1 line-clamp-2">
                  {previewData.title}
                </h3>
                <p className="text-[9px] font-medium text-white/90 line-clamp-2 leading-relaxed">
                  一个{previewData.emotionToneName}的{previewData.storyTypeName}，{previewData.characterTypeName}在{previewData.sceneSettingName}的奇妙冒险...
                </p>
              </div>
            </motion.div>

            {loading && mode === 'genai' && (
              <div className="absolute inset-0 bg-white/80 backdrop-blur-md z-30 flex flex-col items-center justify-center p-4 text-center">
                <div className="w-10 h-10 border-2 border-slate-200 border-t-primary rounded-full animate-spin mb-3" />
                <h4 className="text-sm font-black text-slate-900 mb-1 text-primary">生成中</h4>
                <p className="text-[10px] text-slate-500 font-medium">AI 正在构思精美的插画...</p>
              </div>
            )}

            {error && (
              <div className="absolute bottom-4 left-4 right-4 z-40 bg-rose-50 border border-rose-200 p-2.5 rounded-lg flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <p className="text-[9px] font-bold text-rose-600 leading-relaxed">{error}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
