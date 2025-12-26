# Requirements Document

## Introduction

本文档描述了将 Magic Book 项目从现有的 Kustomize 部署方式迁移到 Helm Chart 的需求。当前项目使用 Kustomize 管理 K8s 资源，包含 dev/staging/prod 三个环境的 overlays。迁移到 Helm 后，将利用 Helm 的模板化能力和值文件管理，简化多环境部署流程，提高配置复用性和可维护性。

Helm Chart 将包含：
- API 后端服务（Go）
- H5 用户前端服务（React）
- Admin 管理后台服务（React）
- 数据库迁移 Job
- 相关的 Service、ConfigMap、Secret、Ingress 等资源

## Requirements

### Requirement 1: Helm Chart 基础结构

**User Story:** 作为运维人员，我希望有一个标准的 Helm Chart 目录结构，以便能够使用 Helm 命令进行部署和管理。

#### Acceptance Criteria

1. WHEN 创建 Helm Chart 时 THEN 系统 SHALL 生成符合 Helm 最佳实践的目录结构（Chart.yaml、values.yaml、templates/ 目录）
2. WHEN Chart.yaml 被创建时 THEN 系统 SHALL 包含项目名称、版本号、描述等元信息
3. WHEN values 被组织时 THEN 系统 SHALL 按照全局配置、各服务配置的层级结构组织

### Requirement 2: 多环境配置管理

**User Story:** 作为运维人员，我希望能够通过不同的 values 文件管理 dev/staging/prod 环境配置，以便实现一套 Chart 多环境部署。

#### Acceptance Criteria

1. WHEN 部署到不同环境时 THEN 系统 SHALL 支持通过 `helm install -f values-dev.yaml` 等方式指定环境配置
2. WHEN values 文件被组织时 THEN 系统 SHALL 创建 values-dev.yaml、values-staging.yaml、values-prod.yaml 三个环境配置文件
3. WHEN 环境配置被覆盖时 THEN 系统 SHALL 支持 values 文件中的嵌套覆盖（如 image.repository、image.tag）

### Requirement 3: Deployment 模板化

**User Story:** 作为运维人员，我希望能够通过一个 Deployment 模板支持三个服务的配置，以便减少模板代码重复。

#### Acceptance Criteria

1. WHEN 创建 Deployment 模板时 THEN 系统 SHALL 使用 Helm 的辅助函数（如 dict、list）支持多服务生成
2. WHEN 配置服务副本数时 THEN 系统 SHALL 支持通过 values 文件中 `replicas.api`、`replicas.h5`、`replicas.admin` 分别配置
3. WHEN 配置服务镜像时 THEN 系统 SHALL 支持通过 values 文件中 `image.api.repository`、`image.api.tag` 等配置

### Requirement 4: ConfigMap 和 Secret 管理

**User Story:** 作为运维人员，我希望敏感信息通过 Secret 管理，非敏感配置通过 ConfigMap 管理，以便符合安全最佳实践。

#### Acceptance Criteria

1. WHEN 创建 ConfigMap 时 THEN 系统 SHALL 从 values 文件中读取非敏感配置（如 Redis 地址、MinIO endpoint）
2. WHEN 创建 Secret 时 THEN 系统 SHALL 支持从 values 文件、文件或预创建的 Secret 中读取敏感信息
3. WHEN Secret 被创建时 THEN 系统 SHALL 支持 base64 编码的值或自动编码

### Requirement 5: Service 和 Ingress 模板

**User Story:** 作为运维人员，我希望 Service 和 Ingress 配置能够模板化，以便支持不同环境的域名和端口配置。

#### Acceptance Criteria

1. WHEN 创建 Service 时 THEN 系统 SHALL 根据服务名称和端口配置生成对应的 Service 资源
2. WHEN 创建 Ingress 时 THEN 系统 SHALL 支持通过 values 文件配置不同环境的主机名和 TLS 配置
3. WHEN Ingress 被创建时 THEN 系统 SHALL 支持为 h5、admin、api 三个服务配置不同的路径规则

### Requirement 6: 数据库迁移 Job

**User Story:** 作为运维人员，我希望数据库迁移能够作为 Helm 的 Hook 在部署时自动执行，以便确保数据库 schema 与代码版本一致。

#### Acceptance Criteria

