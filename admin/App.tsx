/**
 * Magic Book 管理后台
 * 功能：绘本管理（GenAI 生成 + 手动上传）、发布状态管理
 */

import React, { useState, useEffect } from 'react';
import { Book, ApiClient, setAccessToken } from '@yuni-ai/core';
import { LoginPage } from './pages/LoginPage';
import { BooksPage } from './pages/BooksPage';
import { CreateBookPage } from './pages/CreateBookPage';
import { AISettingsPage } from './pages/AISettingsPage';
import { Layout } from './components/Layout';

// 管理端 API 客户端
const adminApi = new ApiClient({
  baseUrl: import.meta.env.VITE_API_URL || 'http://localhost:13000',
  getAccessToken: () => localStorage.getItem('admin_token'),
});

export type AdminPage = 'books' | 'create' | 'edit' | 'ai-settings';

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('admin_token'));
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState<AdminPage>('books');
  const [editingBook, setEditingBook] = useState<Book | null>(null);

  // 加载绘本列表
  const loadBooks = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await adminApi.get<Book[]>('/api/admin/books');
      setBooks(data);
    } catch (error) {
      console.error('加载绘本失败:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadBooks();
    }
  }, [token]);

  const handleLogin = (newToken: string) => {
    localStorage.setItem('admin_token', newToken);
    setToken(newToken);
  };

  const handleLogout = () => {
    localStorage.removeItem('admin_token');
    setToken(null);
    setBooks([]);
  };

  // 发布绘本
  const handlePublish = async (bookId: number) => {
    try {
      await adminApi.post(`/api/admin/books/${bookId}/publish`, {});
      await loadBooks();
    } catch (error) {
      console.error('发布失败:', error);
      alert('发布失败');
    }
  };

  // 删除绘本
  const handleDelete = async (bookId: number) => {
    if (!confirm('确定要删除这本绘本吗？')) return;
    try {
      await adminApi.delete(`/api/admin/books/${bookId}`);
      await loadBooks();
    } catch (error) {
      console.error('删除失败:', error);
      alert('删除失败');
    }
  };

  // 创建绘本成功
  const handleCreateSuccess = () => {
    setCurrentPage('books');
    loadBooks();
  };

  if (!token) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return (
    <Layout 
      currentPage={currentPage} 
      onPageChange={setCurrentPage} 
      onLogout={handleLogout}
    >
      {currentPage === 'books' && (
        <BooksPage 
          books={books} 
          loading={loading}
          onRefresh={loadBooks}
          onPublish={handlePublish}
          onDelete={handleDelete}
          onEdit={(book) => { setEditingBook(book); setCurrentPage('edit'); }}
        />
      )}
      {currentPage === 'create' && (
        <CreateBookPage 
          adminApi={adminApi}
          onSuccess={handleCreateSuccess}
          onCancel={() => setCurrentPage('books')}
        />
      )}
      {currentPage === 'edit' && editingBook && (
        <CreateBookPage 
          adminApi={adminApi}
          editingBook={editingBook}
          onSuccess={handleCreateSuccess}
          onCancel={() => setCurrentPage('books')}
        />
      )}
      {currentPage === 'ai-settings' && (
        <AISettingsPage adminApi={adminApi} />
      )}
    </Layout>
  );
}
