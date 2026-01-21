/**
 * 隧道节点管理 API
 */

import { ApiClient } from './client';

// 隧道节点类型
export interface TunnelEndpoint {
  id: number;
  name: string;
  endpoint: string;
  api_key?: string;
  priority: number;
  is_enabled: boolean;
  region: string;
  is_healthy: boolean;
  last_check_at?: string;
  last_check_error?: string;
  fail_count: number;
  created_at: string;
  updated_at: string;
}

// 创建隧道节点请求
export interface CreateTunnelEndpointRequest {
  name: string;
  endpoint: string;
  api_key: string;
  priority?: number;
  is_enabled?: boolean;
  region?: string;
}

// 更新隧道节点请求
export interface UpdateTunnelEndpointRequest {
  name?: string;
  endpoint?: string;
  api_key?: string;
  priority?: number;
  is_enabled?: boolean;
  region?: string;
}

// 测试节点响应
export interface TestTunnelEndpointResponse {
  success: boolean;
  latency: number; // 毫秒
  error?: string;
}

// 批量更新请求
export interface BatchUpdateTunnelEndpointsRequest {
  ids: number[];
  is_enabled?: boolean;
}

/**
 * 获取所有隧道节点
 */
export async function listTunnelEndpoints(client: ApiClient): Promise<TunnelEndpoint[]> {
  const response = await client.get<{ endpoints: TunnelEndpoint[] }>('/api/admin/tunnel-endpoints');
  return response.endpoints || [];
}

/**
 * 获取单个隧道节点
 */
export async function getTunnelEndpoint(client: ApiClient, id: number): Promise<TunnelEndpoint> {
  return client.get<TunnelEndpoint>(`/api/admin/tunnel-endpoints/${id}`);
}

/**
 * 创建隧道节点
 */
export async function createTunnelEndpoint(
  client: ApiClient,
  data: CreateTunnelEndpointRequest
): Promise<TunnelEndpoint> {
  return client.post<TunnelEndpoint>('/api/admin/tunnel-endpoints', data);
}

/**
 * 更新隧道节点
 */
export async function updateTunnelEndpoint(
  client: ApiClient,
  id: number,
  data: UpdateTunnelEndpointRequest
): Promise<TunnelEndpoint> {
  return client.put<TunnelEndpoint>(`/api/admin/tunnel-endpoints/${id}`, data);
}

/**
 * 删除隧道节点
 */
export async function deleteTunnelEndpoint(client: ApiClient, id: number): Promise<void> {
  return client.delete<void>(`/api/admin/tunnel-endpoints/${id}`);
}

/**
 * 测试隧道节点连接
 */
export async function testTunnelEndpoint(
  client: ApiClient,
  id: number,
  provider?: string
): Promise<TestTunnelEndpointResponse> {
  return client.post<TestTunnelEndpointResponse>(`/api/admin/tunnel-endpoints/${id}/test`, {
    provider,
  });
}

/**
 * 批量更新隧道节点
 */
export async function batchUpdateTunnelEndpoints(
  client: ApiClient,
  data: BatchUpdateTunnelEndpointsRequest
): Promise<{ message: string; updated_count: number }> {
  return client.put<{ message: string; updated_count: number }>(
    '/api/admin/tunnel-endpoints/batch',
    data
  );
}
