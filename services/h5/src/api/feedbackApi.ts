/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.938Z
 * 原始路径: core/src/api/feedbackApi.ts
 */
/**
 * 反馈 API（H5 绘本反馈功能）
 * 
 * 提供用户对绘本的反馈功能：
 * - 提交反馈（喜欢/不喜欢 + 标签）
 * - 获取用户反馈历史
 */

import { apiClient } from './client';
import type { FeedbackRecord, FeedbackParams, FeedbackListResponse } from '../types';

/**
 * 提交绘本反馈
 * @param params 反馈参数（bookId, isLiked, tags）
 */
export async function submitFeedback(params: FeedbackParams): Promise<void> {
  await apiClient.post('/api/c/feedback', {
    book_id: params.book_id,
    is_liked: params.is_liked,
    tags: params.tags,
  });
}

/**
 * 获取用户反馈历史
 * @param page 页码（默认 1）
 * @param pageSize 每页数量（默认 20）
 */
export async function getFeedbackHistory(
  page: number = 1,
  pageSize: number = 20
): Promise<FeedbackListResponse> {
  return apiClient.get<FeedbackListResponse>('/api/c/feedback/history', {
    params: { page, page_size: pageSize },
  });
}

/**
 * 获取指定绘本的用户反馈
 * @param bookId 绘本 ID
 */
export async function getBookFeedback(bookId: number): Promise<FeedbackRecord | null> {
  try {
    return await apiClient.get<FeedbackRecord>(`/api/c/feedback/book/${bookId}`);
  } catch (error: any) {
    // 如果返回 404，表示该绘本没有反馈记录
    if (error.status === 404) {
      return null;
    }
    throw error;
  }
}

