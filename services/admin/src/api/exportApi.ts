/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.941Z
 * 原始路径: core/src/api/exportApi.ts
 */
/**
 * 导入导出 API
 */

import { ApiClient } from './client';

/**
 * 导出单个绘本
 * @returns 返回 ZIP 文件的 Blob
 */
export async function exportBook(
  client: ApiClient,
  bookId: number
): Promise<Blob> {
  return client.get<Blob>(`/api/admin/books/${bookId}/export`);
}

/**
 * 批量导出绘本
 * @param bookIds 绘本 ID 列表
 * @returns 返回 ZIP 文件的 Blob
 */
export async function exportBooks(
  client: ApiClient,
  bookIds: number[]
): Promise<Blob> {
  return client.post<Blob>(`/api/admin/books/export`, { ids: bookIds });
}

/**
 * 导入绘本
 * @param file ZIP 文件
 */
export async function importBooks(
  client: ApiClient,
  file: File
): Promise<{ message: string; success_count: number; errors: string[] }> {
  const formData = new FormData();
  formData.append('file', file);
  return client.post('/api/admin/books/import', formData);
}

/**
 * 导出单个角色
 * @returns 返回 ZIP 文件的 Blob
 */
export async function exportCharacter(
  client: ApiClient,
  characterId: number
): Promise<Blob> {
  return client.get<Blob>(`/api/admin/characters/${characterId}/export`);
}

/**
 * 批量导出角色
 * @param characterIds 角色 ID 列表
 * @returns 返回 ZIP 文件的 Blob
 */
export async function exportCharacters(
  client: ApiClient,
  characterIds: number[]
): Promise<Blob> {
  return client.post<Blob>(`/api/admin/characters/export`, { ids: characterIds });
}

/**
 * 导入角色
 * @param file ZIP 文件
 */
export async function importCharacters(
  client: ApiClient,
  file: File
): Promise<{ message: string; success_count: number; errors: string[] }> {
  const formData = new FormData();
  formData.append('file', file);
  return client.post('/api/admin/characters/import', formData);
}



