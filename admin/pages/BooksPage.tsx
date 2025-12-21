/**
 * 绘本列表管理页面
 */

import React from 'react';
import { Book } from '@yuni-ai/core';

interface BooksPageProps {
  books: Book[];
  loading?: boolean;
  onRefresh: () => void;
  onPublish: (bookId: number) => void;
  onDelete: (bookId: number) => void;
  onEdit: (book: Book) => void;
}

// 状态标签颜色
const statusColors: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-600',
  reviewing: 'bg-yellow-100 text-yellow-700',
  published: 'bg-green-100 text-green-700',
  archived: 'bg-red-100 text-red-600',
};

// 状态中文名
const statusNames: Record<string, string> = {
  draft: '草稿',
  reviewing: '审核中',
  published: '已发布',
  archived: '已归档',
};

export function BooksPage({ books, loading, onRefresh, onPublish, onDelete, onEdit }: BooksPageProps) {
  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-800">绘本列表</h2>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
        >
          {loading ? '刷新中...' : '🔄 刷新'}
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12">
          <div className="text-4xl animate-bounce mb-4">📚</div>
          <p className="text-gray-500">加载中...</p>
        </div>
      ) : books.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-2xl shadow">
          <div className="text-4xl mb-4">📖</div>
          <p className="text-gray-500 mb-4">还没有绘本</p>
          <p className="text-sm text-gray-400">点击右上角「创建绘本」开始</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-medium text-gray-500">封面</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-gray-500">标题</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-gray-500">主题</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-gray-500">状态</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-gray-500">创建时间</th>
                <th className="px-6 py-4 text-right text-sm font-medium text-gray-500">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {books.map(book => (
                <tr key={book.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <div className="w-12 h-12 bg-gray-100 rounded-lg overflow-hidden">
                      {book.cover_url || book.coverImageUrl ? (
                        <img 
                          src={book.cover_url || book.coverImageUrl} 
                          alt="" 
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xl">📖</div>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-gray-800">{book.title}</div>
                    <div className="text-sm text-gray-500">{book.child_name || book.childName}</div>
                  </td>
                  <td className="px-6 py-4 text-gray-600">{book.theme}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColors[book.status || 'draft']}`}>
                      {statusNames[book.status || 'draft']}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {book.created_at ? new Date(book.created_at).toLocaleDateString() : '-'}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      {book.status !== 'published' && (
                        <button
                          onClick={() => onPublish(book.id)}
                          className="px-3 py-1 text-sm bg-green-50 text-green-600 rounded-lg hover:bg-green-100"
                        >
                          发布
                        </button>
                      )}
                      <button
                        onClick={() => onEdit(book)}
                        className="px-3 py-1 text-sm bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100"
                      >
                        编辑
                      </button>
                      <button
                        onClick={() => onDelete(book.id)}
                        className="px-3 py-1 text-sm bg-red-50 text-red-600 rounded-lg hover:bg-red-100"
                      >
                        删除
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
