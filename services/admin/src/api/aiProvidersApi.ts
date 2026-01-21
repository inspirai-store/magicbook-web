/**
 * AI 提供商管理 API
 */

import { ApiClient } from './client';

// AI 提供商类型
export interface AIProvider {
  id: number;
  name: string;
  display_name: string;
  has_api_key: boolean;
  api_key?: string; // 完整 API Key（用于显示和复制）
  api_base_url: string;
  is_enabled: boolean;
  use_tunnel: boolean;
  tunnel_endpoint_ids: string;
  last_test_at?: string;
  last_test_status?: string;
  last_test_error?: string;
}

// 更新提供商请求
export interface UpdateProviderRequest {
  api_key?: string;
  api_base_url?: string;
  is_enabled?: boolean;
  use_tunnel?: boolean;
  tunnel_endpoint_ids?: string;
}

// 连接测试结果
export interface ConnectionTestResult {
  success: boolean;
  latency: number; // 毫秒
  error?: string;
}

// Provider 连接测试响应
export interface TestProviderConnectionResponse {
  direct_test?: ConnectionTestResult;
  tunnel_test?: ConnectionTestResult;
}

/**
 * 获取所有 AI 提供商
 */
export async function getAIProviders(client: ApiClient): Promise<{ providers: AIProvider[] }> {
  return client.get<{ providers: AIProvider[] }>('/api/admin/ai/providers');
}

/**
 * 更新 AI 提供商
 */
export async function updateAIProvider(
  client: ApiClient,
  id: number,
  data: UpdateProviderRequest
): Promise<{ message: string }> {
  return client.put<{ message: string }>(`/api/admin/ai/providers/${id}`, data);
}

/**
 * 测试 Provider 连接
 * @param testType 测试类型: direct（直连）、tunnel（隧道）、all（全部）
 */
export async function testProviderConnection(
  client: ApiClient,
  id: number,
  testType: 'direct' | 'tunnel' | 'all' = 'all'
): Promise<TestProviderConnectionResponse> {
  return client.post<TestProviderConnectionResponse>(
    `/api/admin/ai/providers/${id}/test-connection`,
    { test_type: testType }
  );
}
