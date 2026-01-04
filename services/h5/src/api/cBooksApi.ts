/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.937Z
 * 原始路径: core/src/api/cBooksApi.ts
 */
/**
 * C 端绘本 API（只读）
 */

import { apiClient } from './client';
import { Book, BookListResponse, BookContentResponse, Page, PageSlot } from '../types';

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
 * 获取已发布绘本内容（插槽 URL 列表）
 */
export async function getPublishedBookContent(id: number): Promise<BookContentResponse> {
  const response = await apiClient.get<BookContentResponse>(`/api/c/books/${id}/content`);
  return response;
}

/**
 * 从插槽 URL 获取单页内容
 * @param slot 页面插槽信息
 * @returns 完整的 Page 对象
 */
export async function fetchPageFromSlot(slot: PageSlot): Promise<Page> {
  // 1. 获取文本数据（必需）
  const textResponse = await fetch(slot.text_url);
  if (!textResponse.ok) {
    throw new Error(`获取页面文本失败: ${textResponse.status}`);
  }
  const textData = await textResponse.json();
  
  const page: Page = {
    textCn: textData.textCn || '',
    textEn: textData.textEn || '',
    imagePrompt: textData.imagePrompt || '',
  };
  
  // 2. 获取图片（可选，如果404则跳过）
  if (slot.image_url) {
    try {
      const imageResponse = await fetch(slot.image_url, { method: 'HEAD' });
      if (imageResponse.ok) {
        // 图片存在，直接使用 URL
        page.imageUrl = slot.image_url;
      }
    } catch (err) {
      console.warn('图片不存在，跳过:', slot.image_url);
    }
  }
  
  // 3. 获取中文音频（可选，如果404则跳过）
  if (slot.audio_cn_url) {
    try {
      const audioCnResponse = await fetch(slot.audio_cn_url);
      if (audioCnResponse.ok) {
        const audioCnBlob = await audioCnResponse.blob();
        const audioCnBase64 = await blobToBase64(audioCnBlob);
        page.audioDataCn = audioCnBase64;
      }
    } catch (err) {
      console.warn('中文音频不存在，跳过:', slot.audio_cn_url);
    }
  }
  
  // 4. 获取英文音频（可选，如果404则跳过）
  if (slot.audio_en_url) {
    try {
      const audioEnResponse = await fetch(slot.audio_en_url);
      if (audioEnResponse.ok) {
        const audioEnBlob = await audioEnResponse.blob();
        const audioEnBase64 = await blobToBase64(audioEnBlob);
        page.audioDataEn = audioEnBase64;
      }
    } catch (err) {
      console.warn('英文音频不存在，跳过:', slot.audio_en_url);
    }
  }
  
  return page;
}

/**
 * Blob 转 Data URL（保留完整格式，包含 MIME 类型）
 * 返回格式：data:audio/mpeg;base64,xxx
 */
async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        // 保留完整的 Data URL 格式，便于识别音频格式
        resolve(reader.result);
      } else {
        reject(new Error('读取 Blob 失败'));
      }
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * 批量获取多页内容（并发）
 * @param slots 插槽数组
 * @param indices 要获取的页码索引数组（0-based），如果不提供则获取所有页
 * @returns 页面内容映射（索引 -> Page）
 */
export async function fetchPagesFromSlots(
  slots: PageSlot[], 
  indices?: number[]
): Promise<Map<number, Page>> {
  const results = new Map<number, Page>();
  const targetIndices = indices || slots.map((_, i) => i);
  
  // 并发获取
  const promises = targetIndices.map(async (index) => {
    if (index < 0 || index >= slots.length) return;
    try {
      const page = await fetchPageFromSlot(slots[index]);
      results.set(index, page);
    } catch (err) {
      console.error(`获取第 ${index + 1} 页失败:`, err);
    }
  });
  
  await Promise.all(promises);
  return results;
}


