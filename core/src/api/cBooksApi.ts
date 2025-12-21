/**
 * C 端绘本 API（只读）
 */

import { apiClient } from './client';
import { Book } from '../types';

/**
 * 获取已发布绘本列表
 */
export async function getPublishedBooks(): Promise<Book[]> {
  const response = await apiClient.get<Book[]>('/api/c/books');
  return response;
}

/**
 * 获取单个已发布绘本详情
 */
export async function getPublishedBook(id: number): Promise<Book> {
  const response = await apiClient.get<Book>(`/api/c/books/${id}`);
  return response;
}

