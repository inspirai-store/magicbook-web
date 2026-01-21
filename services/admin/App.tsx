/**
 * Magic Book 管理后台
 * 功能：绘本管理（GenAI 生成 + 手动上传）、发布状态管理
 */

import { useState, useEffect } from 'react';
import { Book, ApiClient, getApiBaseUrl } from './src/core';
import { LoginPage } from './pages/LoginPage';
import { BooksPage } from './pages/BooksPage';
import { CreateBookPage } from './pages/CreateBookPage';
import { AISettingsPage } from './pages/AISettingsPage';
import { PromptTemplatesPage } from './pages/PromptTemplatesPage';
import { TasksPage } from './pages/TasksPage';
import { CharactersPage } from './pages/CharactersPage';
import { BatchTasksPage } from './pages/BatchTasksPage';
import { ImportTasksPage } from './pages/ImportTasksPage';
import { TagsPage } from './pages/TagsPage';
import { APITestPage } from './pages/APITestPage';
import { Layout } from './components/Layout';
import TunnelEndpointsPage from './src/pages/TunnelEndpointsPage';
import { ModelTestPage } from './src/pages/ModelTestPage';
import { ModelTestHistoryPage } from './src/pages/ModelTestPage/HistoryPage';
import { VoiceManagePage } from './src/pages/VoiceManagePage';
import { ToastProvider, ToastContainer, useToastContext } from './src/components/Toast';
import { ConfirmProvider, useConfirm } from './src/components/ConfirmDialog';

// 管理端 API 客户端（使用动态 API 地址）
const adminApi = new ApiClient({
  baseUrl: getApiBaseUrl(),
  getAccessToken: () => localStorage.getItem('admin_token'),
});

export type AdminPage = 'books' | 'create' | 'edit' | 'characters' | 'tasks' | 'batch-tasks' | 'import-tasks' | 'ai-settings' | 'prompt-templates' | 'tags' | 'api-test' | 'tunnel-endpoints' | 'model-test' | 'model-test-history' | 'voices';

