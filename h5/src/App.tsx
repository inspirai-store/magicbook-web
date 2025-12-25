import { useEffect } from 'react';
import { BrowserRouter, useNavigate } from 'react-router-dom';
import { apiClient, setAccessToken } from '@yuni-ai/core';
import AppRoutes from './AppRoutes';

// 内部组件，用于注册认证失败处理器
function AppWithAuth() {
  const navigate = useNavigate();

  useEffect(() => {
    // 注册认证失败处理器
    apiClient.setUnauthorizedHandler(() => {
      // 清除 token 并跳转到欢迎页
      setAccessToken(null);
      navigate('/');
      alert('登录已过期，请重新登录后继续');
    });
  }, [navigate]);

  return <AppRoutes />;
}

function App() {
  return (
    <BrowserRouter>
      <AppWithAuth />
    </BrowserRouter>
  );
}

export default App;

