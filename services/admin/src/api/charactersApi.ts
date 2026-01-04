/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.941Z
 * 原始路径: core/src/api/charactersApi.ts
 */
/**
 * 角色形象库 API（管理后台专用）
 */

import { ApiClient } from './client';
import {
  CharacterProfile,
  CharacterListResponse,
  CreateCharacterRequest,
  UpdateCharacterRequest,
  GenerateCharacterRequest,
  SuggestCharactersRequest,
  SuggestCharactersResponse,
  OptimizeCharacterPromptRequest,
  OptimizeCharacterPromptResponse
} from '../types';

/**
 * 获取角色列表
 */
export async function listCharacters(
  client: ApiClient,
  params?: {
    page?: number;
    page_size?: number;
    include_public?: boolean;
    art_style?: string;
    tag_id?: number;
  }
): Promise<CharacterListResponse> {
  return client.get<CharacterListResponse>('/api/admin/characters', { params });
}

/**
 * 创建角色
 */
export async function createCharacter(
  client: ApiClient,
  data: CreateCharacterRequest
): Promise<CharacterProfile> {
  return client.post<CharacterProfile>('/api/admin/characters', data);
}

/**
 * 获取角色详情
 */
export async function getCharacter(
  client: ApiClient,
  characterId: number
): Promise<CharacterProfile> {
  return client.get<CharacterProfile>(`/api/admin/characters/${characterId}`);
}

/**
 * 更新角色
 */
export async function updateCharacter(
  client: ApiClient,
  characterId: number,
  data: UpdateCharacterRequest
): Promise<CharacterProfile> {
  return client.put<CharacterProfile>(`/api/admin/characters/${characterId}`, data);
}

/**
 * 删除角色
 */
export async function deleteCharacter(
  client: ApiClient,
  characterId: number
): Promise<void> {
  return client.delete<void>(`/api/admin/characters/${characterId}`);
}

/**
 * AI 生成角色参考图
 * 调用 AI 生成角色参考图并自动保存到数据库
 */
export async function generateCharacter(
  client: ApiClient,
  data: GenerateCharacterRequest
): Promise<CharacterProfile> {
  return client.post<CharacterProfile>('/api/admin/characters/generate', data);
}

/**
 * AI 推测主题角色
 * 根据主题推测适合的角色列表
 */
export async function suggestCharacters(
  client: ApiClient,
  data: SuggestCharactersRequest
): Promise<SuggestCharactersResponse> {
  return client.post<SuggestCharactersResponse>('/api/admin/characters/suggest', data);
}

/**
 * AI 优化角色描述
 */
export async function optimizeCharacterPrompt(
  client: ApiClient,
  data: OptimizeCharacterPromptRequest
): Promise<OptimizeCharacterPromptResponse> {
  return client.post<OptimizeCharacterPromptResponse>('/api/admin/characters/optimize-prompt', data);
}

