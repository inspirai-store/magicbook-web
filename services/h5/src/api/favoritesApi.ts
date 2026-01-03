/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.937Z
 * 原始路径: core/src/api/favoritesApi.ts
 */
/**
 * C 端收藏 API
 */

import { apiClient } from './client';
import { Book } from '../types';

// 收藏项
export interface Favorite {
  id: number;
  user_id: number;
  book_id: number;
  created_at: string;
}

// 收藏列表响应
export interface FavoritesResponse {
  favorites: Favorite[];
  books: Book[];
}

// 同步响应
export interface SyncFavoritesResponse extends FavoritesResponse {
  new_count: number;
  total_count: number;
}

/**
 * 获取用户收藏列表（需登录）
 */
export async function getFavorites(): Promise<FavoritesResponse> {
  const response = await apiClient.get<FavoritesResponse>('/api/c/favorites');
  return response;
}

/**
 * 添加收藏（需登录）
 */
export async function addFavorite(bookId: number): Promise<Favorite> {
  const response = await apiClient.post<Favorite>('/api/c/favorites', { book_id: bookId });
  return response;
}

/**
 * 取消收藏（需登录）
 */
export async function removeFavorite(bookId: number): Promise<void> {
  await apiClient.delete(`/api/c/favorites/${bookId}`);
}

/**
 * 同步本地收藏到服务器（需登录）
 * @param bookIds 本地收藏的绘本 ID 列表
 * @returns 合并后的完整收藏列表
 */
export async function syncFavorites(bookIds: number[]): Promise<SyncFavoritesResponse> {
  const response = await apiClient.post<SyncFavoritesResponse>('/api/c/favorites/sync', { book_ids: bookIds });
  return response;
}

