# 部署前中间件校验 - Design Document

## Overview

本功能提供一个独立的校验脚本，通过 `make env-check ENV=test` 命令快速检测 MySQL、Redis、MinIO 三个中间件的连接性。校验脚本从 Helm values 文件读取配置，使用轻量方式（kubectl exec 或临时 Pod）执行检查，输出清晰的检查结果。

设计原则：
- **简单快速**：使用现有的工具（如 mysqladmin、redis-cli、mc 或 curl），避免复杂依赖
- **非侵入性**：只读检查，不修改任何数据
- **易用性**：一条命令完成所有检查，结果一目了然
- **可扩展性**：方便添加新的中间件检查

## Architecture

```mermaid
graph TD
    A[make env-check ENV=test] --> B[scripts/env-check.sh]
    B --> C[解析 config/helm/values-test.yaml]
    B --> D[读取 K8s Secret]
    C --> E{检查方式选择}
    D --> E
    E -->|方式1: kubectl exec| F[复用现有 API Pod]
    E -->|方式2: 临时 Pod| G[创建临时检查 Pod]
    F --> H[MySQL 连接检查]
    F --> I[Redis 连接检查]
    F --> J[MinIO 连接检查]
    G --> H
    G --> I
    G --> J
    H --> K[汇总输出结果]
    I --> K
    J --> K
    K --> L[返回退出码]
```

### 执行流程

1. **配置解析**：从 `config/helm/values-{env}.yaml` 读取中间件配置
2. **密钥获取**：从 K8s Secret 读取敏感信息（MySQL DSN、Redis 密码、MinIO 密钥）
3. **检查执行**：
   - 方式 A（推荐）：使用 `kubectl exec` 进入现有的 API Pod 执行检查
   - 方式 B：创建临时 Pod 执行检查（适用于本地环境或没有 Pod 的情况）
4. **结果汇总**：输出每个中间件的检查状态和详细错误信息
5. **退出返回**：全部成功返回 0，任一失败返回 1

## Components and Interfaces

### 1. env-check.sh 脚本

**位置**: `scripts/env-check.sh`

**职责**:
- 解析命令行参数（环境名称）
- 解析 Helm values 文件（使用 yq 或 grep/awk）
- 从 K8s Secret 读取敏感信息
- 执行各中间件的检查
- 输出检查结果

**接口**:
```bash
scripts/env-check.sh <env>
```

**返回值**:
- 0: 所有检查通过
- 1: 任一检查失败

### 2. Makefile 集成

**位置**: `Makefile`

**新增目标**:
```makefile
.PHONY: env-check
env-check: ## 环境中间件校验
	@./scripts/env-check.sh $(ENV)
```

**使用方式**:
```bash
make env-check ENV=test  # 检查 test 环境
make env-check ENV=uat   # 检查 uat 环境
make env-check ENV=prd   # 检查 prd 环境
make env-check           # 默认检查 test 环境
```

### 3. 配置解析模块

从 Helm values 文件解析中间件配置：

```yaml
# config/helm/values-test.yaml 示例
configMap:
  redis:
    addr: redis.dev-services.svc.cluster.local:6379
    db: "1"
  minio:
    endpoint: minio-api.dev-services.svc.cluster.local:9000
    bucket: magicbook
    useSSL: "false"

secret:
  mysqlDSN: root:password@tcp(mysql-host:3306)/magicbook
  redisPassword: ""
  minioAccessKey: minioadmin
  minioSecretKey: minioadmin123
```

### 4. 检查函数

#### 4.1 MySQL 检查

**方法选择**:
- 方式 A: 使用 `mysqladmin ping`（如果可用）
- 方式 B: 使用 Go 的 `database/sql` 包执行简单查询
- 方式 C: 使用 `nc` 或 `telnet` 检查端口连通性（最后备选）

**检查内容**:
- TCP 连接性
- 数据库认证
- 指定数据库是否存在

#### 4.2 Redis 检查

**方法选择**:
- 方式 A: 使用 `redis-cli ping`（如果 Pod 中已安装）
- 方式 B: 使用 Go 的 `go-redis/redis` 库
- 方式 C: 使用 `nc` 检查端口连通性

**检查内容**:
- TCP 连接性
- PING-PONG 响应
- 认证（如果有密码）

#### 4.3 MinIO 检查

**方法选择**:
- 方式 A: 使用 `mc admin info`（MinIO Client）
- 方式 B: 使用 Go 的 `minio/minio-go` SDK
- 方式 C: 使用 HTTP 请求检查健康端点

**检查内容**:
- HTTP/HTTPS 连接性
- 认证（Access Key/Secret Key）
- 指定 bucket 是否存在

## Data Models

### 检查结果结构

