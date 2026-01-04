/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.940Z
 * 原始路径: core/src/api/client.ts
 */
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
  /** 认证失败时的回调（401/403） */
  onUnauthorized?: () => void;
};

export class ApiClient {
  private unauthorizedHandler?: () => void;

  constructor(private readonly opts: ApiClientOptions) {
    this.unauthorizedHandler = opts.onUnauthorized;
  }

  /**
   * 设置认证失败回调
   * @param handler 认证失败时执行的回调函数
   */
  setUnauthorizedHandler(handler: () => void) {
    this.unauthorizedHandler = handler;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const headers = new Headers(init?.headers || {});
    
    // 如果 body 是 FormData，不要设置 Content-Type，让浏览器自动处理 boundary
    if (!(init?.body instanceof FormData)) {
      if (!headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
    }

    const token = this.opts.getAccessToken?.();
    if (token) headers.set("Authorization", `Bearer ${token}`);

    const resp = await fetch(`${this.opts.baseUrl}${path}`, { ...init, headers });
    if (!resp.ok) {
      // ... (rest of the error handling)
      // 检测认证失败（401 Unauthorized 或 403 Forbidden）
      if ((resp.status === 401 || resp.status === 403) && this.unauthorizedHandler) {
        // 触发认证失败回调
        this.unauthorizedHandler();
      }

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

    // 处理二进制响应
    const contentType = resp.headers.get("Content-Type");
    if (contentType?.includes("application/zip") || contentType?.includes("application/octet-stream")) {
      return (await resp.blob()) as any;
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
    const requestBody = body instanceof FormData ? body : JSON.stringify(body ?? {});
    return this.request<T>(path, { method: "POST", body: requestBody });
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    const requestBody = body instanceof FormData ? body : JSON.stringify(body ?? {});
    return this.request<T>(path, { method: "PUT", body: requestBody });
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
  // 默认返回 Data URL 格式
  // 注意：Gemini TTS 返回的是 PCM 格式，如果没有 MIME 类型，我们在此补充 pcm 以便于前端识别
  const mimeType = resp.mime_type || 'audio/pcm';
  return `data:${mimeType};base64,${resp.audio_base64}`;
}


