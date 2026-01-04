# 设计文档 - 测试环境中间件配置更新

## 概述

本设计文档描述了如何更新 Magic Book 项目的测试环境配置，使其能够连接到 `dev-services` 命名空间中的共享数据中间件服务，并实现一个预部署检查服务来验证中间件的可用性。

### 目标

1. 更新 Helm Chart 配置文件 `config/helm/values-test.yaml`，使用正确的中间件连接信息
2. 创建预部署检查服务 `services/check`，用 Go 语言实现
3. 创建 Helm Job 模板，在部署前自动执行检查
4. 确保应用能够成功部署到 `yuni-ai-test` 命名空间
5. 使用 `*.inner.inspirai.store` 域名提供服务访问

### 设计原则

- **安全优先**: 敏感信息（密码、密钥）存储在 Secret 中，非敏感信息存储在 ConfigMap 中
- **环境隔离**: 使用 Redis DB 编号实现数据隔离
- **预检验证**: 在部署前验证所有中间件的连接性，避免部署失败
- **幂等性**: 检查服务可以多次执行而不产生副作用
- **可观测性**: 提供详细的日志输出，便于问题排查

## 架构

### 系统组件

```
┌─────────────────────────────────────────────────────────────┐
│                    yuni-ai-test 命名空间                      │
│                                                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  API Service │  │  H5 Service  │  │ Admin Service│      │
│  └──────┬───────┘  └──────────────┘  └──────────────┘      │
│         │                                                     │
│         │ 读取配置                                            │
│         ▼                                                     │
│  ┌──────────────┐  ┌──────────────┐                         │
│  │  ConfigMap   │  │    Secret    │                         │
│  └──────────────┘  └──────────────┘                         │
│         │                  │                                  │
│         └──────────┬───────┘                                 │
│                    │                                          │
│         ┌──────────▼───────────┐                             │
│         │  Pre-Install Check   │                             │
│         │       Job            │                             │
│         └──────────┬───────────┘                             │
└────────────────────┼─────────────────────────────────────────┘
                     │
                     │ 跨命名空间访问
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                  dev-services 命名空间                        │
│                                                               │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐   │
│  │  MySQL   │  │  Redis   │  │ MongoDB  │  │  MinIO   │   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### 部署流程

```
1. Helm Install/Upgrade 开始
   ↓
2. Pre-Install Hook: 创建 ConfigMap 和 Secret
   ↓
3. Pre-Install Hook: 执行 Check Job
   ↓
4. Check Job 验证所有中间件连接
   ├─ MySQL 连接测试
   ├─ Redis 连接测试
   ├─ MongoDB 连接测试
   └─ MinIO 连接测试
   ↓
5. 如果检查通过，继续部署
   ├─ 创建 Services
   ├─ 创建 Deployments
   └─ 创建 Ingress
   ↓
6. 部署完成
```

## 组件和接口

### 1. Helm Values 配置文件

**文件路径**: `config/helm/values-test.yaml`

**配置结构**:

```yaml
global:
  env: test
  imagePullSecrets:
    - name: docker-registry-secret

replicas:
  api: 2
  h5: 2
  admin: 1

ingress:
  enabled: true
  className: traefik
  annotations:
    traefik.ingress.kubernetes.io/router.entrypoints: web,websecure
  hosts:
    api: book-api.inner.inspirai.store
    h5: book.inner.inspirai.store
    admin: book-admin.inner.inspirai.store
  tls: []

configMap:
  redis:
    addr: redis.dev-services.svc.cluster.local:6379
    db: "1"
  minio:
    endpoint: minio-api.dev-services.svc.cluster.local:9000
    bucket: magicbook
    useSSL: "false"

secret:
  create: false  # 使用预创建的 Secret

hpa:
  enabled: false
```

**Secret 内容** (需要预先创建):

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: magic-book
  namespace: yuni-ai-test
type: Opaque
stringData:
  mysql-dsn: "devuser:kyeO0JYhhO3R4XLeQg6APRgXTi/XAimp@tcp(mysql.dev-services.svc.cluster.local:3306)/devdb?charset=utf8mb4&parseTime=True&loc=Local"
  redis-password: "HL+4E5JXv2zGQ1TivobhKcNvXtdSB189"
  jwt-secret: "test-jwt-secret-change-me"
  minio-access-key: "minioadmin"
  minio-secret-key: "c4vap2id5+D3iacpxXa5/2nBDK9rmVC6"
  gemini-api-key: ""
```

