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