```go
type CheckResult struct {
    Component string    // 中间件名称: mysql, redis, minio
    Status    string    // 状态: success, failed
    Message   string    // 详细信息
    Duration  int64     // 耗时（毫秒）
}
```

### 配置结构

从 values 文件解析的配置：

```go
type MiddlewareConfig struct {
    Environment string                  // test, uat, prd
    Namespace   string                  // K8s namespace
    MySQL       MySQLConfig             // MySQL 配置
    Redis       RedisConfig             // Redis 配置
    MinIO       MinIOConfig             // MinIO 配置
}

type MySQLConfig struct {
    DSN        string // 数据源名称
    Host       string // 从 DSN 解析
    Port       int    // 从 DSN 解析
    Database   string // 从 DSN 解析
}

type RedisConfig struct {
    Addr     string // 地址:端口
    DB       string // 数据库编号
    Password string // 密码（可能为空）
}

type MinIOConfig struct {
    Endpoint   string // endpoint:port
    AccessKey  string // 访问密钥
    SecretKey  string // 秘密密钥
    Bucket     string // bucket 名称
    UseSSL     bool   // 是否使用 HTTPS
}
```

## Error Handling

### 错误分类

| 错误类型 | 处理策略 | 输出信息 |
|---------|---------|---------|
| 配置文件不存在 | 立即失败 | "配置文件不存在: {path}" |
| Secret 不存在 | 尝试使用默认值，失败则退出 | "Secret 不存在: {name}" |
| 连接超时 | 立即失败，显示超时时间 | "连接超时: {component} ({timeout}s)" |
| 认证失败 | 立即失败，显示具体原因 | "认证失败: {error}" |
| 端口不通 | 立即失败 | "端口不通: {host}:{port}" |
| 数据库不存在 | 可配置：失败或仅警告 | "数据库不存在: {database}" |
| Bucket 不存在 | 可配置：失败或仅警告 | "Bucket 不存在: {bucket}" |

### 超时配置

```bash
MYSQL_TIMEOUT=5    # MySQL 连接超时（秒）
REDIS_TIMEOUT=3    # Redis 连接超时（秒）
MINIO_TIMEOUT=5    # MinIO 连接超时（秒）
```

### 输出格式

成功案例：
```
==> 环境中间件校验: test
时间: 2025-12-30 16:00:00

[1/3] MySQL 连接检查...
  地址: mysql-host:3306
  数据库: magicbook
  ✓ 连接成功 (23ms)

[2/3] Redis 连接检查...
  地址: redis.dev-services.svc.cluster.local:6379
  DB: 1
  ✓ 连接成功 (12ms)

[3/3] MinIO 连接检查...
  地址: minio-api.dev-services.svc.cluster.local:9000
  Bucket: magicbook
  ✓ 连接成功 (45ms)

==> 所有检查通过 ✓
```

失败案例：
```
==> 环境中间件校验: test
时间: 2025-12-30 16:00:00

[1/3] MySQL 连接检查...
  地址: mysql-host:3306
  数据库: magicbook
  ✗ 连接失败: dial tcp: lookup mysql-host: no such host
  建议: 检查 DNS 配置和服务可用性

==> 检查失败 ✗
```

## Testing Strategy

### 单元测试

1. **配置解析测试**
   - 测试正确的 values 文件解析
   - 测试缺少字段的 values 文件
   - 测试 Secret 不存在时的降级处理

2. **检查函数测试**
   - Mock 各种连接成功/失败场景
   - 测试超时处理
   - 测试错误信息格式

### 集成测试

1. **真实环境测试**
   - 在有中间件的环境中执行检查
   - 验证所有中间件检查都通过
   - 验证输出格式正确

2. **故障场景测试**
   - 关闭 MySQL 服务，验证错误捕获
   - 使用错误的密码，验证认证失败处理
   - 网络隔离场景，验证超时处理

### 测试环境

- **本地测试**: 使用 Docker Compose 启动的中间件
- **K8s 测试**: 使用 inner 集群的 test 环境中间件
- **CI/CD 集成**: 在部署流水线中加入校验步骤

## Implementation Considerations

### 依赖选择

1. **配置解析**
   - 首选: `yq` (便携式 YAML 解析器)
   - 备选: `grep` + `awk` (纯 shell，无额外依赖)

2. **检查工具**
   - 方式 A: Shell 工具 (mysqladmin, redis-cli, mc)
   - 方式 B: Go 单个二进制文件 (自包含，跨平台)

3. **K8s 交互**
   - `kubectl` (假设已安装)

### 性能考虑

- 总执行时间目标: < 10 秒
- 并发执行: 三个中间件检查可以并发进行（使用后台任务或 goroutine）
- 超时控制: 每个检查独立超时，避免无限等待

### 安全考虑

- 密码不在输出中明文显示
- Secret 读取权限控制
- 日志中不记录敏感信息