### 2. 预部署检查服务

**目录结构**:

```
services/check/
├── cmd/
│   └── check/
│       └── main.go          # 主程序入口
├── internal/
│   ├── config/
│   │   └── config.go        # 配置加载
│   └── checker/
│       ├── checker.go       # 检查器接口
│       ├── mysql.go         # MySQL 检查器
│       ├── redis.go         # Redis 检查器
│       ├── mongodb.go       # MongoDB 检查器
│       └── minio.go         # MinIO 检查器
├── Dockerfile               # 容器镜像构建
├── go.mod                   # Go 模块定义
└── go.sum                   # 依赖锁定
```

**核心接口**:

```go
// Checker 定义检查器接口
type Checker interface {
    // Name 返回检查器名称
    Name() string
    
    // Check 执行检查，返回错误表示检查失败
    Check(ctx context.Context) error
}

// Result 检查结果
type Result struct {
    Name    string        // 检查器名称
    Success bool          // 是否成功
    Error   error         // 错误信息
    Duration time.Duration // 执行时长
}
```

**检查器实现**:

1. **MySQL 检查器**
   - 连接到 MySQL
   - 验证指定的数据库是否存在（从 DSN 中解析数据库名）
   - 执行 `SELECT 1` 查询验证数据库可访问
   - 验证用户对数据库有读写权限

2. **Redis 检查器**
   - 连接到 Redis
   - 执行 `PING` 命令
   - 验证密码正确

3. **MongoDB 检查器**
   - 连接到 MongoDB
   - 列出数据库
   - 验证认证成功

4. **MinIO 检查器**
   - 连接到 MinIO
   - 列出 buckets
   - 验证 bucket 存在或可创建

### 3. Helm Check Job 模板

**文件路径**: `helm/magic-book/templates/check-job.yaml`

**模板内容**:

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ include "magic-book.fullname" . }}-check
  labels:
    {{- include "magic-book.labels" . | nindent 4 }}
  annotations:
    "helm.sh/hook": pre-install,pre-upgrade
    "helm.sh/hook-weight": "-10"
    "helm.sh/hook-delete-policy": before-hook-creation
spec:
  ttlSecondsAfterFinished: 300
  backoffLimit: 2
  template:
    metadata:
      labels:
        app: magic-book-check
    spec:
      restartPolicy: Never
      containers:
      - name: check
        image: "{{ .Values.image.check.repository }}:{{ .Values.image.check.tag }}"
        imagePullPolicy: {{ .Values.image.check.pullPolicy }}
        env:
        - name: MYSQL_DSN
          valueFrom:
            secretKeyRef:
              name: {{ include "magic-book.fullname" . }}
              key: mysql-dsn
        - name: REDIS_ADDR
          valueFrom:
            configMapKeyRef:
              name: {{ include "magic-book.fullname" . }}
              key: redis-addr
        - name: REDIS_PASSWORD
          valueFrom:
            secretKeyRef:
              name: {{ include "magic-book.fullname" . }}
              key: redis-password
        - name: REDIS_DB
          valueFrom:
            configMapKeyRef:
              name: {{ include "magic-book.fullname" . }}
              key: redis-db
        - name: MINIO_ENDPOINT
          valueFrom:
            configMapKeyRef:
              name: {{ include "magic-book.fullname" . }}
              key: minio-endpoint
        - name: MINIO_ACCESS_KEY
          valueFrom:
            secretKeyRef:
              name: {{ include "magic-book.fullname" . }}
              key: minio-access-key
        - name: MINIO_SECRET_KEY
          valueFrom:
            secretKeyRef:
              name: {{ include "magic-book.fullname" . }}
              key: minio-secret-key
        - name: MINIO_BUCKET
          valueFrom:
            configMapKeyRef:
              name: {{ include "magic-book.fullname" . }}
              key: minio-bucket
        - name: MINIO_USE_SSL
          valueFrom:
            configMapKeyRef:
              name: {{ include "magic-book.fullname" . }}
              key: minio-use-ssl
