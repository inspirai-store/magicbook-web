/**
 * 统一 API Client（book/admin 共用）
 *
 * 注意：
 * - 当前后端尚未落地，此处先提供最小骨架与错误模型；
 * - 后续对接 go/ 的 JWT 鉴权、books CRUD、对象预签名、genai proxy 等接口。
 */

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
        msg = j?.message || msg;
      } catch {
        // ignore
      }
      const err: ApiError = { status: resp.status, message: msg };
      throw err;
    }
    return (await resp.json()) as T;
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>(path, { method: "GET" });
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

// 默认 API 客户端实例
export const apiClient = new ApiClient({
  baseUrl: typeof import.meta !== 'undefined' 
    ? (import.meta.env?.VITE_API_URL || 'http://localhost:13000')
    : 'http://localhost:13000',
  getAccessToken,
});


