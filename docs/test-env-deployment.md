# 测试环境部署指南

## 概述

本文档描述如何将 Magic Book 应用部署到测试环境（`yuni-ai-test` 命名空间）。

## 环境信息

- **命名空间**: `yuni-ai-test`
- **集群**: inner
- **域名**: `*.inner.inspirai.store`
- **中间件来源**: `dev-services` 命名空间

## 中间件配置

| 服务 | 地址 | 密码/凭证 |
|------|------|-----------|
| MySQL | `mysql.dev-services.svc.cluster.local:3306` | 用户: `devuser` |
| Redis | `redis.dev-services.svc.cluster.local:6379` | 见 Secret |
| MinIO | `minio-api.dev-services.svc.cluster.local:9000` | 见 Secret |

## 前置条件

1. 访问 Kubernetes 集群（kubectl 已配置）
2. 访问镜像仓库（推送权限）
3. 安装 just 命令运行器

## 快速部署

```bash
# 1. 创建 Secret
just secret-create test

# 2. 验证 Secret
just secret-valid test

# 3. 一键发布（构建 + 推送 + 部署）
just release test
```

## 详细步骤

### 1. 创建 Secret

```bash
just secret-create test
```

该命令会自动：
- 创建 `magic-book` Secret 到 `yuni-ai-test` 命名空间
- 配置 MySQL、Redis、MinIO 连接信息
- 设置 JWT 密钥

### 2. 验证 Secret

```bash
just secret-valid test
```

输出示例：
```
🔍 验证 Secret in yuni-ai-test...
✅ Secret 存在

📋 Secret 内容:
   - mysql-dsn
   - redis-password
   - jwt-secret
   - minio-access-key
   - minio-secret-key
   - gemini-api-key
```

### 3. 构建镜像

```bash
# 构建所有服务的镜像
just build-all test

# 或单独构建
just build api test
just build h5 test
just build admin test
```

### 4. 部署应用

```bash
just deploy test
```

该命令会：
- 执行 Helm 部署
- 自动运行预部署检查（验证中间件连接）
- 等待所有 Pod 就绪

### 5. 验证部署

```bash
just status test
```

查看 Pod 状态、服务和 Ingress。

### 6. 测试服务访问

```bash
# API 健康检查
curl https://book-api.inner.inspirai.store/health

# H5 服务
curl https://book.inner.inspirai.store/health

# Admin 服务
curl https://book-admin.inner.inspirai.store/health
```

## Secret 管理命令

### 查看 Secret 详情

```bash
just secret-show test
```

### 删除 Secret

```bash
just secret-delete test
```

### 重新创建 Secret

```bash
just secret-delete test
just secret-create test
```

## 部署命令

### 一键发布

```bash
just release test
```

该命令按顺序执行：
1. `just build-all test` - 构建所有镜像
2. `just push-all test` - 推送所有镜像
3. `just deploy test` - 部署到 K8s
4. `just status test` - 查看部署状态

### 单独部署

```bash
# 只部署（不构建）
just deploy test
```

## 运维命令

### 查看部署状态

```bash
just status test
```

### 查看日志

```bash
# API 日志
just logs-api test

# H5 日志
just logs-h5 test

# Admin 日志
just logs-admin test
```

## 故障排查

### 查看 Pod 日志

```bash
# API 服务
kubectl logs -n yuni-ai-test -l app=magic-book-api -f

# H5 服务
kubectl logs -n yuni-ai-test -l app=magic-book-h5 -f

# Admin 服务
kubectl logs -n yuni-ai-test -l app=magic-book-admin -f
```

### 查看 Check Job 日志

预部署检查失败时查看：

```bash
kubectl logs -n yuni-ai-test job/magic-book-check
```

### 常见问题

**1. ImagePullBackOff**

镜像标签不存在或拉取权限问题。检查：
- 镜像是否已推送：`just build-all test`
- imagePullSecrets 是否正确配置

**2. Check Job 失败**

中间件连接问题。检查：
- Secret 中的密码是否正确（注意不要转义 `/`）
- 使用 `just secret-valid test` 验证 Secret
- 检查 dev-services 命名空间的服务是否可达

**3. Pod 启动失败**

查看 Pod 描述和日志：
```bash
kubectl describe pod -n yuni-ai-test {pod-name}
kubectl logs -n yuni-ai-test {pod-name}
```

## 更新部署

```bash
# 更新镜像标签后重新部署
just deploy test
```

或使用一键发布：
```bash
just release test
```

## 回滚

```bash
# 查看历史版本
helm history magic-book -n yuni-ai-test

# 回滚到上一版本
helm rollback magic-book -n yuni-ai-test

# 回滚到指定版本
helm rollback magic-book {revision} -n yuni-ai-test
```

## 删除部署

```bash
helm uninstall magic-book -n yuni-ai-test
just secret-delete test
kubectl delete namespace yuni-ai-test
```

## 其他环境

### UAT 环境

```bash
just secret-create uat
just release uat
just status uat
```

### 生产环境

```bash
# 生产环境需要手动创建 Secret
# 然后执行部署
just deploy prod
```

## 配置参考

### ConfigMap (非敏感)

```yaml
configMap:
  redis:
    addr: redis.dev-services.svc.cluster.local:6379
    db: "1"
  minio:
    endpoint: minio-api.dev-services.svc.cluster.local:9000
    bucket: magicbook
    useSSL: "false"
```

### Secret (敏感)

```yaml
mysql-dsn: devuser:kyeO0JYhhO3R4XLeQg6APRgXTi/XAimp@tcp(...)
redis-password: HL+4E5JXv2zGQ1TivobhKcNvXtdSB189
jwt-secret: test-jwt-secret-change-me
minio-access-key: minioadmin
minio-secret-key: c4vap2id5+D3iacpxXa5/2nBDK9rmVC6
```

**注意**: Secret 中的 `/` 字符不要转义成 `\/`，否则会导致认证失败。

## 域名配置

| 服务 | 域名 |
|------|------|
| API | `book-api.inner.inspirai.store` |
| H5 | `book.inner.inspirai.store` |
| Admin | `book-admin.inner.inspirai.store` |