```

## 数据模型

### 配置数据结构

```go
// Config 检查服务配置
type Config struct {
    // MySQL 配置
    MySQLDSN string
    
    // Redis 配置
    RedisAddr     string
    RedisPassword string
    RedisDB       int
    
    // MongoDB 配置 (可选，当前项目未使用)
    MongoDBURI string
    
    // MinIO 配置
    MinIOEndpoint  string
    MinIOAccessKey string
    MinIOSecretKey string
    MinIOBucket    string
    MinIOUseSSL    bool
}
```

### 检查结果数据结构

```go
// CheckReport 检查报告
type CheckReport struct {
    StartTime time.Time
    EndTime   time.Time
    Results   []Result
    Success   bool  // 所有检查是否都成功
}

// Result 单个检查结果
type Result struct {
    Name     string
    Success  bool
    Error    error
    Duration time.Duration
    Details  map[string]interface{}  // 额外的检查详情
}
```

## 正确性属性

*属性是一个特征或行为，应该在系统的所有有效执行中保持为真——本质上是关于系统应该做什么的形式化陈述。属性作为人类可读规范和机器可验证正确性保证之间的桥梁。*


### 属性 1: 配置文件内容正确性

*对于任何* 测试环境的 Helm values 配置文件，所有中间件连接信息和 Ingress 域名配置都应该与 `dev-services` 命名空间的服务地址和 `*.inner.inspirai.store` 域名规范一致。

**验证: 需求 1.1, 1.2, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 3.3, 4.1, 4.2, 4.3, 4.4**

### 属性 2: 敏感信息隔离

*对于任何* 配置项，如果它包含密码、密钥或认证信息，则应该存储在 Secret 中而不是 ConfigMap 中；如果它是非敏感的地址或端点信息，则应该存储在 ConfigMap 中。

**验证: 需求 3.1, 3.2**

### 属性 3: 中间件连接性检查

*对于任何* 配置的中间件服务（MySQL、Redis、MinIO），检查器都应该能够成功连接并执行基本操作（查询、PING、列出资源）。

**验证: 需求 5.2, 5.3, 5.5**

### 属性 4: 检查失败时的错误处理

*对于任何* 失败的中间件检查，检查服务应该返回非零退出码并输出包含失败原因的详细错误信息。

**验证: 需求 5.6**

### 属性 5: 检查成功时的退出码

*对于任何* 成功完成所有检查的执行，检查服务应该返回零退出码并输出成功信息。

**验证: 需求 5.7**

## 错误处理

### 配置错误

1. **缺失必需配置**: 如果环境变量缺失，检查服务应该立即失败并输出清晰的错误信息
2. **配置格式错误**: 如果配置格式不正确（如 DSN 格式错误），应该在解析阶段失败
3. **配置值无效**: 如果配置值无效（如端口号超出范围），应该在验证阶段失败

### 连接错误

1. **网络不可达**: 如果无法连接到中间件服务，应该输出网络错误信息和目标地址
2. **认证失败**: 如果密码或密钥错误，应该明确指出认证失败
3. **超时**: 如果连接超时，应该输出超时信息和等待时长
4. **服务不可用**: 如果服务存在但不响应，应该输出服务状态信息
5. **数据库不存在**: 如果 MySQL 数据库不存在，应该明确指出数据库名称和建议创建
6. **权限不足**: 如果用户对数据库没有足够权限，应该输出权限错误信息

### 错误输出格式

所有错误信息应该包含：
- 错误发生的检查器名称
- 错误类型（连接、认证、超时等）
- 详细的错误描述
- 建议的排查步骤（如果适用）

示例错误输出：

```
[ERROR] MySQL Check Failed
  Type: Connection Error
  Details: dial tcp 10.0.0.1:3306: i/o timeout
  Suggestion: Check if MySQL service is running and accessible from yuni-ai-test namespace

