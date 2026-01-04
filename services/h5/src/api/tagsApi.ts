/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.939Z
 * 原始路径: core/src/api/tagsApi.ts
 */
import { ApiClient } from './client';
import { Tag } from '../types';

/**
 * 获取标签列表
 */
export async function listTags(client: ApiClient, category?: string): Promise<{ tags: Tag[] }> {
  const params: any = {};
  if (category) params.category = category;
  return client.get('/api/admin/tags', params);
}

/**
 * 创建标签
 */
export async function createTag(client: ApiClient, data: { name: string; category: string }): Promise<Tag> {
  return client.post('/api/admin/tags', data);
}

/**
 * 更新标签
 */
export async function updateTag(client: ApiClient, id: number, data: { name?: string; category?: string }): Promise<Tag> {
  return client.put(`/api/admin/tags/${id}`, data);
}

/**
 * 删除标签
 */
export async function deleteTag(client: ApiClient, id: number): Promise<void> {
  return client.delete(`/api/admin/tags/${id}`);
}

