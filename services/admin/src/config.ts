/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.940Z
 * 原始路径: core/src/config.ts
 */
/**
 * 前端配置 - 支持动态 API URL
 * 
 * 优先级：
 * 1. VITE_API_URL 环境变量
 * 2. 当前页面的 origin（如果端口是 13001/13002，则使用同 IP 的 13000 端口）
 * 3. 默认 localhost:13000
 */

/**
 * 获取 API 基础 URL
 * 
 * 逻辑：
 * - 本地开发：使用 localhost:13000
 * - 局域网访问：自动使用当前访问 IP 的 13000 端口
 */
export function getApiBaseUrl(): string {
  // 1. 优先使用环境变量
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }

  // 2. 如果是浏览器环境，检测当前访问地址
  if (typeof window !== 'undefined') {
    const { hostname, protocol, port } = window.location;

    // 2.1 根据前端端口推断后端端口（兼容不同本地开发模式）
    // - start-all.sh: admin/h5 在 13002/13001，后端在 13000
    // - docs/development: admin/book 在 3001/3000，后端在 8080
    const inferredBackendPort =
      port === '13001' || port === '13002' ? '13000' :
      port === '3000' || port === '3001' ? '8080' :
      '';
    if (inferredBackendPort) {
      return `${protocol}//${hostname}:${inferredBackendPort}`;
    }

    // 2.2 生产环境域名推断
    // Admin: book-admin.* → book-api.* (如 book-admin.inner.inspirai.store → book-api.inner.inspirai.store)
    const adminDomainMatch = hostname.match(/^book-admin\.(.+)$/);
    if (adminDomainMatch) {
      return `${protocol}//book-api.${adminDomainMatch[1]}`;
    }

    // 2.3 如果是通过局域网 IP 访问的（不是 localhost），使用同 IP 的 13000 端口
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return `${protocol}//${hostname}:13000`;
    }
  }

  // 3. 默认使用 localhost
  return 'http://localhost:13000';
}

/**
 * 获取当前访问的 origin
 */
export function getCurrentOrigin(): string {
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'http://localhost:13001';
}

/**
 * 判断是否是局域网访问
 */
export function isLANAccess(): boolean {
  if (typeof window !== 'undefined') {
    const { hostname } = window.location;
    return hostname !== 'localhost' && hostname !== '127.0.0.1';
  }
  return false;
}