[ERROR] MySQL Check Failed
  Type: Database Not Found
  Details: database 'devdb' does not exist
  Suggestion: Create the database or verify the database name in MYSQL_DSN
  
[ERROR] Redis Check Failed
  Type: Authentication Error
  Details: NOAUTH Authentication required
  Suggestion: Verify REDIS_PASSWORD is correct in Secret
```

## 测试策略

### 单元测试

1. **配置解析测试**
   - 测试从环境变量正确加载配置
   - 测试缺失配置时的错误处理
   - 测试配置验证逻辑

2. **检查器接口测试**
   - 测试每个检查器的基本功能
   - 测试错误情况的处理
   - 测试超时机制

3. **结果聚合测试**
   - 测试多个检查结果的聚合
   - 测试成功/失败判断逻辑
   - 测试报告生成

### 属性测试

属性测试用于验证通用的正确性属性，每个测试至少运行 100 次以覆盖各种输入情况。

1. **属性测试 1: 配置文件内容正确性**
   - **Feature: test-env-middleware-config, Property 1: 配置文件内容正确性**
   - 读取 `config/helm/values-test.yaml` 文件
   - 验证所有中间件地址、端口、凭证配置正确
   - 验证所有 Ingress 域名配置正确
   - 验证环境隔离配置（Redis DB、副本数、HPA）正确

2. **属性测试 2: 敏感信息隔离**
   - **Feature: test-env-middleware-config, Property 2: 敏感信息隔离**
   - 生成随机的配置项列表
   - 对于每个配置项，验证敏感信息在 secret 部分，非敏感信息在 configMap 部分
   - 验证没有敏感信息泄露到 ConfigMap

3. **属性测试 3: 中间件连接性检查**
   - **Feature: test-env-middleware-config, Property 3: 中间件连接性检查**
   - 使用有效的中间件配置
   - 执行所有检查器
   - 验证所有检查都成功

4. **属性测试 4: 检查失败时的错误处理**
   - **Feature: test-env-middleware-config, Property 4: 检查失败时的错误处理**
   - 生成随机的无效配置（错误的密码、不存在的地址等）
   - 执行检查器
   - 验证返回非零退出码
   - 验证错误信息包含失败原因

5. **属性测试 5: 检查成功时的退出码**
   - **Feature: test-env-middleware-config, Property 5: 检查成功时的退出码**
   - 使用有效的中间件配置
   - 执行完整的检查流程
   - 验证返回零退出码
   - 验证输出包含成功信息

### 集成测试

1. **本地集成测试**
   - 使用 Docker Compose 启动本地中间件服务
   - 运行检查服务验证连接性
   - 验证错误场景（停止服务、错误密码等）

2. **Kubernetes 集成测试**
   - 在测试集群中部署 Helm Chart
   - 验证 Check Job 成功执行
   - 验证所有 Pod 正常启动
   - 验证 Ingress 配置正确

### 测试工具和框架

- **Go 测试框架**: 使用标准库 `testing` 包
- **属性测试库**: 使用 `gopter` 或 `rapid` 进行属性测试
- **Mock 工具**: 使用 `gomock` 或 `testify/mock` 进行依赖模拟
- **YAML 解析**: 使用 `gopkg.in/yaml.v3` 解析配置文件

## 实现注意事项

### 1. 配置文件更新

- 确保 `config/helm/values-test.yaml` 中的所有地址使用完全限定域名（FQDN）
- 使用 `secret.create: false` 避免在 Helm Chart 中硬编码敏感信息
- 预先在 `yuni-ai-test` 命名空间创建 Secret

### 2. 检查服务实现

- 使用上下文（context）实现超时控制，默认超时 10 秒
- 每个检查器独立执行，一个失败不影响其他检查器
- 使用结构化日志输出，便于问题排查
- 实现优雅的错误处理，避免 panic

### 3. Docker 镜像构建

- 使用多阶段构建减小镜像大小
- 基础镜像使用 `golang:1.21-alpine` 进行构建
- 运行镜像使用 `alpine:latest` 减小体积
- 镜像推送到与其他服务相同的镜像仓库

### 4. Helm Chart 集成

- Check Job 使用 `pre-install` 和 `pre-upgrade` hook
- 设置合适的 `hook-weight` 确保在其他资源之前执行
- 使用 `hook-delete-policy: before-hook-creation` 避免 Job 堆积
- 设置 `ttlSecondsAfterFinished` 自动清理完成的 Job

### 5. 安全考虑

- 不在日志中输出完整的密码或密钥
- 使用 Secret 而不是 ConfigMap 存储敏感信息
- 限制 Check Job 的权限，只需要网络访问权限
- 使用只读文件系统运行容器（如果可能）

### 6. 可观测性

- 输出结构化日志，包含时间戳和检查器名称
- 记录每个检查的执行时长
- 在成功时输出摘要信息
- 在失败时输出详细的错误堆栈

## 部署步骤

### 1. 创建 Secret

```bash
kubectl create secret generic magic-book \
  --from-literal=mysql-dsn='devuser:kyeO0JYhhO3R4XLeQg6APRgXTi/XAimp@tcp(mysql.dev-services.svc.cluster.local:3306)/devdb?charset=utf8mb4&parseTime=True&loc=Local' \
  --from-literal=redis-password='HL+4E5JXv2zGQ1TivobhKcNvXtdSB189' \
  --from-literal=jwt-secret='test-jwt-secret-change-me' \
  --from-literal=minio-access-key='minioadmin' \
  --from-literal=minio-secret-key='c4vap2id5+D3iacpxXa5/2nBDK9rmVC6' \
  --from-literal=gemini-api-key='' \
  --namespace=yuni-ai-test
