/**
 * 创建/编辑绘本页面
 * 采用分屏设计：左侧输入，右侧预览
 */

import React, { useState, useMemo, useEffect } from 'react';
import { 
  Book, 
  Page,
  PageSlot,
  ApiClient,
  generateImage,
  generateAudio,
  fetchPagesFromSlots,
  createTask,
  CreateTaskRequest,
  checkAndFixBook,
  StoryType, 
  EmotionTone, 
  EduTheme, 
  CharacterType, 
  SceneSetting,
  Tag,
  listTags
} from '../src/core.ts';
import { CharacterPicker } from '../components/CharacterPicker';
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
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Save,
  FileText,
  Image as ImageIcon,
  Volume2,
  Wrench,
  Edit2,
  RotateCcw,
  Type as TypeIcon,
  Lightbulb,
  MapPin,
  Users
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// 工具函数：合并 Tailwind 类名
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// 页面状态类型：editing（编辑表单）| generating_story（生成故事）| generating_images（生成插图）| generating_audio（生成配音）| previewing（预览生成结果）
type PageState = 'editing' | 'generating_story' | 'generating_images' | 'generating_audio' | 'previewing';

// 生成进度
interface GenerationProgress {
  current: number;  // 当前进度（第几项）
  total: number;    // 总数
  step: string;     // 步骤描述
  percentage: number; // 百分比 0-100
}

// 生成的绘本数据结构
interface GeneratedBook {
  title: string;
  description?: string;
  coverUrl?: string;
  coverPrompt?: string; // 封面提示词
  pages: Page[];
}

interface CreateBookPageProps {
  adminApi: ApiClient;
  editingBook?: Book | null;
  onSuccess: () => void;
  onTaskCreated?: () => void;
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
  { id: '1', name: '1 页', desc: '快速测试' },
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

export function CreateBookPage({ adminApi, editingBook, onSuccess, onTaskCreated, onCancel }: CreateBookPageProps) {
  const isEditing = !!editingBook;
  const [mode, setMode] = useState<CreateMode>(isEditing ? 'manual' : 'genai');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);
  // 保存成功提示（仅用于不跳转场景，比如“保存修改不退出”）
  const [successMsg, setSuccessMsg] = useState('');
  const [checkingFix, setCheckingFix] = useState(false);
  const [fixResult, setFixResult] = useState<{ fixed_items: string[], errors: string[] } | null>(null);

  // 页面状态：editing（编辑表单）| generating_*（生成中）| previewing（预览生成结果）
  const [pageState, setPageState] = useState<PageState>('editing');
  // 生成的绘本数据
  const [generatedBook, setGeneratedBook] = useState<GeneratedBook | null>(null);
  // 编辑模式下内容是否已加载（防止重复加载）
  const [contentLoaded, setContentLoaded] = useState(false);
  // 当前预览的页码（0-indexed）
  const [previewPage, setPreviewPage] = useState(0);
  // 生成进度
  const [progress, setProgress] = useState<GenerationProgress>({ 
    current: 0, 
    total: 0, 
    step: '', 
    percentage: 0 
  });

  // 正在重新生成的素材状态 (pageIndex-assetType)
  const [regeneratingAssets, setRegeneratingAssets] = useState<Set<string>>(new Set());
  // 预览页面的编辑模式
  const [isPreviewEditing, setIsPreviewEditing] = useState(false);

  // 基础表单数据
  const [title, setTitle] = useState(editingBook?.title || '');
  const [theme, setTheme] = useState(editingBook?.theme || '');
  const [artStyle, setArtStyle] = useState(editingBook?.art_style || editingBook?.artStyle || '');
  const [artStyleId, setArtStyleId] = useState<number | undefined>(undefined);
  const [age, setAge] = useState(editingBook?.age?.toString() || '5');
  const [interests, setInterests] = useState('');
  
  // 增强配置选项
  const [pageCount, setPageCount] = useState<'1' | '5' | '8' | '10' | '12'>('8');
  const [storyType, setStoryType] = useState<string>('');
  const [emotionTone, setEmotionTone] = useState<string>('');
  const [eduTheme, setEduTheme] = useState<string>('');
  const [characterType, setCharacterType] = useState<string>('');
  const [sceneSetting, setSceneSetting] = useState<string>('');
  // 角色参考图选择
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<number[]>([]);

  const artStyleTags = availableTags.filter(t => t.category === 'art_style');
  const storyTypeTags = availableTags.filter(t => t.category === 'story_type');
  const emotionToneTags = availableTags.filter(t => t.category === 'emotion_tone');
  const eduThemeTags = availableTags.filter(t => t.category === 'edu_theme');
  const characterTypeTags = availableTags.filter(t => t.category === 'character_type');
  const sceneSettingTags = availableTags.filter(t => t.category === 'scene_setting');

  // 加载标签
  useEffect(() => {
    const loadData = async () => {
      try {
        const resp = await listTags(adminApi);
        setAvailableTags(resp.tags || []);
        
        // 设置初始值（如果是创建模式）
        if (!isEditing) {
          if (resp.tags.length > 0) {
            const firstArt = resp.tags.find(t => t.category === 'art_style');
            if (firstArt) {
              setArtStyle(firstArt.name);
              setArtStyleId(firstArt.id);
            }
            setStoryType(resp.tags.find(t => t.category === 'story_type')?.name || '');
            setEmotionTone(resp.tags.find(t => t.category === 'emotion_tone')?.name || '');
            setEduTheme(resp.tags.find(t => t.category === 'edu_theme')?.name || '');
            setCharacterType(resp.tags.find(t => t.category === 'character_type')?.name || '');
            setSceneSetting(resp.tags.find(t => t.category === 'scene_setting')?.name || '');
          }
        } else {
          // 编辑模式下，根据名称找 ID
          const currentArt = resp.tags.find(t => t.category === 'art_style' && t.name === (editingBook?.art_style || editingBook?.artStyle));
          if (currentArt) setArtStyleId(currentArt.id);
        }
      } catch (err) {
        console.error('加载标签失败:', err);
      }
    };
    loadData();
  }, [adminApi, isEditing, editingBook]);

