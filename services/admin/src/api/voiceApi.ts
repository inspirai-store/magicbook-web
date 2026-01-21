/**
 * 声音复刻管理 API
 */

import { ApiClient } from './client';

// 音色状态
export type VoiceStatus = 'pending' | 'active' | 'failed';

// 复刻音色类型
export interface VoiceClone {
  id: number;
  name: string;
  description: string;
  voice_id: string;
  target_model: string;
  audio_url: string;
  duration: number;
  status: VoiceStatus;
  error_message?: string;
  created_at: string;
  updated_at: string;
}

// 创建音色请求
export interface CreateVoiceRequest {
  name: string;
  description?: string;
  audio_base64: string; // base64 音频数据（可包含 data URL 前缀）
  target_model?: string; // 默认 qwen3-tts-vc
}

// 更新音色请求
export interface UpdateVoiceRequest {
  name?: string;
  description?: string;
}

// 列表响应
export interface VoiceListResponse {
  voices: VoiceClone[];
}

// 创建响应
export interface CreateVoiceResponse {
  message: string;
  voice: VoiceClone;
}

/**
 * 获取所有音色列表
 */
export async function listVoices(client: ApiClient): Promise<VoiceClone[]> {
  const response = await client.get<VoiceListResponse>('/api/admin/voices');
  return response.voices || [];
}

/**
 * 获取可用音色列表（仅 active 状态）
 */
export async function listActiveVoices(client: ApiClient): Promise<VoiceClone[]> {
  const response = await client.get<VoiceListResponse>('/api/admin/voices/active');
  return response.voices || [];
}

/**
 * 获取单个音色
 */
export async function getVoice(client: ApiClient, id: number): Promise<VoiceClone> {
  return client.get<VoiceClone>(`/api/admin/voices/${id}`);
}

/**
 * 创建音色
 */
export async function createVoice(
  client: ApiClient,
  data: CreateVoiceRequest
): Promise<CreateVoiceResponse> {
  return client.post<CreateVoiceResponse>('/api/admin/voices', data);
}

/**
 * 更新音色
 */
export async function updateVoice(
  client: ApiClient,
  id: number,
  data: UpdateVoiceRequest
): Promise<VoiceClone> {
  return client.put<VoiceClone>(`/api/admin/voices/${id}`, data);
}

/**
 * 删除音色
 */
export async function deleteVoice(client: ApiClient, id: number): Promise<void> {
  return client.delete<void>(`/api/admin/voices/${id}`);
}
