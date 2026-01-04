# 部署前中间件校验 - Requirements Document

## Introduction

在部署 Magic Book 应用到 K8s 环境之前，需要快速验证所有依赖的数据中间件（MySQL、Redis、MinIO）是否已准备就绪并可访问。这可以避免部署后因中间件不可用而导致的应用启动失败。

当前项目中，中间件配置分散在 values 文件中，部署后才能发现连接问题。本功能通过 `make env-check ENV=test` 命令快速检测中间件连接性，在部署前主动发现问题。

## Requirements

### Requirement 1: MySQL 连接校验

**User Story:** 作为运维人员，我希望在部署前验证 MySQL 数据库连接正常，以确保应用启动后能够正常读写数据。

#### Acceptance Criteria

1. WHEN 校验 Job 启动 THEN 系统 SHALL 尝试连接到 MySQL 数据库
2. WHEN 连接成功 THEN 系统 SHALL 验证数据库是否存在
3. IF 数据库不存在 THEN 系统 SHALL 返回明确的错误信息并标记校验失败
4. WHEN 连接失败 THEN 系统 SHALL 返回具体的错误原因（网络、认证、权限等）
5. WHEN 连接超时（默认 5 秒）THEN 系统 SHALL 标记校验失败并返回超时信息
6. 系统 SHALL 支持通过 DSN 配置连接参数（host、port、用户名、密码、数据库名）

### Requirement 2: Redis 连接校验

**User Story:** 作为运维人员，我希望在部署前验证 Redis 缓存服务可访问，以确保应用能够正常使用缓存功能。

#### Acceptance Criteria

1. WHEN 校验 Job 启动 THEN 系统 SHALL 尝试连接到 Redis 服务器
2. WHEN 连接成功 THEN 系统 SHALL 执行 PING 命令验证服务响应
3. WHEN PING 返回 PONG THEN 系统 SHALL 标记 Redis 校验通过
4. WHEN 连接失败 THEN 系统 SHALL 返回具体的错误原因
5. WHEN 连接超时（默认 3 秒）THEN 系统 SHALL 标记校验失败
6. 系统 SHALL 支持通过地址和密码（可选）配置连接参数

### Requirement 3: MinIO 连接校验

**User Story:** 作为运维人员，我希望在部署前验证 MinIO 对象存储服务可访问，以确保应用能够正常存储和读取图片等文件。

#### Acceptance Criteria

1. WHEN 校验 Job 启动 THEN 系统 SHALL 尝试连接到 MinIO 服务
2. WHEN 连接成功 THEN 系统 SHALL 验证指定的 bucket 是否存在
3. IF bucket 不存在 THEN 系统 SHALL 根据配置决定是否自动创建或返回错误
4. WHEN 连接失败 THEN 系统 SHALL 返回具体的错误原因
5. WHEN 连接超时（默认 5 秒）THEN 系统 SHALL 标记校验失败
6. 系统 SHALL 支持通过 endpoint、access key、secret key 配置连接参数
7. 系统 SHALL 支持 HTTP/HTTPS 连接

### Requirement 4: Makefile 命令集成

**User Story:** 作为运维人员，我希望通过简单的 make 命令触发校验，方便在部署前快速检查环境。

#### Acceptance Criteria

1. WHEN 执行 `make env-check ENV=test` THEN 系统 SHALL 从 config/helm/values-test.yaml 读取配置
2. WHEN 执行 `make env-check ENV=uat` THEN 系统 SHALL 从 config/helm/values-uat.yaml 读取配置
3. WHEN 执行 `make env-check ENV=prd` THEN 系统 SHALL 从 config/helm/values-prd.yaml 读取配置
4. WHEN 执行 `make env-check ENV=dev` THEN 系统 SHALL 从 config/helm/values-dev.yaml 读取配置（如果存在）
5. 系统 SHALL 在 Makefile 中添加 env-check 目标到 .PHONY 声明
6. 系统 SHALL 在 help 信息中显示 env-check 命令用法
7. WHEN 校验完成 THEN 系统 SHALL 返回适当的退出码（0 成功，1 失败）
8. 系统 SHALL 支持通过命令行参数指定环境（默认 test）

### Requirement 5: 配置解析与敏感信息处理

**User Story:** 作为开发人员，我希望校验脚本能从 Helm values 文件中解析配置，并安全地处理敏感信息。

#### Acceptance Criteria

1. WHEN 执行检查 THEN 系统 SHALL 从对应的 values-{env}.yaml 文件解析中间件配置
2. WHEN 需要读取数据库密码 THEN 系统 SHALL 从 Secret 中获取（优先）或从环境变量读取
3. WHEN 需要读取 Redis 密码 THEN 系统 SHALL 从 Secret 中获取（如果存在）或使用空密码
4. WHEN 需要读取 MinIO 密钥 THEN 系统 SHALL 从 Secret 中获取
5. WHEN 输出配置信息 THEN 系统 SHALL 隐藏密码、密钥等敏感信息（显示为 ****）
6. WHEN Secret 不存在 THEN 系统 SHALL 使用 values 文件中的默认值（如果有）

### Requirement 6: 清晰的输出报告

**User Story:** 作为运维人员，我希望校验 Job 输出清晰的检查结果，便于快速定位问题。

#### Acceptance Criteria

1. WHEN 校验开始 THEN 系统 SHALL 输出检查开始信息和环境名称
2. WHEN 每个中间件检查完成 THEN 系统 SHALL 输出检查结果（✓ 成功 / ✗ 失败）
3. WHEN 所有检查完成 THEN 系统 SHALL 输出汇总信息
4. WHEN 检查失败 THEN 系统 SHALL 输出详细的错误信息和排查建议
5. 系统 SHALL 使用彩色输出（绿色成功、红色失败）提升可读性
6. 系统 SHALL 输出每个中间件的连接配置（隐藏敏感信息）

### Requirement 7: 快速失败机制

**User Story:** 作为运维人员，我希望校验 Job 能够快速失败，避免浪费时间等待不可用的中间件。

#### Acceptance Criteria

1. WHEN MySQL 连接失败 THEN 系统 SHALL 立即终止后续检查
2. WHEN Redis 连接失败 THEN 系统 SHALL 立即终止后续检查
3. WHEN MinIO 连接失败 THEN 系统 SHALL 立即终止后续检查
4. 系统 SHALL 设置合理的超时时间（MySQL 5s, Redis 3s, MinIO 5s）
5. 系统 SHALL 在失败时输出明确的错误信息

## Constraints

- 校验脚本应该轻量快速，总耗时不超过 30 秒
- 不应该对现有的中间件造成任何影响（不写入数据、不修改配置）
- 可以使用 kubectl exec 进入现有 Pod 进行检查，或创建临时的检查 Pod
- 应该能够从本地开发环境或 CI/CD 流水线中执行