  // 预览数据
  const previewData = useMemo(() => ({
    title: title || (theme ? `${theme}的奇妙故事` : '新绘本标题'),
    theme: theme || '奇妙冒险',
    artStyle: artStyle || '经典风格',
    age: `${age} 岁`,
    pageCount: pageCounts.find(p => p.id === pageCount)?.name || '8 页',
    storyTypeName: storyType || '冒险故事',
    emotionToneName: emotionTone || '温馨治愈',
    characterTypeName: characterType || '可爱动物',
    sceneSettingName: sceneSetting || '神秘森林',
  }), [title, theme, artStyle, age, pageCount, storyType, emotionTone, characterType, sceneSetting]);

  // 编辑模式：加载已保存的 pages 内容（仅在未加载时执行一次）
  useEffect(() => {
    if (isEditing && editingBook?.id && editingBook?.content_key && !contentLoaded) {
      const loadContent = async () => {
        try {
          // 1. 获取 PageSlot[] (URL 列表)
          const resp = await adminApi.get<{ pages: PageSlot[]; page_count: number }>(
            `/api/admin/books/${editingBook.id}/content`
          );
          
          if (resp.pages && resp.pages.length > 0) {
            // 2. 生成所有页面的索引
            const indices = resp.pages.map((_, i) => i);
            
            // 3. 从 URL 获取实际内容，转换为 Page[]
            const pagesMap = await fetchPagesFromSlots(resp.pages, indices);
            
            // 4. 转换 Map 为数组
            const pages: Page[] = [];
            for (let i = 0; i < resp.pages.length; i++) {
              const page = pagesMap.get(i);
              if (page) {
                pages.push(page);
              }
            }
            
            if (pages.length > 0) {
              setGeneratedBook({
                title: editingBook.title,
                description: editingBook.description,
                coverUrl: editingBook.cover_url || (editingBook as any).coverImageUrl,
                pages: pages,
              });
              setPreviewPage(0);
              // 编辑模式下保持 editing 状态，以便直接修改表单
              // 不再自动跳转到 previewing
              setContentLoaded(true); // 标记为已加载
            }
          }
        } catch (err) {
          console.error('加载绘本内容失败:', err);
        }
      };
      loadContent();
    }
  }, [isEditing, editingBook?.id, editingBook?.content_key, adminApi, contentLoaded]);

  // GenAI 生成 - 三步流程：生成故事 -> 生成插图 -> 生成配音
  const handleGenAICreate = async () => {
    if (!theme) {
      setError('请填写故事主题');
      return;
    }
    setError('');
    
    try {
      // ========== 步骤 1: 生成故事文本 ==========
      setPageState('generating_story');
      setProgress({ current: 0, total: 1, step: '正在编写中英双语故事...', percentage: 10 });
      
      const genaiPayload = {
        age,
        theme,
        interests,
        art_style: artStyle,
        page_count: pageCount,
        story_type: storyType,
        emotion_tone: emotionTone,
        edu_theme: eduTheme,
        character_type: characterType,
        scene_setting: sceneSetting,
      };
      const response = await adminApi.post<{ book: any }>('/api/genai/generate', genaiPayload);
      
      if (!response.book || !response.book.pages || response.book.pages.length === 0) {
        throw new Error('生成的绘本内容为空');
      }
      
      const bookData = response.book;
      const book: GeneratedBook = {
        title: bookData.title,
        description: bookData.summary || bookData.description,
        coverPrompt: bookData.coverPrompt,
        pages: bookData.pages,
      };
      
      const totalPages = book.pages.length;
      
      // ========== 步骤 2: 生成插图 ==========
      setPageState('generating_images');
      for (let i = 0; i < totalPages; i++) {
        const page = book.pages[i];
        setProgress({ 
          current: i + 1, 
          total: totalPages, 
          step: `正在绘制第 ${i + 1}/${totalPages} 页插图...`, 
          percentage: 10 + Math.floor(((i + 1) / totalPages) * 40) 
        });
        
        // 生成图片，失败则终止
          page.imageUrl = await generateImage(page.imagePrompt, artStyle, adminApi);
        
        // 验证图片是否成功生成（必须是 Data URL）
        if (!page.imageUrl || !page.imageUrl.startsWith('data:')) {
          throw new Error(`第 ${i + 1} 页图片生成失败`);
        }
      }
      
      // ========== 步骤 3: 生成配音 ==========
      setPageState('generating_audio');
      for (let i = 0; i < totalPages; i++) {
        const page = book.pages[i];
        setProgress({ 
          current: i + 1, 
          total: totalPages, 
          step: `正在录制第 ${i + 1}/${totalPages} 页配音...`, 
          percentage: 50 + Math.floor(((i + 1) / totalPages) * 50) 
        });
        
        // 生成中文配音，失败则终止
          page.audioDataCn = await generateAudio(page.textCn, 'Kore', adminApi);
        if (!page.audioDataCn) {
          throw new Error(`第 ${i + 1} 页中文配音生成失败`);
        }
        
        // 生成英文配音，失败则终止
          page.audioDataEn = await generateAudio(page.textEn, 'Puck', adminApi);
        if (!page.audioDataEn) {
          throw new Error(`第 ${i + 1} 页英文配音生成失败`);
        }
      }
      
      // 完成，进入预览模式
      setGeneratedBook(book);
      setPreviewPage(0);
      setPageState('previewing');
      setProgress({ current: totalPages, total: totalPages, step: '完成！', percentage: 100 });
    } catch (err: any) {
      console.error('生成失败:', err);
      setError(err.message || '生成失败，请重试');
      setPageState('editing');
    }
  };

