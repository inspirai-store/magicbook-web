/**
 * C 端绘本 API（只读）
 */

import { apiClient } from './client';
import { Book, BookListResponse, BookContentResponse } from '../types';

/**
 * 绘本列表查询参数
 */
export interface BookListParams {
  page?: number;         // 页码，默认 1
  page_size?: number;    // 每页数量，默认 12
  age_range?: string;    // 年龄段筛选
  theme?: string;        // 主题筛选
  tag?: string;          // 标签筛选
  keyword?: string;      // 关键词搜索
}

/**
 * 获取已发布绘本列表（支持筛选、搜索、分页）
 */
export async function getPublishedBooks(params?: BookListParams): Promise<BookListResponse> {
  const response = await apiClient.get<BookListResponse>('/api/c/books', { params });
  return response;
}

/**
 * 获取单个已发布绘本详情（元数据）
 */
export async function getPublishedBook(id: number): Promise<Book> {
  const response = await apiClient.get<Book>(`/api/c/books/${id}`);
  return response;
}

/**
 * 获取已发布绘本内容（pages 数组，从 MinIO 读取）
 */
export async function getPublishedBookContent(id: number): Promise<BookContentResponse> {
  const response = await apiClient.get<BookContentResponse>(`/api/c/books/${id}/content`);
  return response;
}

