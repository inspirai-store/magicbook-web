/**
 * 管理后台路由配置
 */

import React from 'react';
import ImportTasksPage from '../pages/ImportTasksPage';
import TunnelEndpointsPage from '../pages/TunnelEndpointsPage';
import AISettingsPage from '../pages/AISettingsPage';
import { ApiClient } from '../api/client';

// 路由配置类型
export interface RouteConfig {
  path: string;
  element: React.ReactElement;
  title: string;
}

// 创建路由配置
export function createRoutes(client: ApiClient): RouteConfig[] {
  return [
    {
      path: '/import-tasks',
      element: <ImportTasksPage client={client} />,
      title: '导入任务',
    },
    {
      path: '/tunnel-endpoints',
      element: <TunnelEndpointsPage client={client} />,
      title: '隧道节点',
    },
    {
      path: '/ai-settings',
      element: <AISettingsPage client={client} />,
      title: 'AI 设置',
    },
    // 其他路由可以在这里添加
  ];
}

// 路由匹配函数
export function matchRoute(pathname: string, routes: RouteConfig[]): RouteConfig | null {
  return routes.find((route) => pathname === route.path) || null;
}

export default createRoutes;