1. WHEN Helm 安装或升级时 THEN 系统 SHALL 执行数据库迁移 Job
2. WHEN 迁移 Job 成功时 THEN 系统 SHALL 将 Job 标记为成功并继续部署
3. WHEN 迁移 Job 失败时 THEN 系统 SHALL 回滚部署并报告错误

### Requirement 7: 健康检查和资源配置

**User Story:** 作为运维人员，我希望能够通过 values 文件配置健康检查和资源限制，以便根据不同环境调整配置。

#### Acceptance Criteria

1. WHEN 配置 livenessProbe 时 THEN 系统 SHALL 支持通过 values 文件配置路径、端口、延迟、周期等参数
2. WHEN 配置 readinessProbe 时 THEN 系统 SHALL 支持通过 values 文件配置路径、端口、延迟、周期等参数
3. WHEN 配置资源限制时 THEN 系统 SHALL 支持通过 values 文件配置 requests 和 limits（cpu、memory）

### Requirement 8: 镜像拉取配置

**User Story:** 作为运维人员，我希望能够配置镜像拉取密钥和策略，以便从私有镜像仓库拉取镜像。

#### Acceptance Criteria

1. WHEN 配置 imagePullSecrets 时 THEN 系统 SHALL 支持通过 values 文件指定 Secret 名称
2. WHEN 配置 imagePullPolicy 时 THEN 系统 SHALL 支持通过 values 文件为不同服务配置不同的拉取策略（Always、IfNotPresent、Never）

### Requirement 9: 命名空间和标签管理

**User Story:** 作为运维人员，我希望能够通过 values 文件配置命名空间和资源标签，以便实现资源分组和追踪。

#### Acceptance Criteria

1. WHEN Helm 安装时 THEN 系统 SHALL 支持通过 `--namespace` 或 values 文件指定目标命名空间
2. WHEN 资源被创建时 THEN 系统 SHALL 自动添加通用的标签（如 app、release、helm.sh/chart）
3. WHEN 自定义标签被配置时 THEN 系统 SHALL 支持通过 values 文件为资源添加额外的标签

### Requirement 10: HPA (Horizontal Pod Autoscaler) 支持

**User Story:** 作为运维人员，我希望能够通过 Helm 启用 HPA，以便根据资源使用情况自动扩缩容。

#### Acceptance Criteria

1. WHEN HPA 被启用时 THEN 系统 SHALL 为 API 服务创建 HPA 资源
2. WHEN 配置 HPA 时 THEN 系统 SHALL 支持通过 values 文件配置最小/最大副本数、目标 CPU/内存使用率
3. WHEN HPA 被禁用时 THEN 系统 SHALL 不创建 HPA 资源，使用固定副本数

### Requirement 11: 部署脚本集成

**User Story:** 作为开发人员，我希望现有的 Makefile 和部署脚本能无缝切换到 Helm，以便保持现有的工作流。

#### Acceptance Criteria

1. WHEN 执行 make k8s-dev 时 THEN 系统 SHALL 使用 helm upgrade 命令部署到 dev 环境
2. WHEN 执行部署脚本时 THEN 系统 SHALL 支持通过环境变量或参数指定镜像 tag
3. WHEN 部署完成时 THEN 系统 SHALL 显示部署状态和访问地址

### Requirement 12: Rollback 和升级管理

**User Story:** 作为运维人员，我希望能够方便地进行版本回滚和升级，以便快速处理部署问题。

#### Acceptance Criteria

1. WHEN 执行 helm rollback 时 THEN 系统 SHALL 回滚到指定的历史版本
2. WHEN 执行 helm upgrade 时 THEN 系统 SHALL 保留已有的 ConfigMap 和 Secret（除非显式配置）
3. WHEN 升级失败时 THEN 系统 SHALL 自动回滚到上一个稳定版本（如果配置了 auto-rollback）

### Requirement 13: 依赖管理

**User Story:** 作为运维人员，我希望能够声明依赖的其他 Chart（如 MySQL、Redis Operator），以便简化集群依赖管理。

#### Acceptance Criteria

1. WHEN Chart.yaml 被创建时 THEN 系统 SHALL 支持通过 dependencies 字段声明依赖
2. WHEN 依赖被配置时 THEN 系统 SHALL 支持可选依赖（通过 values 文件中的 enabled 开关）
3. WHEN helm dependency update 被执行时 THEN 系统 SHALL 下载并更新依赖 Chart
