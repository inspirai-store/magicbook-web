# 需求文档 - 测试环境中间件配置更新

## 简介

本需求旨在更新 Magic Book 项目的测试环境配置，使用 `dev-services` 命名空间中的共享数据中间件服务（MySQL、Redis、MongoDB、MinIO），并确保应用能够成功部署到 `yuni-ai-test` 命名空间，使用 `*.inner.inspirai.store` 域名。

## 术语表

- **Test_Environment**: 测试环境，命名空间为 `yuni-ai-test`
- **Dev_Services**: 开发服务命名空间，提供共享的数据中间件服务（MySQL、Redis、MongoDB、MinIO）
- **Helm_Values**: Helm Chart 的配置文件，用于定义 Kubernetes 部署的参数
- **ConfigMap**: Kubernetes 配置对象，存储非敏感配置信息
- **Secret**: Kubernetes 密钥对象，存储敏感配置信息（如密码、密钥）
- **Ingress**: Kubernetes 入口对象，定义外部访问规则和域名映射
- **Check_Service**: 预部署检查服务，用于验证中间件连接性和可用性的 Go 语言工具
- **Pre_Install_Hook**: Helm 钩子，在安装前执行的任务

## 需求

### 需求 1: 更新中间件连接配置

**用户故事:** 作为运维工程师，我希望测试环境能够连接到 `dev-services` 命名空间的共享中间件服务，以便实现资源共享和成本优化。

#### 验收标准

1. WHEN 更新 Redis 配置 THEN THE Test_Environment SHALL 使用地址 `redis.dev-services.svc.cluster.local:6379` 和密码 `HL+4E5JXv2zGQ1TivobhKcNvXtdSB189`
2. WHEN 更新 MySQL 配置 THEN THE Test_Environment SHALL 使用地址 `mysql.dev-services.svc.cluster.local:3306`、用户名 `devuser`、密码 `kyeO0JYhhO3R4XLeQg6APRgXTi/XAimp` 和数据库 `devdb`
3. WHEN 更新 MongoDB 配置 THEN THE Test_Environment SHALL 使用地址 `mongodb.dev-services.svc.cluster.local:27017`、用户名 `admin` 和密码 `J63ST9rbn5mDVPEjR4mmaRhfJHkeZhfC`
4. WHEN 更新 MinIO 配置 THEN THE Test_Environment SHALL 使用 API 地址 `minio-api.dev-services.svc.cluster.local:9000`、用户名 `minioadmin` 和密码 `c4vap2id5+D3iacpxXa5/2nBDK9rmVC6`
5. WHEN 配置 MinIO THEN THE Test_Environment SHALL 使用 bucket 名称 `magicbook` 且禁用 SSL

### 需求 2: 更新 Ingress 域名配置

**用户故事:** 作为运维工程师，我希望测试环境使用统一的域名规范，以便团队成员能够通过标准化的 URL 访问服务。

#### 验收标准

1. WHEN 配置 API 服务 Ingress THEN THE Test_Environment SHALL 使用域名 `book-api.inner.inspirai.store`
2. WHEN 配置 H5 服务 Ingress THEN THE Test_Environment SHALL 使用域名 `book.inner.inspirai.store`
3. WHEN 配置 Admin 服务 Ingress THEN THE Test_Environment SHALL 使用域名 `book-admin.inner.inspirai.store`
4. WHEN 配置 Ingress THEN THE Test_Environment SHALL 使用 Ingress 类 `traefik` 和入口点 `web,websecure`

### 需求 3: 配置文件结构规范

**用户故事:** 作为开发工程师，我希望配置文件遵循最佳实践，以便提高安全性和可维护性。

#### 验收标准

1. WHEN 存储非敏感配置 THEN THE Helm_Values SHALL 将 Redis 地址、MinIO 端点等信息存储在 ConfigMap 中
2. WHEN 存储敏感配置 THEN THE Helm_Values SHALL 将密码、密钥等信息存储在 Secret 中
3. WHEN 创建 Secret THEN THE Test_Environment SHALL 设置 `secret.create: false` 并使用预创建的 Secret
4. WHEN 配置 MySQL DSN THEN THE Secret SHALL 包含完整的连接字符串，格式为 `devuser:kyeO0JYhhO3R4XLeQg6APRgXTi/XAimp@tcp(mysql.dev-services.svc.cluster.local:3306)/devdb?charset=utf8mb4&parseTime=True&loc=Local`

### 需求 4: 环境隔离配置

**用户故事:** 作为运维工程师，我希望测试环境与其他环境有适当的隔离，以便避免数据冲突和资源竞争。

#### 验收标准

1. WHEN 配置 Redis THEN THE Test_Environment SHALL 使用数据库编号 `1` 以实现数据隔离
2. WHEN 配置副本数 THEN THE Test_Environment SHALL 为 API 服务配置 2 个副本、H5 服务配置 2 个副本、Admin 服务配置 1 个副本
3. WHEN 配置 HPA THEN THE Test_Environment SHALL 禁用自动扩缩容（`hpa.enabled: false`）
4. WHEN 配置环境标识 THEN THE Test_Environment SHALL 设置 `global.env: test`

### 需求 5: 预部署检查服务

**用户故事:** 作为运维工程师，我希望在部署应用之前能够验证所有中间件服务的连接性和可用性，以便提前发现配置问题并避免部署失败。

#### 验收标准

1. WHEN 创建检查服务 THEN THE System SHALL 在 `services/check` 目录下创建 Go 语言实现的检查工具
2. WHEN 执行 MySQL 检查 THEN THE Check_Service SHALL 验证能够连接到 MySQL、指定的数据库存在、并能执行简单查询
3. WHEN 执行 Redis 检查 THEN THE Check_Service SHALL 验证能够连接到 Redis 并执行 PING 命令
4. WHEN 执行 MongoDB 检查 THEN THE Check_Service SHALL 验证能够连接到 MongoDB 并列出数据库
5. WHEN 执行 MinIO 检查 THEN THE Check_Service SHALL 验证能够连接到 MinIO 并列出 bucket
6. WHEN 任一检查失败 THEN THE Check_Service SHALL 返回非零退出码并输出详细的错误信息
7. WHEN 所有检查通过 THEN THE Check_Service SHALL 返回零退出码并输出成功信息
8. WHEN 作为 Kubernetes Job 运行 THEN THE Check_Service SHALL 在部署前自动执行（使用 pre-install hook）

### 需求 6: 部署验证

**用户故事:** 作为运维工程师，我希望配置更新后能够成功部署到测试环境，以便验证配置的正确性。

#### 验收标准

1. WHEN 执行 Helm 部署 THEN THE Test_Environment SHALL 成功创建所有 Kubernetes 资源（Deployment、Service、Ingress、ConfigMap）
2. WHEN 部署完成 THEN THE Test_Environment SHALL 所有 Pod 处于 Running 状态
3. WHEN 访问健康检查端点 THEN THE Test_Environment SHALL 返回成功状态码
4. WHEN 通过 Ingress 访问服务 THEN THE Test_Environment SHALL 能够通过配置的域名成功访问各个服务
5. IF 部署失败 THEN THE Test_Environment SHALL 提供清晰的错误信息以便排查问题
