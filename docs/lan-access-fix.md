# 局域网访问问题修复说明

## 问题描述

从其他机器访问 `http://192.168.50.242:13001` 时失败，无法加载数据。

## 根本原因

前端的 API 客户端配置中硬编码了 `http://localhost:13000`，导致：

1. **本机访问**（http://localhost:13001）：
   - 前端请求 API：`http://localhost:13000` ✅ 正常

2. **局域网访问**（http://192.168.50.242:13001）：
   - 前端请求 API：`http://localhost:13000` ❌ 失败
   - 原因：其他设备的 localhost 指向自己，不是服务器

## 解决方案

实现了**动态 API 地址检测**，前端会根据访问地址自动选择对应的 API 地址：

```typescript
function getApiBaseUrl() {
  const { hostname, protocol } = window.location;
  
  // 如果通过局域网 IP 访问，使用同 IP 的 13000 端口
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
    return `${protocol}//${hostname}:13000`;
  }
  
  // 否则使用 localhost
  return 'http://localhost:13000';
}
```

## 修改的文件

### 1. 创建配置模块
**文件**：`core/src/config.ts`
- 新增 `getApiBaseUrl()` 函数
- 自动检测访问方式（本机 vs 局域网）
- 返回对应的 API 地址

### 2. 更新 API 客户端
**文件**：`core/src/api/client.ts`
- 导入 `getApiBaseUrl`
- 使用动态 API 地址代替硬编码

### 3. 导出配置函数
**文件**：`core/src/index.ts`
- 导出 `getApiBaseUrl` 等配置函数
- 供 book 和 admin 使用

### 4. 更新 Admin 配置
**文件**：`admin/App.tsx`
- 使用 `getApiBaseUrl()` 创建 API 客户端

**文件**：`admin/pages/LoginPage.tsx`
- 登录接口使用动态 API 地址

## 验证方法

### 1. 使用测试页面
访问以下地址进行测试：

**本机访问**：
```
http://localhost:13001/test-api.html
```

**局域网访问**（从其他设备）：
```
http://192.168.50.242:13001/test-api.html
```

测试页面会显示：
- 当前访问信息（hostname、port）
- 计算出的 API 地址
- API 连接测试结果

### 2. 浏览器开发者工具
1. 打开浏览器开发者工具（F12）
2. 切换到 Network 标签
3. 刷新页面
4. 查看 API 请求的地址：
   - 本机：应该是 `http://localhost:13000/...`
   - 局域网：应该是 `http://192.168.50.242:13000/...`

### 3. 实际测试
1. 重启服务：`make stop-all && make start-all`
2. 在手机浏览器访问：`http://192.168.50.242:13001`
3. 检查是否能正常加载绘本列表

## 预期结果

| 访问方式 | 前端地址 | API 地址 | 状态 |
|----------|----------|----------|------|
| 本机浏览器 | http://localhost:13001 | http://localhost:13000 | ✅ |
| 本机浏览器 | http://127.0.0.1:13001 | http://localhost:13000 | ✅ |
| 本机浏览器 | http://192.168.50.242:13001 | http://192.168.50.242:13000 | ✅ |
| 其他设备 | http://192.168.50.242:13001 | http://192.168.50.242:13000 | ✅ |

## 其他注意事项

### MinIO 配置
如果绘本图片无法在局域网访问中加载，可能需要配置 MinIO 的 endpoint：

```bash
# 后端环境变量
MINIO_ENDPOINT="192.168.50.242:9000"  # 使用局域网 IP
# 或
MINIO_ENDPOINT="localhost:9000"       # 仅本机访问
```

**推荐方案**：使用 MinIO 预签名 URL，这样不受访问方式影响。

### 防火墙
确保防火墙允许以下端口：
- 13000（Go 后端）
- 13001（Book 前端）
- 13002（Admin 后台）

macOS 防火墙设置：
```
系统偏好设置 > 安全性与隐私 > 防火墙 > 防火墙选项
```

## 快速操作

```bash
# 1. 停止旧服务
make stop-all

# 2. 重新启动（使用最新代码）
make start-all

# 3. 查看访问地址
make show-access

# 4. 测试 API 配置
# 本机：http://localhost:13001/test-api.html
# 局域网：http://192.168.50.242:13001/test-api.html
```

## 参考文档

- [LOCAL_ACCESS.md](LOCAL_ACCESS.md) - 局域网访问完整指南
- [README.md](README.md) - 项目快速开始

