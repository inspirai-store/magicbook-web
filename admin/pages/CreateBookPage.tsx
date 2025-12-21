/**
 * 创建/编辑绘本页面
 * 采用分屏设计：左侧输入，右侧预览
 */

import React, { useState, useMemo } from 'react';
import { Book, ApiClient } from '@yuni-ai/core';
import { 
  ArrowLeft, 
  Sparkles, 
  Settings2, 
  Palette, 
  Baby, 
  BookType, 
  Rocket,
  CheckCircle2,
  AlertCircle,
  Eye,
  Type
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface CreateBookPageProps {
  adminApi: ApiClient;
  editingBook?: Book | null;
  onSuccess: () => void;
  onCancel: () => void;
}

type CreateMode = 'genai' | 'manual';

const artStyles = [
  { id: 'Watercolor', name: '水彩风格', emoji: '🎨' },
  { id: 'Cartoon', name: '卡通风格', emoji: '🧸' },
  { id: 'Anime', name: '日式动漫', emoji: '🌸' },
  { id: '3D Render', name: '3D 渲染', emoji: '👓' },
  { id: 'Flat Illustration', name: '扁平插画', emoji: '📐' },
];

export function CreateBookPage({ adminApi, editingBook, onSuccess, onCancel }: CreateBookPageProps) {
  const isEditing = !!editingBook;
  const [mode, setMode] = useState<CreateMode>(isEditing ? 'manual' : 'genai');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // 表单数据
  const [title, setTitle] = useState(editingBook?.title || '');
  const [childName, setChildName] = useState(editingBook?.child_name || editingBook?.childName || '');
  const [theme, setTheme] = useState(editingBook?.theme || '');
  const [artStyle, setArtStyle] = useState(editingBook?.art_style || editingBook?.artStyle || 'Watercolor');
  const [age, setAge] = useState(editingBook?.age?.toString() || '5');
  const [interests, setInterests] = useState(editingBook?.interests || '');

  // 预览数据
  const previewData = useMemo(() => ({
    title: title || (childName && theme ? `${childName}的${theme}冒险` : '新绘本标题'),
    childName: childName || '宝贝',
    theme: theme || '奇妙冒险',
    artStyle: artStyles.find(s => s.id === artStyle)?.name || '经典风格',
    age: `${age} 岁`
  }), [title, childName, theme, artStyle, age]);

  // GenAI 生成
  const handleGenAICreate = async () => {
    if (!childName || !theme) {
      setError('请填写孩子名字和故事主题');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await adminApi.post<{ book: Book }>('/api/genai/generate', {
        child_name: childName,
        age,
        theme,
        interests,
        art_style: artStyle,
      });
      await adminApi.post('/api/admin/books', {
        title: response.book?.title || `${childName}的${theme}冒险`,
        child_name: childName,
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
          child_name: childName,
          theme,
          art_style: artStyle,
        });
      } else {
        await adminApi.post('/api/admin/books', {
          title: mode === 'genai' ? previewData.title : title,
          child_name: childName,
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
    <div className="space-y-8 h-[calc(100vh-120px)] flex flex-col">
      {/* 顶部标题栏 */}
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-4">
          <button 
            onClick={onCancel} 
            className="p-3 bg-white rounded-2xl shadow-magic border border-slate-200 text-slate-500 hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">
              {isEditing ? '编辑绘本' : '创作绘本'}
            </h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-sm font-medium text-slate-400">
                {isEditing ? '编辑已有的内容' : '选择创作模式开启魔法'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 flex gap-8 min-h-0">
        {/* 左侧表单区 */}
        <div className="flex-1 bg-white rounded-[32px] shadow-magic border border-slate-100 flex flex-col overflow-hidden">
          {/* 模式选择 - 仅在创建时显示 */}
          {!isEditing && (
            <div className="p-2 m-4 bg-slate-50 rounded-2xl flex gap-1">
              <button
                onClick={() => setMode('genai')}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-black transition-all ${
                  mode === 'genai' ? 'bg-white shadow-sm text-primary' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                AI 魔法生成
              </button>
              <button
                onClick={() => setMode('manual')}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-black transition-all ${
                  mode === 'manual' ? 'bg-white shadow-sm text-primary' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Type className="w-4 h-4" />
                手动创建
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-8 space-y-6 scrollbar-hide">
            <AnimatePresence mode="wait">
              <motion.div
                key={mode}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="space-y-6"
              >
                {/* 共有字段 / 手动模式专用字段 */}
                {(mode === 'manual' || isEditing) && (
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <BookType className="w-4 h-4 text-primary" /> 绘本标题
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 px-4 py-3 rounded-xl focus:ring-2 focus:ring-primary/50 focus:border-primary focus:bg-white transition-all outline-none"
                      placeholder="为绘本起一个好听的名字"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Baby className="w-4 h-4 text-primary" /> 孩子名字
                    </label>
                    <input
                      type="text"
                      value={childName}
                      onChange={e => setChildName(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 px-4 py-3 rounded-xl focus:ring-2 focus:ring-primary/50 focus:border-primary focus:bg-white transition-all outline-none"
                      placeholder="如：小明"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Settings2 className="w-4 h-4 text-primary" /> 年龄阶段
                    </label>
                    <select
                      value={age}
                      onChange={e => setAge(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 px-4 py-3 rounded-xl focus:ring-2 focus:ring-primary/50 focus:border-primary focus:bg-white transition-all outline-none appearance-none"
                    >
                      {[3, 4, 5, 6, 7, 8, 9, 10].map(a => (
                        <option key={a} value={a}>{a} 岁</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Rocket className="w-4 h-4 text-primary" /> 故事主题
                  </label>
                  <input
                    type="text"
                    value={theme}
                    onChange={e => setTheme(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 px-4 py-3 rounded-xl focus:ring-2 focus:ring-primary/50 focus:border-primary focus:bg-white transition-all outline-none"
                    placeholder="如：勇敢的小猫咪、星际旅行"
                  />
                </div>

                {mode === 'genai' && (
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-primary" /> 兴趣爱好（选填）
                    </label>
                    <input
                      type="text"
                      value={interests}
                      onChange={e => setInterests(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 px-4 py-3 rounded-xl focus:ring-2 focus:ring-primary/50 focus:border-primary focus:bg-white transition-all outline-none"
                      placeholder="如：喜欢恐龙、热爱运动"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Palette className="w-4 h-4 text-primary" /> 画风偏好
                  </label>
                  <div className="grid grid-cols-3 gap-3">
                    {artStyles.map(s => (
                      <button
                        key={s.id}
                        onClick={() => setArtStyle(s.id)}
                        className={`p-3 rounded-xl border-2 transition-all flex flex-col items-center gap-2 ${
                          artStyle === s.id 
                            ? 'border-primary bg-primary/5 text-primary' 
                            : 'border-slate-100 bg-slate-50 text-slate-500 hover:border-slate-200'
                        }`}
                      >
                        <span className="text-xl">{s.emoji}</span>
                        <span className="text-xs font-bold">{s.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="p-6 border-t border-slate-100 flex gap-4">
            <button
              onClick={onCancel}
              className="px-6 py-3 rounded-2xl font-black text-slate-500 hover:bg-slate-50 transition-colors"
            >
              取消
            </button>
            <button
              onClick={mode === 'genai' ? handleGenAICreate : handleSave}
              disabled={loading}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl font-black text-white transition-all shadow-lg ${
                mode === 'genai' 
                  ? 'bg-gradient-to-r from-primary to-magic shadow-primary/20' 
                  : 'bg-primary shadow-primary/20'
              } active:scale-95 disabled:opacity-50`}
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  {mode === 'genai' ? '魔法生效中...' : '正在保存...'}
                </div>
              ) : (
                <>
                  {mode === 'genai' ? <Sparkles className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
                  {mode === 'genai' ? '生成魔法绘本' : (isEditing ? '保存修改' : '创建绘本')}
                </>
              )}
            </button>
          </div>
        </div>

        {/* 右侧预览区 */}
        <div className="w-[400px] flex flex-col gap-6">
          <div className="flex items-center gap-2 text-slate-500 ml-2">
            <Eye className="w-4 h-4" />
            <span className="text-xs font-black uppercase tracking-widest">实时预览</span>
          </div>
          
          <div className={`flex-1 glass-panel rounded-[40px] p-8 flex flex-col items-center justify-center relative overflow-hidden ${loading && mode === 'genai' ? 'magic-shimmer' : ''}`}>
            {/* 绘本模拟卡片 */}
            <motion.div 
              layout
              className="w-full aspect-[3/4] bg-white rounded-[32px] shadow-2xl relative overflow-hidden group"
            >
              <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/60 z-10" />
              <div className="w-full h-full bg-slate-100 flex items-center justify-center text-8xl grayscale opacity-20">
                {artStyles.find(s => s.id === artStyle)?.emoji || '📖'}
              </div>
              
              <div className="absolute bottom-8 left-8 right-8 z-20 text-white">
                <p className="text-xs font-black text-white/60 mb-1 uppercase tracking-widest">
                  {previewData.artStyle} • {previewData.age}
                </p>
                <h3 className="text-2xl font-black leading-tight mb-2">
                  {previewData.title}
                </h3>
                <p className="text-sm font-medium text-white/80 line-clamp-2">
                  这是一个关于{previewData.childName}在{previewData.theme}中的奇妙旅程...
                </p>
              </div>
            </motion.div>

            {loading && mode === 'genai' && (
              <div className="absolute inset-0 bg-white/60 backdrop-blur-sm z-30 flex flex-col items-center justify-center p-8 text-center">
                <motion.div 
                  animate={{ rotate: 360 }}
                  transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
                  className="w-24 h-24 border-4 border-dashed border-primary/20 rounded-full flex items-center justify-center mb-6"
                >
                  <Sparkles className="w-10 h-10 text-primary animate-pulse" />
                </motion.div>
                <h4 className="text-xl font-black text-slate-900 mb-2">正在编写故事</h4>
                <p className="text-sm text-slate-500 font-medium">AI 正在构思精美的插画和动人的情节，请稍候片刻...</p>
              </div>
            )}

            {error && (
              <div className="absolute bottom-8 left-8 right-8 z-40 bg-rose-50 border border-rose-100 p-4 rounded-2xl flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
                <p className="text-xs font-bold text-rose-600 leading-relaxed">{error}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
