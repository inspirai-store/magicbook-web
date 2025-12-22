/**
 * 统一 API Client（book/admin 共用）
 *
 * 注意：
 * - 当前后端尚未落地，此处先提供最小骨架与错误模型；
 * - 后续对接 go/ 的 JWT 鉴权、books CRUD、对象预签名、genai proxy 等接口。
 */

import { getApiBaseUrl } from '../config';

export type ApiError = {
  status: number;
  message: string;
  requestId?: string;
};

export type ApiClientOptions = {
  baseUrl: string;
  /** 获取 JWT（建议存内存或安全存储；本项目先留钩子） */
  getAccessToken?: () => string | null;
};

export class ApiClient {
  constructor(private readonly opts: ApiClientOptions) {}

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const headers = new Headers(init?.headers || {});
    headers.set("Content-Type", "application/json");

    const token = this.opts.getAccessToken?.();
    if (token) headers.set("Authorization", `Bearer ${token}`);

    const resp = await fetch(`${this.opts.baseUrl}${path}`, { ...init, headers });
    if (!resp.ok) {
      let msg = resp.statusText;
      try {
        const j = await resp.json();
        // 优先使用 error 字段（Go 后端格式），其次 message 字段
        msg = j?.error || j?.message || msg;
      } catch {
        // ignore
      }
      const err: ApiError = { status: resp.status, message: msg };
      throw err;
    }
    return (await resp.json()) as T;
  }

  get<T>(path: string, options?: { params?: Record<string, any> }): Promise<T> {
    let fullPath = path;
    if (options?.params) {
      const searchParams = new URLSearchParams();
      Object.entries(options.params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          searchParams.append(key, String(value));
        }
      });
      const qs = searchParams.toString();
      if (qs) {
        fullPath += (path.includes("?") ? "&" : "?") + qs;
      }
    }
    return this.request<T>(fullPath, { method: "GET" });
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, { method: "PUT", body: JSON.stringify(body ?? {}) });
  }

  delete<T>(path: string): Promise<T> {
    return this.request<T>(path, { method: "DELETE" });
  }
}

// Token 存储（简单实现，生产环境建议使用更安全的存储）
let _accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  _accessToken = token;
  if (token) {
    localStorage.setItem('c_user_token', token);
  } else {
    localStorage.removeItem('c_user_token');
  }
}

export function getAccessToken(): string | null {
  if (_accessToken) return _accessToken;
  if (typeof localStorage !== 'undefined') {
    return localStorage.getItem('c_user_token');
  }
  return null;
}

// 默认 API 客户端实例（自动检测 API 地址）
export const apiClient = new ApiClient({
  baseUrl: getApiBaseUrl(),
  getAccessToken,
});

// ================== GenAI 相关 API ==================

/**
 * 图像生成响应
 */
export interface GenerateImageResponse {
  image_base64: string;
  mime_type: string;
}

/**
 * 语音生成响应
 */
export interface GenerateAudioResponse {
  audio_base64: string;
  mime_type: string;
}

/**
 * 生成图像（调用后端 GenAI 代理）
 * @param prompt 图像描述提示词
 * @param style 画风偏好
 * @param client 可选的 API 客户端实例（默认使用全局 apiClient）
 * @returns Data URL 格式的图像（可直接用于 img src）
 */
export async function generateImage(prompt: string, style: string, client: ApiClient = apiClient): Promise<string> {
  const resp = await client.post<GenerateImageResponse>('/api/genai/image', { 
    prompt, 
    style 
  });
  return `data:${resp.mime_type};base64,${resp.image_base64}`;
}

/**
 * 生成语音（调用后端 GenAI 代理）
 * @param text 待转语音的文字
 * @param voice 声音类型（Kore/Puck 等）
 * @param client 可选的 API 客户端实例（默认使用全局 apiClient）
 * @returns Data URL 格式的音频数据（data:audio/mpeg;base64,xxx）
 */
export async function generateAudio(text: string, voice: string = 'Kore', client: ApiClient = apiClient): Promise<string> {
  const resp = await client.post<GenerateAudioResponse>('/api/genai/audio', { 
    text, 
    voice 
  });
  // 返回 Data URL 格式，与 generateImage 保持一致，便于后端正确解析 MIME 类型
  return `data:${resp.mime_type || 'audio/mpeg'};base64,${resp.audio_base64}`;
}


