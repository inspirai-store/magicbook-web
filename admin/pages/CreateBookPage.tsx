/**
 * 创建/编辑绘本页面
 * 支持 GenAI 自动生成 或 手动上传
 */

import React, { useState } from 'react';
import { Book, ApiClient } from '@yuni-ai/core';

interface CreateBookPageProps {
  adminApi: ApiClient;
  editingBook?: Book | null;
  onSuccess: () => void;
  onCancel: () => void;
}

type CreateMode = 'genai' | 'manual';

export function CreateBookPage({ adminApi, editingBook, onSuccess, onCancel }: CreateBookPageProps) {
  const isEditing = !!editingBook;
  const [mode, setMode] = useState<CreateMode>('genai');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // 表单数据
  const [title, setTitle] = useState(editingBook?.title || '');
  const [childName, setChildName] = useState(editingBook?.child_name || editingBook?.childName || '');
  const [theme, setTheme] = useState(editingBook?.theme || '');
  const [artStyle, setArtStyle] = useState(editingBook?.art_style || editingBook?.artStyle || 'Watercolor');
  const [age, setAge] = useState('5');
  const [interests, setInterests] = useState('');

  // GenAI 生成
  const handleGenAICreate = async () => {
    if (!childName || !theme) {
      setError('请填写孩子名字和故事主题');
      return;
    }

    setLoading(true);
    setError('');

    try {
      // 调用后端 GenAI 代理生成绘本
      const response = await adminApi.post<{ book: Book }>('/api/genai/generate', {
        child_name: childName,
        age,
        theme,
        interests,
        art_style: artStyle,
      });

      // 创建绘本元数据
      await adminApi.post('/api/admin/books', {
        title: response.book?.title || `${childName}的${theme}冒险`,
        child_name: childName,
        theme,
        art_style: artStyle,
        status: 'draft',
      });

      onSuccess();
    } catch (err: any) {
      console.error('GenAI 生成失败:', err);
      setError(err.message || '生成失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  // 手动创建
  const handleManualCreate = async () => {
    if (!title) {
      setError('请填写绘本标题');
      return;
    }

    setLoading(true);
    setError('');

    try {
      if (isEditing) {
        // 更新绘本
        await adminApi.put(`/api/admin/books/${editingBook!.id}`, {
          title,
          child_name: childName,
          theme,
          art_style: artStyle,
        });
      } else {
        // 创建绘本
        await adminApi.post('/api/admin/books', {
          title,
          child_name: childName,
          theme,
          art_style: artStyle,
          status: 'draft',
        });
      }
      onSuccess();
    } catch (err: any) {
      console.error('创建失败:', err);
      setError(err.message || '创建失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center mb-6">
        <button onClick={onCancel} className="text-gray-500 hover:text-gray-700 mr-4">
          ← 返回
        </button>
        <h2 className="text-2xl font-bold text-gray-800">
          {isEditing ? '编辑绘本' : '创建绘本'}
        </h2>
      </div>

      {/* 创建模式选择 */}
      {!isEditing && (
        <div className="bg-white rounded-2xl shadow p-6 mb-6">
          <h3 className="text-lg font-medium text-gray-800 mb-4">选择创建方式</h3>
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => setMode('genai')}
              className={`p-4 rounded-xl border-2 text-left transition-colors ${
                mode === 'genai' 
                  ? 'border-orange-500 bg-orange-50' 
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="text-2xl mb-2">✨</div>
              <div className="font-medium text-gray-800">AI 自动生成</div>
              <div className="text-sm text-gray-500">输入主题，AI 自动生成故事和插图</div>
            </button>
            <button
              onClick={() => setMode('manual')}
              className={`p-4 rounded-xl border-2 text-left transition-colors ${
                mode === 'manual' 
                  ? 'border-orange-500 bg-orange-50' 
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="text-2xl mb-2">📝</div>
              <div className="font-medium text-gray-800">手动上传</div>
              <div className="text-sm text-gray-500">手动填写内容，上传图片和音频</div>
            </button>
          </div>
        </div>
      )}

      {/* 表单 */}
      <div className="bg-white rounded-2xl shadow p-6">
        {error && (
          <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-lg text-sm">
            {error}
          </div>
        )}

        {mode === 'genai' && !isEditing ? (
          // GenAI 模式表单
          <>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">孩子名字 *</label>
              <input
                type="text"
                value={childName}
                onChange={e => setChildName(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                placeholder="如：小明"
              />
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">年龄</label>
              <select
                value={age}
                onChange={e => setAge(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
              >
                {[3, 4, 5, 6, 7, 8, 9, 10].map(a => (
                  <option key={a} value={a}>{a} 岁</option>
                ))}
              </select>
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">故事主题 *</label>
              <input
                type="text"
                value={theme}
                onChange={e => setTheme(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                placeholder="如：勇敢的小猫咪、太空冒险"
              />
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">兴趣爱好（可选）</label>
              <input
                type="text"
                value={interests}
                onChange={e => setInterests(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                placeholder="如：恐龙、画画、踢足球"
              />
            </div>
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-1">画风</label>
              <select
                value={artStyle}
                onChange={e => setArtStyle(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
              >
                <option value="Watercolor">水彩风格</option>
                <option value="Cartoon">卡通风格</option>
                <option value="Anime">日式动漫</option>
                <option value="3D Render">3D 渲染</option>
                <option value="Flat Illustration">扁平插画</option>
              </select>
            </div>
            <button
              onClick={handleGenAICreate}
              disabled={loading}
              className="w-full py-3 bg-orange-500 text-white font-bold rounded-xl hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? '正在生成中...' : '✨ 开始 AI 生成'}
            </button>
          </>
        ) : (
          // 手动模式 / 编辑模式 表单
          <>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">绘本标题 *</label>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                placeholder="如：小明的太空冒险"
              />
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">主角名字</label>
              <input
                type="text"
                value={childName}
                onChange={e => setChildName(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                placeholder="如：小明"
              />
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">故事主题</label>
              <input
                type="text"
                value={theme}
                onChange={e => setTheme(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                placeholder="如：太空冒险"
              />
            </div>
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-1">画风</label>
              <select
                value={artStyle}
                onChange={e => setArtStyle(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
              >
                <option value="Watercolor">水彩风格</option>
                <option value="Cartoon">卡通风格</option>
                <option value="Anime">日式动漫</option>
                <option value="3D Render">3D 渲染</option>
                <option value="Flat Illustration">扁平插画</option>
              </select>
            </div>

            {/* 手动上传提示 */}
            {!isEditing && (
              <div className="mb-6 p-4 bg-gray-50 rounded-lg text-sm text-gray-600">
                <p className="font-medium mb-2">📤 内容上传</p>
                <p>创建绘本后，您可以在编辑页面上传：</p>
                <ul className="list-disc list-inside mt-1 text-gray-500">
                  <li>封面图片</li>
                  <li>每页内容（文字、图片、音频）</li>
                </ul>
              </div>
            )}

            <button
              onClick={handleManualCreate}
              disabled={loading}
              className="w-full py-3 bg-blue-500 text-white font-bold rounded-xl hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? '保存中...' : (isEditing ? '💾 保存修改' : '📝 创建绘本')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

