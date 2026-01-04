/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.939Z
 * 原始路径: core/src/api/booksApi.ts
 */
/**
 * 绘本管理 API（管理后台专用）
 */

import { ApiClient } from './client';

/**
 * 单页重新生成请求
 */
export interface RegeneratePageRequest {
  content_type: 'image' | 'audio_cn' | 'audio_en';
  prompt?: string;
  art_style?: string;
  voice?: string;
  character_ids?: number[];
}

/**
 * 单页重新生成响应
 */
export interface RegeneratePageResponse {
  type: string;
  page_num: number;
  image_url?: string;
  audio_url?: string;
}

/**
 * 重新生成单页内容
 */
export async function regeneratePageContent(
  client: ApiClient,
  bookId: number,
  pageNum: number,
  data: RegeneratePageRequest
): Promise<RegeneratePageResponse> {
  return client.post<RegeneratePageResponse>(
    `/api/admin/books/${bookId}/pages/${pageNum}/regenerate`,
    data
  );
}

/**
 * 检查修复绘本响应
 */
export interface CheckAndFixBookResponse {
  book_id: number;
  fixed_items: string[];
  errors: string[];
  success: boolean;
}

/**
 * 检查并修复绘本缺失的组件
 * - 检查并生成梗概（description）
 * - 检查并生成封面（cover_url）
 * - 检查并修复每一页的图片和音频
 */
export async function checkAndFixBook(
  client: ApiClient,
  bookId: number
): Promise<CheckAndFixBookResponse> {
  return client.post<CheckAndFixBookResponse>(
    `/api/admin/books/${bookId}/check-fix`,
    {}
  );
}