  // 创建后台生成任务（异步执行，支持断点续传）
  const handleCreateBackgroundTask = async () => {
    if (!theme) {
      setError('请填写故事主题');
      return;
    }
    setError('');
    setLoading(true);

    try {
      const taskRequest: CreateTaskRequest = {
        age,
        theme,
        interests,
        art_style: artStyle,
        page_count: pageCount,
        story_type: storyType,
        emotion_tone: emotionTone,
        edu_theme: eduTheme,
        character_type: characterType,
        scene_setting: sceneSetting,
      };
      // 添加选中的角色 ID（如果有）
      if (selectedCharacterIds.length > 0) {
        taskRequest.character_ids = selectedCharacterIds;
      }
      await createTask(adminApi, taskRequest);

      // 任务创建成功，跳转到任务列表页
      if (onTaskCreated) {
        onTaskCreated();
      }
    } catch (err: any) {
      console.error('创建任务失败:', err);
      setError(err.message || '创建任务失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  // 保存生成的绘本到后端
  const handleSaveGeneratedBook = async () => {
    if (!generatedBook) return;
    
    setLoading(true);
    setError('');
    try {
      // 步骤 1: 上传 pages 内容到对象存储
      const uploadResp = await adminApi.post<{ content_key: string; page_count: number }>('/api/admin/books/content', {
        pages: generatedBook.pages,
      });
      
      if (!uploadResp.content_key) {
        throw new Error('上传内容失败：未返回 content_key');
      }
      
      // 步骤 2: 创建书籍记录，带上 content_key 和 page_count
      await adminApi.post<{ id: number }>('/api/admin/books', {
        title: generatedBook.title || `${theme}的奇妙故事`,
        description: generatedBook.description,
        cover_url: generatedBook.coverUrl,
        theme,
        art_style: artStyle,
        status: 'draft',
        content_key: uploadResp.content_key,
        page_count: uploadResp.page_count || generatedBook.pages.length,
      });
      
      // 保存成功，短暂延迟后返回列表页
      setTimeout(() => {
        onSuccess();
      }, 1000);
    } catch (err: any) {
      console.error('保存绘本失败:', err);
      setError(err.message || '保存失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  // 重新生成 - 返回编辑状态
  const handleRegenerate = () => {
    setGeneratedBook(null);
    setPreviewPage(0);
    setPageState('editing');
    setError('');
  };

  // 更新预览页面的素材
  const handleUpdatePageAsset = (pageIndex: number, field: keyof Page, value: string) => {
    if (!generatedBook) return;
    const newPages = [...generatedBook.pages];
    newPages[pageIndex] = { ...newPages[pageIndex], [field]: value };
    setGeneratedBook({ ...generatedBook, pages: newPages });
  };

  // 更新书籍级别的素材 (标题、描述、封面提示词)
  const handleUpdateBookField = (field: keyof GeneratedBook, value: string) => {
    if (!generatedBook) return;
    setGeneratedBook({ ...generatedBook, [field]: value });
  };

  // 重新生成单项素材
  const handleRegenerateSingleAsset = async (pageIndex: number, type: 'image' | 'audio_cn' | 'audio_en' | 'cover') => {
    if (!generatedBook) return;
    const assetKey = type === 'cover' ? 'cover-image' : `${pageIndex}-${type}`;
    
    setRegeneratingAssets(prev => {
      const next = new Set(prev);
      next.add(assetKey);
      return next;
    });
    
    try {
      let newValue = '';
      if (type === 'cover') {
        const prompt = generatedBook.coverPrompt || `Book cover for children's story titled '${generatedBook.title}'`;
        newValue = await generateImage(prompt, artStyle, adminApi);
      } else {
        const page = generatedBook.pages[pageIndex];
        if (type === 'image') {
          if (!page.imagePrompt) throw new Error('图片提示词不能为空');
          newValue = await generateImage(page.imagePrompt, artStyle, adminApi);
        } else if (type === 'audio_cn') {
          if (!page.textCn) throw new Error('中文文本不能为空');
          newValue = await generateAudio(page.textCn, 'Kore', adminApi);
        } else if (type === 'audio_en') {
          if (!page.textEn) throw new Error('英文文本不能为空');
          newValue = await generateAudio(page.textEn, 'Puck', adminApi);
        }
      }

      if (newValue) {
        if (type === 'cover') {
          setGeneratedBook({ ...generatedBook, coverUrl: newValue });
        } else {
          const newPages = [...generatedBook.pages];
          if (type === 'image') newPages[pageIndex].imageUrl = newValue;
          else if (type === 'audio_cn') newPages[pageIndex].audioDataCn = newValue;
          else if (type === 'audio_en') newPages[pageIndex].audioDataEn = newValue;
          setGeneratedBook({ ...generatedBook, pages: newPages });
        }
      }
    } catch (err: any) {
      console.error(`重新生成 ${type} 失败:`, err);
      setError(`重新生成失败: ${err.message}`);
    } finally {
      setRegeneratingAssets(prev => {
        const next = new Set(prev);
        next.delete(assetKey);
        return next;
      });
    }
  };

  // 播放音频（支持 PCM 和 MP3 格式）
  const playAudio = async (audioData: string, lang: 'cn' | 'en') => {
    try {
      const audioContext = new AudioContext();
      let bytes: Uint8Array;
      let fullMimeType = '';

      // 检查是否是 Data URL 格式
      if (audioData.startsWith('data:')) {
        // 解析 Data URL
        const [header, base64Data] = audioData.split(',');
        // 获取完整的 MIME 类型并转为小写
        fullMimeType = (header.split(':')[1] || '').toLowerCase();
        
        // 解码 Base64 为 ArrayBuffer
        const binaryString = atob(base64Data);
        bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
      } else {
        // 纯 Base64（兼容旧数据，假设是 PCM）
        const { decode } = await import('../utils/audioUtils');
        bytes = decode(audioData);
        fullMimeType = 'audio/pcm';
      }
      
      // 根据 MIME 类型选择解码方式
      // Gemini TTS 返回的通常是 audio/pcm 或 audio/l16
      if (fullMimeType.includes('pcm') || fullMimeType.includes('l16')) {
        const { decodeAudioData: decodePCM } = await import('../utils/audioUtils');
        const audioBuffer = await decodePCM(bytes, audioContext, 24000, 1);
        const source = audioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioContext.destination);
        source.start(0);
      } else {
        try {
          // MP3/其他压缩格式：使用浏览器内置解码
          // 注意：bytes.buffer 必须被复制或正确切片，以防其底层 ArrayBuffer 过大
          const audioBuffer = await audioContext.decodeAudioData(bytes.buffer.slice(0, bytes.length));
          const source = audioContext.createBufferSource();
          source.buffer = audioBuffer;
          source.connect(audioContext.destination);
          source.start(0);
        } catch (nativeErr) {
          // 如果原生解码失败，且 MIME 类型是通用的，尝试 PCM 解码作为降级方案
          if (fullMimeType.includes('mpeg') || fullMimeType.includes('octet-stream') || fullMimeType === '') {
            console.warn('原生解码失败，尝试 PCM 降级解码...');
            const { decodeAudioData: decodePCM } = await import('../utils/audioUtils');
            const audioBuffer = await decodePCM(bytes, audioContext, 24000, 1);
            const source = audioContext.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(audioContext.destination);
            source.start(0);
          } else {
            throw nativeErr;
          }
        }
      }
    } catch (err) {
      console.error('音频播放失败:', err);
      setError('音频播放失败: ' + (err instanceof Error ? err.message : String(err)));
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
    setSuccessMsg('');
    try {
      if (isEditing) {
        await adminApi.put(`/api/admin/books/${editingBook!.id}`, {
          title,
          theme,
          art_style: artStyle,
        });
        // 编辑模式：只保存不退出
        setSuccessMsg('保存成功');
        // 2 秒后自动隐藏提示
        window.setTimeout(() => setSuccessMsg(''), 2000);
      } else {
        await adminApi.post('/api/admin/books', {
          title: mode === 'genai' ? previewData.title : title,
          theme,
          art_style: artStyle,
          status: 'draft',
        });
        // 创建模式：保持原有行为，创建成功后退出
        onSuccess();
      }
    } catch (err: any) {
      setError(err.message || '操作失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  // 检查并修复绘本
  const handleCheckAndFix = async () => {
    if (!editingBook?.id) return;
    
    setCheckingFix(true);
    setError('');
    setFixResult(null);
    
    try {
      const result = await checkAndFixBook(adminApi, editingBook.id);
      setFixResult({
        fixed_items: result.fixed_items,
        errors: result.errors
      });
      
      if (result.success) {
        // 刷新页面以显示修复后的内容
        if (editingBook?.id) {
          const loadContentAfterFix = async () => {
            try {
              const resp = await adminApi.get<{ page_count: number; pages: PageSlot[]; title?: string; description?: string; cover_url?: string }>(
                `/api/admin/books/${editingBook.id}/content`
              );
              // 获取书籍元数据以更新梗概和封面
              const bookMeta = await adminApi.get<Book>(`/api/admin/books/${editingBook.id}`);
              
              if (resp.pages && resp.pages.length > 0) {
                const pagesMap = await fetchPagesFromSlots(resp.pages);
                const pages: Page[] = [];
                for (let i = 0; i < resp.pages.length; i++) {
                  const page = pagesMap.get(i);
                  if (page) pages.push(page);
                }
                
                if (pages.length > 0) {
                  setGeneratedBook({
                    title: title || bookMeta.title || editingBook.title,
                    description: bookMeta.description,
                    coverUrl: bookMeta.cover_url || (bookMeta as any).coverImageUrl,
                    pages: pages,
                  });
                  setPreviewPage(0);
                }
              }
            } catch (err) {
              console.error('重新加载内容失败:', err);
            }
          };
          await loadContentAfterFix();
        }
      }
    } catch (err: any) {
      console.error('检查修复失败:', err);
      setError(err.message || '检查修复失败');
    } finally {
      setCheckingFix(false);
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
                        onChange={e => setPageCount(e.target.value as '1' | '5' | '8' | '10' | '12')}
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
                  <div className="space-y-4 md:space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                      {/* 故事类型 */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] md:text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                          <BookOpen className="w-3 h-3 text-primary" /> 故事类型
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {storyTypeTags.map(s => (
                            <button
                              key={s.id}
                              onClick={() => setStoryType(s.name)}
                              className={`p-1.5 rounded-lg border transition-all flex items-center gap-1.5 ${
                                storyType === s.name 
                                  ? 'border-primary bg-primary/5 text-primary' 
                                  : 'border-slate-100 bg-slate-50 text-slate-500 hover:border-slate-200'
                              }`}
                            >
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
                          {emotionToneTags.map(e => (
                            <button
                              key={e.id}
                              onClick={() => setEmotionTone(e.name)}
                              className={`p-1.5 rounded-lg border transition-all flex items-center gap-1.5 ${
                                emotionTone === e.name 
                                  ? 'border-primary bg-primary/5 text-primary' 
                                  : 'border-slate-100 bg-slate-50 text-slate-500 hover:border-slate-200'
                              }`}
                            >
                              <span className="text-[9px] md:text-[10px] font-black uppercase">{e.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                      {/* 教育主题 */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] md:text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                          <Lightbulb className="w-3 h-3 text-primary" /> 教育主题
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {eduThemeTags.map(e => (
                            <button
                              key={e.id}
                              onClick={() => setEduTheme(e.name)}
                              className={`p-1.5 rounded-lg border transition-all flex items-center gap-1.5 ${
                                eduTheme === e.name 
                                  ? 'border-primary bg-primary/5 text-primary' 
                                  : 'border-slate-100 bg-slate-50 text-slate-500 hover:border-slate-200'
                              }`}
                            >
                              <span className="text-[9px] md:text-[10px] font-black uppercase">{e.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 角色类型 */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] md:text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                          <Users className="w-3 h-3 text-primary" /> 角色类型
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {characterTypeTags.map(c => (
                            <button
                              key={c.id}
                              onClick={() => setCharacterType(c.name)}
                              className={`p-1.5 rounded-lg border transition-all flex items-center gap-1.5 ${
                                characterType === c.name 
                                  ? 'border-primary bg-primary/5 text-primary' 
                                  : 'border-slate-100 bg-slate-50 text-slate-500 hover:border-slate-200'
                              }`}
                            >
                              <span className="text-[9px] md:text-[10px] font-black uppercase">{c.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* 场景设定 */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] md:text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                        <MapPin className="w-3 h-3 text-primary" /> 场景设定
                      </label>
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                        {sceneSettingTags.map(s => (
                          <button
                            key={s.id}
                            onClick={() => setSceneSetting(s.name)}
                            className={`p-1.5 rounded-lg border transition-all flex flex-col items-center gap-1 ${
                              sceneSetting === s.name 
                                ? 'border-primary bg-primary/5 text-primary' 
                                : 'border-slate-100 bg-slate-50 text-slate-500 hover:border-slate-200'
                            }`}
                          >
                            <span className="text-[9px] font-black uppercase text-center leading-tight">{s.name}</span>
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
                    {artStyleTags.map(s => (
                      <button
                        key={s.id}
                        onClick={() => {
                          setArtStyle(s.name);
                          setArtStyleId(s.id);
                          // 切换画风时清空已选角色，确保画风匹配
                          setSelectedCharacterIds([]);
                        }}
                        className={`p-1.5 rounded-lg border transition-all flex flex-col items-center gap-1 ${
                          artStyle === s.name 
                            ? 'border-primary bg-primary/5 text-primary' 
                            : 'border-slate-100 bg-slate-50 text-slate-500 hover:border-slate-200'
                        }`}
                      >
                        <span className="text-[9px] font-black uppercase text-center leading-tight">{s.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 角色参考图选择 (仅 GenAI 模式显示) */}
                {mode === 'genai' && (
                  <CharacterPicker
                    adminApi={adminApi}
                    selectedCharacterIds={selectedCharacterIds}
                    onSelectionChange={setSelectedCharacterIds}
                    artStyle={artStyle}
                    artStyleId={artStyleId}
                    maxSelection={3}
                    theme={theme}
                    onCharacterGenerated={(char) => {
                      console.log('新角色已生成:', char.name);
                    }}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="p-3 md:p-4 border-t border-slate-100 flex flex-col gap-2 bg-slate-50/30">
            {/* 主按钮行 */}
            <div className="flex gap-2 md:gap-3">
              <button
                onClick={onCancel}
                disabled={pageState.startsWith('generating')}
                className="px-4 py-1.5 rounded-lg font-bold text-slate-500 hover:bg-slate-100 transition-colors text-[11px] border border-slate-200 disabled:opacity-50"
              >
                退出
              </button>
              
              {/* GenAI 模式：后台生成（主按钮） */}
              {mode === 'genai' && pageState === 'editing' && (
                <button
                  onClick={handleCreateBackgroundTask}
                  disabled={loading}
                  className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg font-black text-white bg-magic border border-magic/10 active:scale-95 disabled:opacity-50 text-[11px] uppercase tracking-wider transition-all"
                >
                  {loading ? (
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>创建中</span>
                    </div>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>后台生成</span>
                    </>
                  )}
                </button>
              )}
              
              {/* 预览模式：保存按钮 */}
              {pageState === 'previewing' && (
                <button
                  onClick={handleSaveGeneratedBook}
                  disabled={loading}
                  className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg font-black text-white bg-primary border border-primary/10 active:scale-95 disabled:opacity-50 text-[11px] uppercase tracking-wider transition-all"
                >
                  {loading ? (
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>保存中</span>
                    </div>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>保存绘本</span>
                    </>
                  )}
                </button>
              )}
              
              {/* 生成中状态：显示进度 */}
              {pageState.startsWith('generating') && (
                <div className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg font-black text-white bg-magic/80 border border-magic/10 text-[11px] uppercase tracking-wider">
                  <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>AI 生成中</span>
                </div>
              )}
              
              {/* 手动模式按钮 */}
              {mode === 'manual' && pageState === 'editing' && (
                <>
                  <button
                    onClick={handleSave}
                    disabled={loading}
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg font-black text-white bg-primary border border-primary/10 active:scale-95 disabled:opacity-50 text-[11px] uppercase tracking-wider transition-all"
                  >
                    {loading ? (
                      <div className="flex items-center gap-1.5">
                        <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>处理中</span>
                      </div>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isEditing ? '保存修改' : '创建绘本'}</span>
                      </>
                    )}
                  </button>
                  
                  {/* 检查修复按钮（仅编辑模式显示） */}
                  {isEditing && (
                    <button
                      onClick={handleCheckAndFix}
                      disabled={checkingFix || loading}
                      className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg font-black text-slate-700 bg-amber-50 border border-amber-200 hover:bg-amber-100 active:scale-95 disabled:opacity-50 text-[11px] uppercase tracking-wider transition-all"
                      title="检查并自动修复缺失的封面、梗概、图片和音频"
                    >
                      {checkingFix ? (
                        <div className="flex items-center gap-1.5">
                          <div className="w-3 h-3 border-2 border-amber-400/30 border-t-amber-600 rounded-full animate-spin" />
                          <span>检查中</span>
                        </div>
                      ) : (
                        <>
                          <Wrench className="w-3.5 h-3.5" />
                          <span>检查修复</span>
                        </>
                      )}
                    </button>
                  )}
                </>
              )}
            </div>
            
            {/* 次要操作：即时生成（等待完成） */}
            {mode === 'genai' && pageState === 'editing' && !isEditing && (
              <button
                onClick={handleGenAICreate}
                disabled={loading}
                className="w-full py-1 text-[10px] font-bold text-slate-400 hover:text-slate-600 transition-colors"
              >
                或 即时生成（等待完成后预览）
              </button>
            )}

            {/* 检查修复结果提示 */}
            {fixResult && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-2 p-3 rounded-lg border bg-white"
              >
                {fixResult.fixed_items.length > 0 && (
                  <div className="mb-2">
                    <div className="flex items-center gap-1.5 text-emerald-600 mb-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span className="text-[10px] font-black uppercase">已修复</span>
                    </div>
                    <div className="text-[10px] text-slate-600 space-y-0.5">
                      {fixResult.fixed_items.map((item, idx) => (
                        <div key={idx}>• {item}</div>
                      ))}
                    </div>
                  </div>
                )}
                {fixResult.errors.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-amber-600 mb-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span className="text-[10px] font-black uppercase">遇到问题</span>
                    </div>
                    <div className="text-[10px] text-slate-600 space-y-0.5">
                      {fixResult.errors.map((err, idx) => (
                        <div key={idx}>• {err}</div>
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </div>
        </div>

        {/* 右侧预览区 */}
        <div className="w-full lg:w-[280px] xl:w-[320px] flex flex-col gap-3 md:gap-4">
          <div className="flex items-center gap-1.5 text-slate-500 ml-1">
            <Eye className="w-3 h-3 md:w-3.5 md:h-3.5" />
            <span className="text-[9px] md:text-[10px] font-black uppercase tracking-widest">
              {pageState === 'previewing' ? '绘本预览' : '实时预览'}
            </span>
          </div>
          
          <div className={`flex-1 glass-panel rounded-xl p-4 md:p-6 flex flex-col relative overflow-hidden min-h-[320px]`}>
            <AnimatePresence mode="wait">
              {/* 生成中状态：进度条和步骤提示 */}
              {pageState.startsWith('generating') ? (
                <motion.div
                  key="generating"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex-1 flex flex-col items-center justify-center p-4 text-center"
                >
                  <div className="w-16 h-16 border-4 border-slate-200 border-t-primary rounded-full animate-spin mb-6" />
                  <h4 className="text-base font-black text-primary mb-2">
                    {pageState === 'generating_story' && 'AI 正在编写故事'}
                    {pageState === 'generating_images' && 'AI 正在绘制插图'}
                    {pageState === 'generating_audio' && 'AI 正在录制配音'}
                  </h4>
                  <p className="text-xs text-slate-600 font-medium mb-4">
                    {progress.step}
                  </p>
                  
                  {/* 进度条 */}
                  <div className="w-full max-w-[200px] space-y-2">
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <motion.div 
                        className="h-full bg-gradient-to-r from-primary/80 to-primary rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${progress.percentage}%` }}
                        transition={{ duration: 0.3 }}
                      />
                    </div>
                    <p className="text-xs font-black text-slate-500">
                      {progress.percentage}%
                    </p>
                  </div>
                  
                  <div className="mt-6 flex gap-1.5">
                    <div className="w-2 h-2 bg-primary/30 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <div className="w-2 h-2 bg-primary/50 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <div className="w-2 h-2 bg-primary/70 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </motion.div>
              ) : generatedBook ? (
                /* 预览状态：绘本内容预览 (同步用户端体验) */
                <motion.div
                  key="previewing"
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  className="flex-1 flex flex-col"
                >
                  {/* 绘本标题卡片 */}
                  <div className="bg-white/50 backdrop-blur-sm rounded-xl p-3 border border-slate-100 mb-3 flex items-center justify-between">
                    <div className="flex-1 text-center pl-7">
                      <h3 className="text-sm font-black text-slate-800 line-clamp-1">
                        {generatedBook.title}
                      </h3>
                      <p className="text-[9px] font-black text-primary/60 uppercase tracking-widest mt-0.5">
                        {previewPage === 0 ? 'Cover Page' : `Page ${previewPage} of ${generatedBook.pages.length}`}
                      </p>
                    </div>
                    <button
                      onClick={() => setIsPreviewEditing(!isPreviewEditing)}
                      className={cn(
                        "p-1.5 rounded-lg border transition-all",
                        isPreviewEditing 
                          ? "bg-primary text-white border-primary" 
                          : "bg-white text-slate-400 border-slate-200 hover:text-primary hover:border-primary"
                      )}
                      title={isPreviewEditing ? "退出编辑" : "编辑本页"}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* 模拟移动端绘本卡片 */}
                  <div className="flex-1 flex flex-col gap-3 min-h-0">
                    {previewPage === 0 ? (
                      /* 封面页展示 */
                      <>
                        <div className="relative aspect-square w-full bg-white rounded-2xl shadow-magic overflow-hidden border-2 border-white shrink-0">
                          {generatedBook.coverUrl ? (
                            <img 
                              src={generatedBook.coverUrl} 
                              alt="Cover"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50 text-slate-300">
                              <BookOpen className="w-8 h-8 opacity-20 mb-1" />
                              <p className="text-[8px] font-bold opacity-30 uppercase tracking-wider">No Cover</p>
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                          <div className="absolute bottom-4 left-4 right-4 text-white">
                            <h3 className="text-sm font-black leading-tight drop-shadow-md">
                              {generatedBook.title}
                            </h3>
                          </div>

                          {/* 封面编辑/重新生成遮罩 */}
                          {isPreviewEditing && (
                            <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] p-3 flex flex-col gap-2 z-20">
                              <label className="text-[10px] font-black text-white/70 uppercase tracking-widest flex items-center gap-1.5">
                                <Palette className="w-3 h-3" /> 封面提示词
                              </label>
                              <textarea
                                value={generatedBook.coverPrompt || ''}
                                onChange={(e) => handleUpdateBookField('coverPrompt', e.target.value)}
                                className="flex-1 bg-white/10 border border-white/20 rounded-lg p-2 text-white text-[11px] leading-relaxed resize-none focus:bg-white/20 focus:border-white/40 transition-all outline-none"
                                placeholder="描述封面场景..."
                              />
                              <button
                                onClick={() => handleRegenerateSingleAsset(-1, 'cover')}
                                disabled={regeneratingAssets.has('cover-image')}
                                className="bg-white text-slate-900 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-slate-100 active:scale-95 transition-all disabled:opacity-50"
                              >
                                {regeneratingAssets.has('cover-image') ? (
                                  <div className="w-3 h-3 border-2 border-slate-900/30 border-t-slate-900 rounded-full animate-spin" />
                                ) : (
                                  <RotateCcw className="w-3 h-3" />
                                )}
                                重新生成封面
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex-1 overflow-y-auto px-1 scrollbar-hide">
                          <div className="bg-amber-50/50 rounded-xl p-4 border border-amber-100/50">
                            <h4 className="text-[10px] font-black text-amber-600 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                              <FileText className="w-3 h-3" /> 故事梗概
                            </h4>
                            {isPreviewEditing ? (
                              <div className="space-y-3">
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-amber-600/60 uppercase tracking-widest">绘本标题</label>
                                  <input
                                    type="text"
                                    value={generatedBook.title}
                                    onChange={(e) => handleUpdateBookField('title', e.target.value)}
                                    className="w-full bg-white/80 border border-amber-100 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-amber-300"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black text-amber-600/60 uppercase tracking-widest">故事简介</label>
                                  <textarea
                                    value={generatedBook.description || ''}
                                    onChange={(e) => handleUpdateBookField('description', e.target.value)}
                                    className="w-full bg-white/80 border border-amber-100 rounded-lg px-2 py-1.5 text-xs font-story text-slate-700 leading-relaxed italic outline-none focus:border-amber-300"
                                    rows={4}
                                  />
                                </div>
                              </div>
                            ) : (
                              <p className="text-[12px] font-story text-slate-700 leading-relaxed italic">
                                {generatedBook.description || '暂无故事梗概，请点击“检查修复”生成。'}
                              </p>
                            )}
                          </div>
                        </div>
                      </>
                    ) : (
                      /* 内容页展示 */
                      <>
                        <div className="relative aspect-square w-full bg-white rounded-2xl shadow-magic overflow-hidden border-2 border-white shrink-0">
                          {generatedBook.pages[previewPage - 1]?.imageUrl ? (
                            <img 
                              src={generatedBook.pages[previewPage - 1].imageUrl} 
                              alt={`Page ${previewPage}`}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50 text-slate-300">
                              <ImageIcon className="w-8 h-8 opacity-20 mb-1" />
                              <p className="text-[8px] font-bold opacity-30 uppercase tracking-wider">No Image</p>
                            </div>
                          )}

                          {/* 图片编辑/重新生成遮罩 */}
                          {isPreviewEditing && (
                            <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] p-3 flex flex-col gap-2 z-20">
                              <label className="text-[10px] font-black text-white/70 uppercase tracking-widest flex items-center gap-1.5">
                                <Palette className="w-3 h-3" /> 图片提示词
                              </label>
                              <textarea
                                value={generatedBook.pages[previewPage - 1]?.imagePrompt || ''}
                                onChange={(e) => handleUpdatePageAsset(previewPage - 1, 'imagePrompt', e.target.value)}
                                className="flex-1 bg-white/10 border border-white/20 rounded-lg p-2 text-white text-[11px] leading-relaxed resize-none focus:bg-white/20 focus:border-white/40 transition-all outline-none"
                                placeholder="描述想要生成的画面..."
                              />
                              <button
                                onClick={() => handleRegenerateSingleAsset(previewPage - 1, 'image')}
                                disabled={regeneratingAssets.has(`${previewPage - 1}-image`)}
                                className="bg-white text-slate-900 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-slate-100 active:scale-95 transition-all disabled:opacity-50"
                              >
                                {regeneratingAssets.has(`${previewPage - 1}-image`) ? (
                                  <div className="w-3 h-3 border-2 border-slate-900/30 border-t-slate-900 rounded-full animate-spin" />
                                ) : (
                                  <RotateCcw className="w-3 h-3" />
                                )}
                                重新生成图片
                              </button>
                            </div>
                          )}
                        </div>

                        {/* 文字区域 (沉浸式布局) */}
                        <div className="flex-1 overflow-y-auto space-y-3 px-1 scrollbar-hide">
                          {isPreviewEditing ? (
                            /* 编辑模式：文字输入框 */
                            <div className="space-y-4 pt-1">
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                                    <TypeIcon className="w-3 h-3" /> 中文内容
                                  </label>
                                  <button
                                    onClick={() => handleRegenerateSingleAsset(previewPage - 1, 'audio_cn')}
                                    disabled={regeneratingAssets.has(`${previewPage - 1}-audio_cn`)}
                                    className="text-[9px] font-black text-amber-600 uppercase flex items-center gap-1 hover:text-amber-700 disabled:opacity-50"
                                  >
                                    {regeneratingAssets.has(`${previewPage - 1}-audio_cn`) ? (
                                      <div className="w-2.5 h-2.5 border-2 border-amber-600/30 border-t-amber-600 rounded-full animate-spin" />
                                    ) : (
                                      <Volume2 className="w-2.5 h-2.5" />
                                    )}
                                    更新音频
                                  </button>
                                </div>
                                <textarea
                                  value={generatedBook.pages[previewPage - 1]?.textCn || ''}
                                  onChange={(e) => handleUpdatePageAsset(previewPage - 1, 'textCn', e.target.value)}
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs text-slate-900 font-story leading-relaxed focus:bg-white focus:border-primary transition-all outline-none"
                                  rows={3}
                                />
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                                    <TypeIcon className="w-3 h-3" /> 英文内容
                                  </label>
                                  <button
                                    onClick={() => handleRegenerateSingleAsset(previewPage - 1, 'audio_en')}
                                    disabled={regeneratingAssets.has(`${previewPage - 1}-audio_en`)}
                                    className="text-[9px] font-black text-blue-600 uppercase flex items-center gap-1 hover:text-blue-700 disabled:opacity-50"
                                  >
                                    {regeneratingAssets.has(`${previewPage - 1}-audio_en`) ? (
                                      <div className="w-2.5 h-2.5 border-2 border-blue-600/30 border-t-blue-600 rounded-full animate-spin" />
                                    ) : (
                                      <Volume2 className="w-2.5 h-2.5" />
                                    )}
                                    更新音频
                                  </button>
                                </div>
                                <textarea
                                  value={generatedBook.pages[previewPage - 1]?.textEn || ''}
                                  onChange={(e) => handleUpdatePageAsset(previewPage - 1, 'textEn', e.target.value)}
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[11px] text-slate-500 font-story leading-relaxed italic focus:bg-white focus:border-primary transition-all outline-none"
                                  rows={3}
                                />
                              </div>
                            </div>
                          ) : (
                            /* 预览模式：普通展示 */
                            <>
                              <div className="relative group">
                                <p className="text-[13px] md:text-sm font-story text-slate-900 leading-relaxed text-center">
                                  {generatedBook.pages[previewPage - 1]?.textCn || '暂无内容'}
                                </p>
                                {generatedBook.pages[previewPage - 1]?.audioDataCn && (
                                  <button
                                    onClick={() => playAudio(generatedBook.pages[previewPage - 1].audioDataCn!, 'cn')}
                                    className="absolute -right-1 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-amber-500 hover:bg-amber-50 transition-all opacity-0 group-hover:opacity-100"
                                  >
                                    <Volume2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                              
                              <div className="relative group border-t border-slate-100/50 pt-3">
                                <p className="text-[11px] md:text-xs font-story text-slate-500 italic leading-relaxed text-center">
                                  {generatedBook.pages[previewPage - 1]?.textEn || 'No content'}
                                </p>
                                {generatedBook.pages[previewPage - 1]?.audioDataEn && (
                                  <button
                                    onClick={() => playAudio(generatedBook.pages[previewPage - 1].audioDataEn!, 'en')}
                                    className="absolute -right-1 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-blue-500 hover:bg-blue-50 transition-all opacity-0 group-hover:opacity-100"
                                  >
                                    <Volume2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {/* 底部翻页和操作栏 */}
                  <div className="mt-4 space-y-3">
                    {/* 翻页控制 */}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => setPreviewPage(p => Math.max(0, p - 1))}
                        disabled={previewPage === 0}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-20 transition-all"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      
                      <div className="flex-1 flex items-center justify-center gap-2">
                        {previewPage === 0 ? (
                          <div className="px-3 py-1 rounded-full bg-slate-100 text-slate-400 text-[9px] font-black">
                            COVER
                          </div>
                        ) : (
                          <>
                            <button 
                              onClick={() => generatedBook.pages[previewPage - 1]?.audioDataCn && playAudio(generatedBook.pages[previewPage - 1].audioDataCn!, 'cn')}
                              disabled={!generatedBook.pages[previewPage - 1]?.audioDataCn}
                              className={cn(
                                "px-3 py-1 rounded-full text-[9px] font-black transition-all",
                                generatedBook.pages[previewPage - 1]?.audioDataCn ? "bg-amber-100 text-amber-700" : "bg-slate-50 text-slate-300"
                              )}
                            >
                              中
                            </button>
                            <button 
                              onClick={() => generatedBook.pages[previewPage - 1]?.audioDataEn && playAudio(generatedBook.pages[previewPage - 1].audioDataEn!, 'en')}
                              disabled={!generatedBook.pages[previewPage - 1]?.audioDataEn}
                              className={cn(
                                "px-3 py-1 rounded-full text-[9px] font-black transition-all",
                                generatedBook.pages[previewPage - 1]?.audioDataEn ? "bg-blue-100 text-blue-700" : "bg-slate-50 text-slate-300"
                              )}
                            >
                              EN
                            </button>
                          </>
                        )}
                      </div>

                      <button
                        onClick={() => setPreviewPage(p => Math.min(generatedBook.pages.length, p + 1))}
                        disabled={previewPage === generatedBook.pages.length}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-20 transition-all"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    {/* 操作按钮 (仅在 previewing 状态下显示，因为 editing 状态下左侧有保存按钮) */}
                    {pageState === 'previewing' && (
                      <div className="flex gap-2">
                        <button
                          onClick={handleRegenerate}
                          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-bold transition-all"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          重新生成
                        </button>
                        <button
                          onClick={handleSaveGeneratedBook}
                          disabled={loading}
                          className="flex-[1.5] flex items-center justify-center gap-1.5 py-2 rounded-xl bg-primary text-white text-[11px] font-black transition-all hover:shadow-lg hover:shadow-primary/20 active:scale-95 disabled:opacity-50"
                        >
                          {loading ? (
                            <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          保存绘本
                        </button>
                      </div>
                    )}
                  </div>
                </motion.div>
              ) : (
                /* 编辑状态：表单摘要卡片 */
                <motion.div
                  key="editing"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="flex-1 flex items-center justify-center"
                >
                  <div className="w-full max-w-[220px] aspect-[3/4] bg-white rounded-lg shadow-lg relative overflow-hidden group border border-slate-200">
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
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 错误提示 */}
            {error && (
              <div className="absolute bottom-4 left-4 right-4 z-40 bg-rose-50 border border-rose-200 p-2.5 rounded-lg flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <p className="text-[9px] font-bold text-rose-600 leading-relaxed">{error}</p>
              </div>
            )}
            {/* 成功提示 */}
            {successMsg && (
              <div className="absolute bottom-4 left-4 right-4 z-40 bg-emerald-50 border border-emerald-200 p-2.5 rounded-lg flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <p className="text-[9px] font-bold text-emerald-700 leading-relaxed">{successMsg}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
