/**
 * 提示词模板管理 API
 */

import { ApiClient } from './client';

// 模板变量定义
export interface TemplateVariable {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'multiselect';
  options?: string[];
  required: boolean;
  default?: string;
}

// 提示词模板
export interface PromptTemplate {
  id: number;
  provider_name: string;
  scene: string;
  function_key: string;
  name: string;
  template: string;
  variables: string; // JSON 字符串
  is_active: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

// 模板版本历史
export interface TemplateVersion {
  id: number;
  template_id: number;
  version: number;
  template: string;
  variables: string;
  changed_by: string;
  change_note: string;
  created_at: string;
}

// 创建模板请求
export interface CreateTemplateRequest {
  provider_name: string;
  scene: string;
  function_key: string;
  name: string;
  template: string;
  variables?: string;
  change_note?: string;
}

// 更新模板请求
export interface UpdateTemplateRequest {
  name?: string;
  template?: string;
  variables?: string;
  is_active?: boolean;
  change_note?: string;
}

// 渲染模板请求
export interface RenderTemplateRequest {
  template: string;
  variables: Record<string, unknown>;
}

// 渲染模板响应
export interface RenderTemplateResponse {
  rendered: string;
  errors?: string[];
}

// 内置映射表
export type BuiltinMaps = Record<string, Record<string, string>>;

/**
 * 获取模板列表
 */
export async function listTemplates(
  client: ApiClient,
  params?: { provider?: string; scene?: string; function_key?: string }
): Promise<{ templates: PromptTemplate[] }> {
  const query = new URLSearchParams();
  if (params?.provider) query.set('provider', params.provider);
  if (params?.scene) query.set('scene', params.scene);
  if (params?.function_key) query.set('function_key', params.function_key);

  const queryString = query.toString();
  const url = `/api/admin/ai/templates${queryString ? `?${queryString}` : ''}`;
  return client.get<{ templates: PromptTemplate[] }>(url);
}

/**
 * 获取单个模板
 */
export async function getTemplate(
  client: ApiClient,
  id: number
): Promise<PromptTemplate> {
  return client.get<PromptTemplate>(`/api/admin/ai/templates/${id}`);
}

/**
 * 创建模板
 */
export async function createTemplate(
  client: ApiClient,
  data: CreateTemplateRequest
): Promise<PromptTemplate> {
  return client.post<PromptTemplate>('/api/admin/ai/templates', data);
}

/**
 * 更新模板
 */
export async function updateTemplate(
  client: ApiClient,
  id: number,
  data: UpdateTemplateRequest
): Promise<PromptTemplate> {
  return client.put<PromptTemplate>(`/api/admin/ai/templates/${id}`, data);
}

/**
 * 删除模板
 */
export async function deleteTemplate(
  client: ApiClient,
  id: number
): Promise<{ message: string }> {
  return client.delete<{ message: string }>(`/api/admin/ai/templates/${id}`);
}

/**
 * 渲染模板预览
 */
export async function renderTemplate(
  client: ApiClient,
  data: RenderTemplateRequest
): Promise<RenderTemplateResponse> {
  return client.post<RenderTemplateResponse>('/api/admin/ai/templates/render', data);
}

/**
 * 获取模板版本历史
 */
export async function listTemplateVersions(
  client: ApiClient,
  templateId: number,
  limit?: number
): Promise<{ versions: TemplateVersion[] }> {
  const url = `/api/admin/ai/templates/${templateId}/versions${limit ? `?limit=${limit}` : ''}`;
  return client.get<{ versions: TemplateVersion[] }>(url);
}

/**
 * 回滚模板到指定版本
 */
export async function rollbackTemplate(
  client: ApiClient,
  templateId: number,
  version: number
): Promise<PromptTemplate> {
  return client.post<PromptTemplate>(
    `/api/admin/ai/templates/${templateId}/rollback`,
    { version }
  );
}

/**
 * 获取内置映射表
 */
export async function getBuiltinMaps(client: ApiClient): Promise<BuiltinMaps> {
  return client.get<BuiltinMaps>('/api/admin/ai/templates/builtin-maps');
}

// 辅助函数：解析 variables JSON
export function parseVariables(variablesJson: string): TemplateVariable[] {
  if (!variablesJson) return [];
  try {
    return JSON.parse(variablesJson);
  } catch {
    return [];
  }
}

// 辅助函数：序列化 variables
export function stringifyVariables(variables: TemplateVariable[]): string {
  return JSON.stringify(variables);
}

// 场景显示名称映射
export const sceneDisplayNames: Record<string, string> = {
  text: '文本生成',
  image: '图像生成',
  audio: '语音合成',
};

// 功能点显示名称映射
export const functionKeyDisplayNames: Record<string, string> = {
  story_generation: '故事生成',
  cover_image: '封面图生成',
  page_image: '页面插图生成',
  character_image: '角色参考图生成',
  tts_narration: 'TTS 旁白',
};
