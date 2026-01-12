/**
 * 导入任务 API（管理后台专用）
 */

import { ApiClient } from './client';
import {
  ImportTask,
  ImportTaskItem,
  ImportTaskListResponse,
  CleanupImportTaskResponse,
} from '../types';

/**
 * 创建导入任务
 * @param client API 客户端
 * @param file ZIP 文件
 */
export async function createImportTask(
  client: ApiClient,
  file: File
): Promise<ImportTask> {
  const formData = new FormData();
  formData.append('file', file);
  return client.post<ImportTask>('/api/admin/import-tasks', formData);
}

/**
 * 获取导入任务列表
 */
export async function listImportTasks(
  client: ApiClient,
  params?: { page?: number; page_size?: number }
): Promise<ImportTaskListResponse> {
  return client.get<ImportTaskListResponse>('/api/admin/import-tasks', { params });
}

/**
 * 获取导入任务详情（含子项）
 */
export async function getImportTask(
  client: ApiClient,
  taskId: number
): Promise<ImportTask> {
  return client.get<ImportTask>(`/api/admin/import-tasks/${taskId}`);
}

/**
 * 取消导入任务
 */
export async function cancelImportTask(
  client: ApiClient,
  taskId: number
): Promise<{ message: string; id: number; status: string }> {
  return client.post<{ message: string; id: number; status: string }>(
    `/api/admin/import-tasks/${taskId}/cancel`
  );
}

/**
 * 清理导入任务
 */
export async function cleanupImportTask(
  client: ApiClient,
  taskId: number
): Promise<CleanupImportTaskResponse> {
  return client.post<CleanupImportTaskResponse>(
    `/api/admin/import-tasks/${taskId}/cleanup`
  );
}

/**
 * 重试导入任务子项
 */
export async function retryImportTaskItem(
  client: ApiClient,
  taskId: number,
  itemId: number
): Promise<{ message: string; item_id: number; status: string }> {
  return client.post<{ message: string; item_id: number; status: string }>(
    `/api/admin/import-tasks/${taskId}/items/${itemId}/retry`
  );
}
