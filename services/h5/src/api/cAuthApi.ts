/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.937Z
 * 原始路径: core/src/api/cAuthApi.ts
 */
/**
 * C 端用户认证 API
 */

import { apiClient } from './client';

// C 端用户
export interface CUser {
  id: number;
  open_id: string;
  union_id?: string;
  platform: 'wechat' | 'douyin' | 'mock';
  nickname: string;
  avatar_url?: string;
  phone?: string;
  created_at: string;
  updated_at: string;
}

// Mock 微信授权请求
export interface MockWechatRequest {
  nickname?: string;
  avatar_url?: string;
}

// 认证响应
export interface CAuthResponse {
  token: string;
  user: CUser;
}

/**
 * Mock 微信授权登录
 */
export async function mockWechatAuth(req?: MockWechatRequest): Promise<CAuthResponse> {
  const response = await apiClient.post<CAuthResponse>('/api/c/auth/mock-wechat', req || {});
  return response;
}

/**
 * 获取当前 C 端用户信息
 */
export async function getCUserProfile(): Promise<CUser> {
  const response = await apiClient.get<CUser>('/api/c/user/profile');
  return response;
}

/**
 * 更新 C 端用户信息
 */
export async function updateCUserProfile(data: { nickname?: string; avatar_url?: string }): Promise<CUser> {
  const response = await apiClient.put<CUser>('/api/c/user/profile', data);
  return response;
}

