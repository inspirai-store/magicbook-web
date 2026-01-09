/**
 * API 测试工具 - 预定义端点配置
 */

import { EndpointCategory, EndpointDefinition } from './types';

export const ENDPOINT_CATEGORIES: EndpointCategory[] = [
  // ==================== 管理员认证 ====================
  {
    id: 'admin-auth',
    name: '管理员认证',
    icon: 'Shield',
    color: 'text-amber-500',
    endpoints: [
      {
        id: 'admin-login',
        name: '管理员登录',
        method: 'POST',
        path: '/api/auth/login',
        category: 'admin-auth',
        auth: 'none',
        params: [
          { name: 'username', location: 'body', type: 'string', required: true, example: 'admin' },
          { name: 'password', location: 'body', type: 'string', required: true, example: 'admin' },
        ],
        description: '管理员登录，获取 JWT Token',
        requestExample: { username: 'admin', password: 'admin' },
        responseExample: { token: 'eyJhbGciOiJIUzI1NiIs...' },
      },
    ],
  },

  // ==================== C端认证 ====================
  {
    id: 'c-auth',
    name: 'C端认证',
    icon: 'Users',
    color: 'text-emerald-500',
    endpoints: [
      {
        id: 'c-mock-wechat',
        name: 'Mock 微信登录',
        method: 'POST',
        path: '/api/c/auth/mock-wechat',
        category: 'c-auth',
        auth: 'none',
        params: [
          { name: 'code', location: 'body', type: 'string', required: true, example: 'mock_code_123' },
        ],
        description: '模拟微信授权登录，用于开发测试',
        requestExample: { code: 'mock_code_{{uuid}}' },
      },
      {
        id: 'c-wechat-login',
        name: '微信小程序登录',
        method: 'POST',
        path: '/api/c/auth/wechat-login',
        category: 'c-auth',
        auth: 'none',
        params: [
          { name: 'code', location: 'body', type: 'string', required: true },
          { name: 'encrypted_data', location: 'body', type: 'string', required: false },
          { name: 'iv', location: 'body', type: 'string', required: false },
        ],
        description: '真实微信小程序登录',
      },
      {
        id: 'c-refresh-token',
        name: '刷新 Token',
        method: 'POST',
        path: '/api/c/auth/refresh',
        category: 'c-auth',
        auth: 'c-user',
        params: [],
        description: 'Token 即将过期时刷新',
      },
    ],
  },

  // ==================== C端用户 ====================
  {
    id: 'c-user',
    name: 'C端用户',
    icon: 'User',
    color: 'text-blue-500',
    endpoints: [
      {
        id: 'c-user-profile',
        name: '获取用户资料',
        method: 'GET',
        path: '/api/c/user/profile',
        category: 'c-user',
        auth: 'c-user',
        params: [],
        description: '获取当前登录用户的资料和统计数据',
      },
      {
        id: 'c-user-profile-update',
        name: '更新用户资料',
        method: 'PUT',
        path: '/api/c/user/profile',
        category: 'c-user',
        auth: 'c-user',
        params: [
          { name: 'nickname', location: 'body', type: 'string', required: false },
          { name: 'avatar_url', location: 'body', type: 'string', required: false },
        ],
        description: '更新昵称或头像',
      },
    ],
  },

  // ==================== C端绘本 ====================
  {
    id: 'c-books',
    name: 'C端绘本',
    icon: 'BookOpen',
    color: 'text-purple-500',
    endpoints: [
      {
        id: 'c-books-list',
        name: '获取绘本列表',
        method: 'GET',
        path: '/api/c/books',
        category: 'c-books',
        auth: 'none',
        params: [
          { name: 'page', location: 'query', type: 'number', required: false, defaultValue: 1 },
          { name: 'page_size', location: 'query', type: 'number', required: false, defaultValue: 12 },
          { name: 'age_range', location: 'query', type: 'string', required: false, description: '年龄段：0-3, 3-6, 6-9, 9+' },
          { name: 'tag', location: 'query', type: 'string', required: false },
          { name: 'keyword', location: 'query', type: 'string', required: false },
          { name: 'sort', location: 'query', type: 'string', required: false, defaultValue: 'newest' },
        ],
        description: '获取已发布的绘本列表',
      },
      {
        id: 'c-books-detail',
        name: '获取绘本详情',
        method: 'GET',
        path: '/api/c/books/:id',
        category: 'c-books',
        auth: 'none',
        params: [
          { name: 'id', location: 'path', type: 'number', required: true },
        ],
        description: '获取单本绘本详情',
      },
      {
        id: 'c-books-content',
        name: '获取绘本内容',
        method: 'GET',
        path: '/api/c/books/:id/content',
        category: 'c-books',
        auth: 'none',
        params: [
          { name: 'id', location: 'path', type: 'number', required: true },
        ],
        description: '获取绘本完整页面内容',
      },
      {
        id: 'c-books-audio',
        name: '获取页面音频',
        method: 'GET',
        path: '/api/c/books/:id/audio/:page',
        category: 'c-books',
        auth: 'none',
        params: [
          { name: 'id', location: 'path', type: 'number', required: true },
          { name: 'page', location: 'path', type: 'number', required: true },
          { name: 'lang', location: 'query', type: 'string', required: false, defaultValue: 'cn' },
        ],
        description: '获取指定页面的音频 URL',
      },
    ],
  },

  // ==================== C端收藏 ====================
  {
    id: 'c-favorites',
    name: 'C端收藏',
    icon: 'Heart',
    color: 'text-rose-500',
    endpoints: [
      {
        id: 'c-favorites-list',
        name: '获取收藏列表',
        method: 'GET',
        path: '/api/c/favorites',
        category: 'c-favorites',
        auth: 'c-user',
        params: [
          { name: 'page', location: 'query', type: 'number', required: false },
          { name: 'page_size', location: 'query', type: 'number', required: false },
        ],
      },
      {
        id: 'c-favorites-add',
        name: '添加收藏',
        method: 'POST',
        path: '/api/c/favorites',
        category: 'c-favorites',
        auth: 'c-user',
        params: [
          { name: 'book_id', location: 'body', type: 'number', required: true },
        ],
        requestExample: { book_id: 1 },
      },
      {
        id: 'c-favorites-remove',
        name: '取消收藏',
        method: 'DELETE',
        path: '/api/c/favorites/:book_id',
        category: 'c-favorites',
        auth: 'c-user',
        params: [
          { name: 'book_id', location: 'path', type: 'number', required: true },
        ],
      },
      {
        id: 'c-favorites-sync',
        name: '同步本地收藏',
        method: 'POST',
        path: '/api/c/favorites/sync',
        category: 'c-favorites',
        auth: 'c-user',
        params: [
          { name: 'book_ids', location: 'body', type: 'array', required: true },
          { name: 'last_sync_at', location: 'body', type: 'string', required: false },
        ],
        description: '将本地 IndexedDB 收藏同步到服务端',
        requestExample: { book_ids: [1, 2, 3] },
      },
      {
        id: 'c-favorites-check',
        name: '批量检查收藏状态',
        method: 'POST',
        path: '/api/c/favorites/check',
        category: 'c-favorites',
        auth: 'c-user',
        params: [
          { name: 'book_ids', location: 'body', type: 'array', required: true },
        ],
        description: '检查多本绘本是否已收藏（最多 50 个）',
        requestExample: { book_ids: [1, 2, 3, 4, 5] },
      },
    ],
  },

  // ==================== C端反馈 ====================
  {
    id: 'c-feedback',
    name: 'C端反馈',
    icon: 'MessageSquare',
    color: 'text-teal-500',
    endpoints: [
      {
        id: 'c-feedback-create',
        name: '提交反馈',
        method: 'POST',
        path: '/api/c/feedback',
        category: 'c-feedback',
        auth: 'c-user',
        params: [
          { name: 'book_id', location: 'body', type: 'number', required: true },
          { name: 'is_liked', location: 'body', type: 'boolean', required: true },
          { name: 'tags', location: 'body', type: 'array', required: false },
          { name: 'comment', location: 'body', type: 'string', required: false },
        ],
        requestExample: { book_id: 1, is_liked: true, tags: ['有趣', '画面精美'] },
      },
      {
        id: 'c-feedback-get',
        name: '获取绘本反馈',
        method: 'GET',
        path: '/api/c/feedback/book/:id',
        category: 'c-feedback',
        auth: 'c-user',
        params: [
          { name: 'id', location: 'path', type: 'number', required: true },
        ],
        description: '获取当前用户对某绘本的反馈',
      },
      {
        id: 'c-feedback-stats',
        name: '获取反馈统计',
        method: 'GET',
        path: '/api/c/feedback/book/:id/stats',
        category: 'c-feedback',
        auth: 'none',
        params: [
          { name: 'id', location: 'path', type: 'number', required: true },
        ],
        description: '获取绘本的反馈统计（公开接口）',
      },
    ],
  },

  // ==================== C端阅读记录 ====================
  {
    id: 'c-reading',
    name: 'C端阅读',
    icon: 'Clock',
    color: 'text-indigo-500',
    endpoints: [
      {
        id: 'c-reading-history',
        name: '获取阅读历史',
        method: 'GET',
        path: '/api/c/reading/history',
        category: 'c-reading',
        auth: 'c-user',
        params: [
          { name: 'page', location: 'query', type: 'number', required: false },
          { name: 'page_size', location: 'query', type: 'number', required: false },
        ],
      },
      {
        id: 'c-reading-progress-get',
        name: '获取阅读进度',
        method: 'GET',
        path: '/api/c/reading/progress/:book_id',
        category: 'c-reading',
        auth: 'c-user',
        params: [
          { name: 'book_id', location: 'path', type: 'number', required: true },
        ],
      },
      {
        id: 'c-reading-progress-update',
        name: '更新阅读进度',
        method: 'POST',
        path: '/api/c/reading/progress',
        category: 'c-reading',
        auth: 'c-user',
        params: [
          { name: 'book_id', location: 'body', type: 'number', required: true },
          { name: 'current_page', location: 'body', type: 'number', required: true },
          { name: 'completed', location: 'body', type: 'boolean', required: false },
        ],
        requestExample: { book_id: 1, current_page: 5, completed: false },
      },
    ],
  },

  // ==================== C端搜索 ====================
  {
    id: 'c-search',
    name: 'C端搜索',
    icon: 'Search',
    color: 'text-orange-500',
    endpoints: [
      {
        id: 'c-search-hot',
        name: '热门搜索',
        method: 'GET',
        path: '/api/c/search/hot',
        category: 'c-search',
        auth: 'none',
        params: [
          { name: 'limit', location: 'query', type: 'number', required: false, defaultValue: 10 },
        ],
        description: '获取热门搜索关键词',
      },
    ],
  },

  // ==================== C端配置 ====================
  {
    id: 'c-config',
    name: 'C端配置',
    icon: 'Settings',
    color: 'text-slate-500',
    endpoints: [
      {
        id: 'c-config',
        name: '客户端配置',
        method: 'GET',
        path: '/api/c/config',
        category: 'c-config',
        auth: 'none',
        params: [],
        description: '获取小程序运行时配置',
      },
    ],
  },

  // ==================== 管理员绘本 ====================
  {
    id: 'admin-books',
    name: '绘本管理',
    icon: 'Library',
    color: 'text-primary',
    endpoints: [
      {
        id: 'admin-books-list',
        name: '获取绘本列表',
        method: 'GET',
        path: '/api/admin/books',
        category: 'admin-books',
        auth: 'admin',
        params: [
          { name: 'page', location: 'query', type: 'number', required: false, defaultValue: 1 },
          { name: 'page_size', location: 'query', type: 'number', required: false, defaultValue: 20 },
          { name: 'status', location: 'query', type: 'string', required: false },
        ],
      },
      {
        id: 'admin-books-create',
        name: '创建绘本',
        method: 'POST',
        path: '/api/admin/books',
        category: 'admin-books',
        auth: 'admin',
        params: [
          { name: 'title', location: 'body', type: 'string', required: true },
          { name: 'theme', location: 'body', type: 'string', required: true },
          { name: 'art_style', location: 'body', type: 'string', required: false },
          { name: 'age_range', location: 'body', type: 'string', required: false },
        ],
        requestExample: { title: '测试绘本', theme: '勇敢冒险', art_style: '水彩风' },
      },
      {
        id: 'admin-books-get',
        name: '获取绘本详情',
        method: 'GET',
        path: '/api/admin/books/:id',
        category: 'admin-books',
        auth: 'admin',
        params: [
          { name: 'id', location: 'path', type: 'number', required: true },
        ],
      },
      {
        id: 'admin-books-update',
        name: '更新绘本',
        method: 'PUT',
        path: '/api/admin/books/:id',
        category: 'admin-books',
        auth: 'admin',
        params: [
          { name: 'id', location: 'path', type: 'number', required: true },
          { name: 'title', location: 'body', type: 'string', required: false },
          { name: 'status', location: 'body', type: 'string', required: false },
        ],
      },
      {
        id: 'admin-books-delete',
        name: '删除绘本',
        method: 'DELETE',
        path: '/api/admin/books/:id',
        category: 'admin-books',
        auth: 'admin',
        params: [
          { name: 'id', location: 'path', type: 'number', required: true },
        ],
      },
      {
        id: 'admin-books-publish',
        name: '发布绘本',
        method: 'POST',
        path: '/api/admin/books/:id/publish',
        category: 'admin-books',
        auth: 'admin',
        params: [
          { name: 'id', location: 'path', type: 'number', required: true },
        ],
      },
    ],
  },

  // ==================== 管理员任务 ====================
  {
    id: 'admin-tasks',
    name: '任务管理',
    icon: 'Zap',
    color: 'text-yellow-500',
    endpoints: [
      {
        id: 'admin-tasks-list',
        name: '获取任务列表',
        method: 'GET',
        path: '/api/admin/tasks',
        category: 'admin-tasks',
        auth: 'admin',
        params: [
          { name: 'status', location: 'query', type: 'string', required: false },
        ],
      },
      {
        id: 'admin-tasks-get',
        name: '获取任务详情',
        method: 'GET',
        path: '/api/admin/tasks/:id',
        category: 'admin-tasks',
        auth: 'admin',
        params: [
          { name: 'id', location: 'path', type: 'number', required: true },
        ],
      },
      {
        id: 'admin-tasks-cancel',
        name: '取消任务',
        method: 'POST',
        path: '/api/admin/tasks/:id/cancel',
        category: 'admin-tasks',
        auth: 'admin',
        params: [
          { name: 'id', location: 'path', type: 'number', required: true },
        ],
      },
    ],
  },

  // ==================== 健康检查 ====================
  {
    id: 'health',
    name: '系统状态',
    icon: 'Activity',
    color: 'text-green-500',
    endpoints: [
      {
        id: 'health-check',
        name: '健康检查',
        method: 'GET',
        path: '/health',
        category: 'health',
        auth: 'none',
        params: [],
        description: '检查服务是否正常运行',
      },
    ],
  },
];

