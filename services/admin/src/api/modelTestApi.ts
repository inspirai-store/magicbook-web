/**
 * 模型对比测试 API
 */

import { ApiClient } from './client';

// ================== 类型定义 ==================

// 模型选择
export interface ModelSelection {
  provider_id: number;
  model_id: string;
}

// 场景类型
export type Scene = 'text' | 'image' | 'audio' | 'image_edit';

// 执行测试请求
export interface RunTestRequest {
  scene: Scene;
  input_content: string;
  source_image_url?: string; // 图像编辑时必填
  character_ids?: number[];  // 角色参考图 IDs（image 场景可选）
  voice_id?: string;         // 复刻音色 ID（audio 场景可选，使用自定义音色时必填）
  models: ModelSelection[];
  test_case_id?: number;
}

// 测试结果
export interface ModelTestResult {
  id: number;
  session_id: number;
  provider_id: number;
  provider_name: string;
  model_id: string;
  model_name: string;
  output_content: string;
  output_type: 'text' | 'image_url' | 'audio_url';
  latency_ms: number;
  status: 'success' | 'error' | 'timeout';
  error_message?: string;
  label?: string;
  note?: string;
  created_at: string;
}

// 测试会话
export interface ModelTestSession {
  id: number;
  scene: Scene;
  input_type: 'manual' | 'test_case';
  input_content: string;
  test_case_id?: number;
  created_at: string;
  results?: ModelTestResult[];
  test_case?: ModelTestCase;
}

// 测试用例
export interface ModelTestCase {
  id: number;
  name: string;
  scene: Scene;
  content: string;
  created_at: string;
  updated_at: string;
}

// 评判请求
export interface EvaluateRequest {
  label: 'excellent' | 'good' | 'acceptable' | 'poor' | '';
  note?: string;
}

// 创建测试用例请求
export interface CreateTestCaseRequest {
  name: string;
  scene: Scene;
  content: string;
}

// 从会话创建用例请求
export interface FromSessionRequest {
  name: string;
}

// 分页列表响应
export interface ListSessionsResponse {
  total: number;
  page: number;
  pageSize: number;
  sessions: ModelTestSession[];
}

// ================== API 函数 ==================

/**
 * 执行模型对比测试
 */
export async function runTest(
  client: ApiClient,
  data: RunTestRequest
): Promise<{ session_id: number; results: ModelTestResult[] }> {
  return client.post<{ session_id: number; results: ModelTestResult[] }>(
    '/api/admin/model-test/run',
    data
  );
}

/**
 * 评判测试结果
 */
export async function evaluateResult(
  client: ApiClient,
  resultId: number,
  data: EvaluateRequest
): Promise<ModelTestResult> {
  return client.put<ModelTestResult>(
    `/api/admin/model-test/results/${resultId}/evaluate`,
    data
  );
}

/**
 * 重新测试单个结果
 */
export async function retestResult(
  client: ApiClient,
  resultId: number
): Promise<ModelTestResult> {
  return client.post<ModelTestResult>(
    `/api/admin/model-test/results/${resultId}/retest`,
    {}
  );
}

/**
 * 获取测试会话列表
 */
export async function listSessions(
  client: ApiClient,
  params?: {
    scene?: string;
    start_date?: string;
    end_date?: string;
    page?: number;
    page_size?: number;
  }
): Promise<ListSessionsResponse> {
  const query = new URLSearchParams();
  if (params?.scene) query.set('scene', params.scene);
  if (params?.start_date) query.set('start_date', params.start_date);
  if (params?.end_date) query.set('end_date', params.end_date);
  if (params?.page) query.set('page', String(params.page));
  if (params?.page_size) query.set('page_size', String(params.page_size));

  const queryString = query.toString();
  const url = `/api/admin/model-test/sessions${queryString ? `?${queryString}` : ''}`;
  return client.get<ListSessionsResponse>(url);
}

/**
 * 获取测试会话详情
 */
export async function getSession(
  client: ApiClient,
  sessionId: number
): Promise<ModelTestSession> {
  return client.get<ModelTestSession>(`/api/admin/model-test/sessions/${sessionId}`);
}

/**
 * 删除测试会话
 */
export async function deleteSession(
  client: ApiClient,
  sessionId: number
): Promise<{ message: string }> {
  return client.delete<{ message: string }>(`/api/admin/model-test/sessions/${sessionId}`);
}

/**
 * 获取测试用例列表
 */
export async function listTestCases(
  client: ApiClient,
  params?: { scene?: string; keyword?: string }
): Promise<{ cases: ModelTestCase[] }> {
  const query = new URLSearchParams();
  if (params?.scene) query.set('scene', params.scene);
  if (params?.keyword) query.set('keyword', params.keyword);

  const queryString = query.toString();
  const url = `/api/admin/model-test/cases${queryString ? `?${queryString}` : ''}`;
  return client.get<{ cases: ModelTestCase[] }>(url);
}

/**
 * 创建测试用例
 */
export async function createTestCase(
  client: ApiClient,
  data: CreateTestCaseRequest
): Promise<ModelTestCase> {
  return client.post<ModelTestCase>('/api/admin/model-test/cases', data);
}

/**
 * 获取测试用例详情
 */
export async function getTestCase(
  client: ApiClient,
  caseId: number
): Promise<ModelTestCase> {
  return client.get<ModelTestCase>(`/api/admin/model-test/cases/${caseId}`);
}

/**
 * 更新测试用例
 */
export async function updateTestCase(
  client: ApiClient,
  caseId: number,
  data: CreateTestCaseRequest
): Promise<ModelTestCase> {
  return client.put<ModelTestCase>(`/api/admin/model-test/cases/${caseId}`, data);
}

/**
 * 删除测试用例
 */
export async function deleteTestCase(
  client: ApiClient,
  caseId: number
): Promise<{ message: string }> {
  return client.delete<{ message: string }>(`/api/admin/model-test/cases/${caseId}`);
}

/**
 * 从测试会话创建用例
 */
export async function createTestCaseFromSession(
  client: ApiClient,
  sessionId: number,
  data: FromSessionRequest
): Promise<ModelTestCase> {
  return client.post<ModelTestCase>(
    `/api/admin/model-test/cases/from-session/${sessionId}`,
    data
  );
}

// ================== 辅助常量 ==================

// 场景显示名称
export const sceneDisplayNames: Record<string, string> = {
  text: '文本生成',
  image: '图像生成',
  audio: '语音合成',
  image_edit: '图像编辑',
};

// 评判标签显示名称
export const labelDisplayNames: Record<string, string> = {
  excellent: '优秀',
  good: '良好',
  acceptable: '可接受',
  poor: '较差',
};

// 评判标签颜色
export const labelColors: Record<string, string> = {
  excellent: 'green',
  good: 'blue',
  acceptable: 'orange',
  poor: 'red',
};

// 状态显示名称
export const statusDisplayNames: Record<string, string> = {
  success: '成功',
  error: '失败',
  timeout: '超时',
};

// 状态颜色
export const statusColors: Record<string, string> = {
  success: 'green',
  error: 'red',
  timeout: 'orange',
};
