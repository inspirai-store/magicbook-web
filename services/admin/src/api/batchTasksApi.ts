/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.941Z
 * 原始路径: core/src/api/batchTasksApi.ts
 */
/**
 * 批任务 API（管理后台专用）
 */

import { ApiClient } from './client';
import {
  BatchTask,
  BatchTaskDetailResponse,
  BatchTaskListResponse,
  CreateBatchTaskRequest,
} from '../types';

/**
 * 获取批任务列表
 */
export async function listBatchTasks(
  client: ApiClient,
  params?: { page?: number; page_size?: number; status?: string; type?: string }
): Promise<BatchTaskListResponse> {
  return client.get<BatchTaskListResponse>('/api/admin/batch-tasks', { params });
}

/**
 * 创建批任务
 */
export async function createBatchTask(
  client: ApiClient,
  data: CreateBatchTaskRequest
): Promise<BatchTask> {
  return client.post<BatchTask>('/api/admin/batch-tasks', data);
}

/**
 * 获取批任务详情（含子项）
 */
export async function getBatchTask(
  client: ApiClient,
  batchTaskId: number
): Promise<BatchTaskDetailResponse> {
  return client.get<BatchTaskDetailResponse>(`/api/admin/batch-tasks/${batchTaskId}`);
}

/**
 * 恢复批任务
 */
export async function resumeBatchTask(
  client: ApiClient,
  batchTaskId: number
): Promise<BatchTask> {
  return client.post<BatchTask>(`/api/admin/batch-tasks/${batchTaskId}/resume`);
}

/**
 * 取消批任务
 */
export async function cancelBatchTask(
  client: ApiClient,
  batchTaskId: number
): Promise<BatchTask> {
  return client.post<BatchTask>(`/api/admin/batch-tasks/${batchTaskId}/cancel`);
}

/**
 * 删除批任务
 */
export async function deleteBatchTask(
  client: ApiClient,
  batchTaskId: number
): Promise<{ message: string }> {
  return client.delete<{ message: string }>(`/api/admin/batch-tasks/${batchTaskId}`);
}

/**
 * 重试单个失败子项
 */
export async function retryBatchTaskItem(
  client: ApiClient,
  batchTaskId: number,
  itemId: number
): Promise<unknown> {
  return client.post(`/api/admin/batch-tasks/${batchTaskId}/items/${itemId}/retry`);
}

/**
 * 跳过失败子项
 */
export async function skipBatchTaskItem(
  client: ApiClient,
  batchTaskId: number,
  itemId: number
): Promise<unknown> {
  return client.post(`/api/admin/batch-tasks/${batchTaskId}/items/${itemId}/skip`);
}