/**
 * 根据 ID 查找端点
 */
export function findEndpointById(endpointId: string): EndpointDefinition | undefined {
  for (const category of ENDPOINT_CATEGORIES) {
    const found = category.endpoints.find(e => e.id === endpointId);
    if (found) return found;
  }
  return undefined;
}

/**
 * 根据分类 ID 获取端点列表
 */
export function getEndpointsByCategory(categoryId: string): EndpointDefinition[] {
  const category = ENDPOINT_CATEGORIES.find(c => c.id === categoryId);
  return category?.endpoints || [];
}

/**
 * 搜索端点
 */
export function searchEndpoints(query: string): EndpointDefinition[] {
  if (!query) return [];

  const lowerQuery = query.toLowerCase();
  const results: EndpointDefinition[] = [];

  for (const category of ENDPOINT_CATEGORIES) {
    for (const endpoint of category.endpoints) {
      if (
        endpoint.name.toLowerCase().includes(lowerQuery) ||
        endpoint.path.toLowerCase().includes(lowerQuery) ||
        endpoint.description?.toLowerCase().includes(lowerQuery)
      ) {
        results.push(endpoint);
      }
    }
  }

  return results;
}

/**
 * 获取所有端点的扁平列表
 */
export function getAllEndpoints(): EndpointDefinition[] {
  return ENDPOINT_CATEGORIES.flatMap(c => c.endpoints);
}