```

### 2. 构建检查服务镜像

```bash
cd services/check
docker build -t yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-check:latest .
docker push yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-check:latest
```

### 3. 部署 Helm Chart

```bash
helm upgrade --install magic-book ./helm/magic-book \
  --namespace yuni-ai-test \
  --create-namespace \
  --values config/helm/values-test.yaml \
  --wait \
  --timeout 10m
```

### 4. 验证部署

```bash
# 检查 Check Job 状态
kubectl get jobs -n yuni-ai-test

# 查看 Check Job 日志
kubectl logs -n yuni-ai-test job/magic-book-check

# 检查 Pod 状态
kubectl get pods -n yuni-ai-test

# 检查 Ingress
kubectl get ingress -n yuni-ai-test

# 测试服务访问
curl https://book-api.inner.inspirai.store/health
curl https://book.inner.inspirai.store/health
curl https://book-admin.inner.inspirai.store/health
```

## 回滚计划

如果部署失败，可以使用以下步骤回滚：

```bash
# 查看历史版本
helm history magic-book -n yuni-ai-test

# 回滚到上一个版本
helm rollback magic-book -n yuni-ai-test

# 或回滚到特定版本
helm rollback magic-book <revision> -n yuni-ai-test
```

## 监控和告警

### 关键指标

1. **Check Job 成功率**: 监控 Check Job 的成功/失败次数
2. **检查执行时长**: 监控每个检查器的执行时间
3. **Pod 健康状态**: 监控所有 Pod 的健康检查状态
4. **Ingress 响应时间**: 监控通过 Ingress 访问服务的响应时间

### 告警规则

1. Check Job 连续失败 3 次
2. 任何 Pod 处于非 Running 状态超过 5 分钟
3. 健康检查失败率超过 10%
4. Ingress 响应时间超过 5 秒

## 维护和更新

### 配置更新

当需要更新配置时：

1. 更新 `config/helm/values-test.yaml` 文件
2. 如果涉及敏感信息，更新 Secret
3. 执行 `helm upgrade` 命令
4. Check Job 会自动执行验证

### 中间件迁移

如果需要迁移到新的中间件服务：

1. 更新 `docs/CONNECTIONS.md` 文档
2. 更新 `config/helm/values-test.yaml` 配置
3. 更新 Secret 中的连接信息
4. 执行部署，Check Job 会验证新的连接

### 添加新的检查项

如果需要添加新的中间件检查：

1. 在 `services/check/internal/checker/` 下实现新的检查器
2. 在 `main.go` 中注册新的检查器
3. 更新 Helm Chart 模板，添加新的环境变量
4. 重新构建和部署检查服务镜像