// 应用内容组件（使用 hooks）
function AppContent() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('admin_token'));
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState<AdminPage>('books');
  const [editingBook, setEditingBook] = useState<Book | null>(null);

  const toast = useToastContext();
  const confirm = useConfirm();

  // 加载绘本列表
  const loadBooks = async () => {
    if (!token) return [];
    setLoading(true);
    try {
      const data = await adminApi.get<Book[]>('/api/admin/books');
      setBooks(data);
      return data;
    } catch (error) {
      console.error('加载绘本失败:', error);
      return [];
    } finally {
      setLoading(false);
    }
  };

  // 注册认证失败处理器
  useEffect(() => {
    adminApi.setUnauthorizedHandler(() => {
      // 清除 token 并重置状态，自动跳转到登录页
      localStorage.removeItem('admin_token');
      setToken(null);
      setBooks([]);
      toast.addToast('warning', '登录已过期，请重新登录');
    });
  }, [toast]);

  useEffect(() => {
    if (token) {
      loadBooks();
    }
  }, [token]);

  // 每次切换到 books 页面时刷新数据
  useEffect(() => {
    if (token && currentPage === 'books') {
      loadBooks();
    }
  }, [currentPage]);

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
      toast.addToast('error', '发布失败');
    }
  };

  // 删除绘本
  const handleDelete = async (bookId: number) => {
    const confirmed = await confirm({
      title: '删除确认',
      message: '确定要删除这本绘本吗？',
      confirmType: 'danger',
    });
    if (!confirmed) return;
    try {
      await adminApi.delete(`/api/admin/books/${bookId}`);
      await loadBooks();
    } catch (error) {
      console.error('删除失败:', error);
      toast.addToast('error', '删除失败');
    }
  };

  // 批量删除绘本
  const handleBatchDelete = async (bookIds: number[]) => {
    try {
      await Promise.all(bookIds.map(id => adminApi.delete(`/api/admin/books/${id}`)));
      await loadBooks();
    } catch (error) {
      console.error('批量删除失败:', error);
      toast.addToast('error', '部分绘本删除失败，请重试');
      await loadBooks();
    }
  };

  // 批量发布绘本
  const handleBatchPublish = async (bookIds: number[]) => {
    try {
      await Promise.all(bookIds.map(id => adminApi.post(`/api/admin/books/${id}/publish`, {})));
      await loadBooks();
    } catch (error) {
      console.error('批量发布失败:', error);
      toast.addToast('error', '部分绘本发布失败，请重试');
      await loadBooks();
    }
  };

  // 批量修复绘本
  const handleBatchCheckFix = async (bookIds: number[]) => {
    try {
      await Promise.all(bookIds.map(id => adminApi.post(`/api/admin/books/${id}/check-fix`, {})));
      toast.addToast('success', '批量修复任务已提交');
      await loadBooks();
    } catch (error) {
      console.error('批量修复失败:', error);
      toast.addToast('error', '部分绘本修复失败');
      await loadBooks();
    }
  };

  // 创建绘本成功（直接生成模式）
  const handleCreateSuccess = () => {
    setCurrentPage('books');
    loadBooks();
  };

  // 任务创建成功，跳转到任务列表
  const handleTaskCreated = () => {
    setCurrentPage('tasks');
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
          adminApi={adminApi}
          onRefresh={loadBooks}
          onPublish={handlePublish}
          onDelete={handleDelete}
          onBatchDelete={handleBatchDelete}
          onBatchPublish={handleBatchPublish}
          onBatchCheckFix={handleBatchCheckFix}
          onEdit={(book) => { setEditingBook(book); setCurrentPage('edit'); }}
        />
      )}
      {currentPage === 'create' && (
        <CreateBookPage 
          adminApi={adminApi}
          onSuccess={handleCreateSuccess}
          onTaskCreated={handleTaskCreated}
          onCancel={() => setCurrentPage('books')}
        />
      )}
      {currentPage === 'edit' && editingBook && (
        <CreateBookPage 
          adminApi={adminApi}
          editingBook={editingBook}
          onSuccess={handleCreateSuccess}
          onTaskCreated={handleTaskCreated}
          onCancel={() => setCurrentPage('books')}
        />
      )}
      {currentPage === 'characters' && (
        <CharactersPage adminApi={adminApi} />
      )}
      {currentPage === 'tasks' && (
        <TasksPage 
          adminApi={adminApi}
          onViewBook={async (bookId) => {
            // 可以跳转到编辑页面查看书籍
            let book = books.find(b => b.id === bookId);
            if (!book) {
              // 刷新列表后再尝试，使用 loadBooks 的返回值避免闭包中的 stale books
              const updatedBooks = await loadBooks();
              book = updatedBooks.find(b => b.id === bookId);
            }
            if (book) {
              setEditingBook(book);
              setCurrentPage('edit');
            }
          }}
        />
      )}
      {currentPage === 'batch-tasks' && (
        <BatchTasksPage
          adminApi={adminApi}
          onViewBook={async (bookId) => {
            let book = books.find(b => b.id === bookId);
            if (!book) {
              const updatedBooks = await loadBooks();
              book = updatedBooks.find(b => b.id === bookId);
            }
            if (book) {
              setEditingBook(book);
              setCurrentPage('edit');
            }
          }}
        />
      )}
      {currentPage === 'import-tasks' && (
        <ImportTasksPage
          adminApi={adminApi}
          onViewBook={async (bookId) => {
            let book = books.find(b => b.id === bookId);
            if (!book) {
              const updatedBooks = await loadBooks();
              book = updatedBooks.find(b => b.id === bookId);
            }
            if (book) {
              setEditingBook(book);
              setCurrentPage('edit');
            }
          }}
        />
      )}
      {currentPage === 'ai-settings' && (
        <AISettingsPage adminApi={adminApi} />
      )}
      {currentPage === 'prompt-templates' && (
        <PromptTemplatesPage adminApi={adminApi} />
      )}
      {currentPage === 'tags' && (
        <TagsPage adminApi={adminApi} />
      )}
      {currentPage === 'api-test' && (
        <APITestPage />
      )}
      {currentPage === 'tunnel-endpoints' && (
        <TunnelEndpointsPage client={adminApi} />
      )}
      {currentPage === 'model-test' && (
        <ModelTestPage client={adminApi} />
      )}
      {currentPage === 'model-test-history' && (
        <ModelTestHistoryPage client={adminApi} />
      )}
      {currentPage === 'voices' && (
        <VoiceManagePage client={adminApi} />
      )}
    </Layout>
  );
}

// 根组件（包含 Providers）
export default function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <ToastContainer />
        <AppContent />
      </ConfirmProvider>
    </ToastProvider>
  );
}
