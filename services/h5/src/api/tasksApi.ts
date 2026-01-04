/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.938Z
 * 原始路径: core/src/api/tasksApi.ts
 */
/**
 * 任务管理 API（管理后台专用）
 */

import { ApiClient } from './client';
import { GenerationTask, CreateTaskRequest, TaskListResponse } from '../types';

/**
 * 获取任务列表
 */
export async function listTasks(
  client: ApiClient,
  params?: { page?: number; page_size?: number; status?: string }
): Promise<TaskListResponse> {
  return client.get<TaskListResponse>('/api/admin/tasks', { params });
}

/**
 * 创建生成任务
 */
export async function createTask(
  client: ApiClient,
  data: CreateTaskRequest
): Promise<GenerationTask> {
  return client.post<GenerationTask>('/api/admin/tasks', data);
}

/**
 * 获取任务详情
 */
export async function getTask(
  client: ApiClient,
  taskId: number
): Promise<GenerationTask> {
  return client.get<GenerationTask>(`/api/admin/tasks/${taskId}`);
}

/**
 * 继续/重试任务（断点续传）
 */
export async function resumeTask(
  client: ApiClient,
  taskId: number
): Promise<GenerationTask> {
  return client.post<GenerationTask>(`/api/admin/tasks/${taskId}/resume`);
}

/**
 * 取消任务
 */
export async function cancelTask(
  client: ApiClient,
  taskId: number
): Promise<GenerationTask> {
  return client.post<GenerationTask>(`/api/admin/tasks/${taskId}/cancel`);
}

/**
 * 删除任务
 */
export async function deleteTask(
  client: ApiClient,
  taskId: number
): Promise<void> {
  return client.delete<void>(`/api/admin/tasks/${taskId}`);
}

