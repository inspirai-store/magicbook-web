# Design Document

## Overview

本设计描述了将 Magic Book 项目从 Kustomize 迁移到 Helm Chart 的技术方案。Helm Chart 将提供更好的模板化能力、值文件管理和版本控制，同时保持与现有 Makefile 工作流的兼容性。

### 设计目标

1. **保持兼容性**：现有的 `make test`、`make uat` 命令继续工作
2. **模板复用**：一个 Deployment 模板支持三个服务
3. **多环境支持**：通过 values 文件管理 dev/staging/prod 配置
4. **安全性**：敏感信息通过 Secret 或外部文件管理
5. **可维护性**：Chart 结构清晰，易于扩展

## Architecture

### Chart 目录结构

```
helm/magic-book/
├── Chart.yaml                  # Chart 元信息
├── values.yaml                 # 默认配置
├── values-dev.yaml             # dev 环境配置
├── values-staging.yaml         # staging 环境配置
├── values-prod.yaml            # prod 环境配置
└── templates/
    ├── _helpers.tpl            # 模板辅助函数
    ├── deployment.yaml         # Deployment 模板（三服务通用）
    ├── service.yaml            # Service 模板（三服务通用）
    ├── ingress.yaml            # Ingress 配置
    ├── configmap.yaml          # ConfigMap
    ├── secret.yaml             # Secret（可选，建议外部管理）
    ├── migration-job.yaml      # 数据库迁移 Job
    ├── hpa.yaml                # HPA（可选）
    └── NOTES.txt               # 安装后提示信息
```

### 架构图

```mermaid
graph TB
    subgraph "Helm Chart"
        A[Chart.yaml]
        B[values.yaml]
        C[values-dev.yaml]
        D[values-staging.yaml]
        E[values-prod.yaml]
        F[templates/]
    end

    subgraph "Kubernetes Resources"
        G[Deployment - API]
        H[Deployment - H5]
        I[Deployment - Admin]
        J[Service - API]
        K[Service - H5]
        L[Service - Admin]
        M[Ingress]
        N[ConfigMap]
        O[Secret]
        P[Migration Job]
        Q[HPA]
    end

    A --> F
    B --> F
    C --> F
    D --> F
    E --> F
    F --> G
    F --> H
    F --> I
    F --> J
    F --> K
    F --> L
    F --> M
    F --> N
    F --> O
    F --> P
    F --> Q
```

## Components and Interfaces

### 1. Chart.yaml

定义 Chart 的元信息：

```yaml
apiVersion: v2
name: magic-book
description: AI 绘本平台 - Magic Book Helm Chart
type: application
version: 0.1.0
appVersion: "0.1.0"
keywords:
  - ai
  - picture-book
  - react
  - go
maintainers:
  - name: Magic Book Team
```

### 2. Values 结构设计

采用分层结构，支持全局配置和服务级配置：

```yaml
# 全局配置
global:
  namespace: default
  imagePullSecrets: []
  env: production

# 镜像仓库配置
image:
  api:
    repository: yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api
    tag: latest
    pullPolicy: IfNotPresent
  h5:
    repository: yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-h5
    tag: latest
    pullPolicy: IfNotPresent
  admin:
    repository: yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-admin
    tag: latest
    pullPolicy: IfNotPresent

# 副本数配置
replicas:
  api: 2
  h5: 2
  admin: 1

# 服务配置
services:
  api:
    port: 8080
    servicePort: 80
    enabled: true
  h5:
    port: 80
    servicePort: 80
    enabled: true
  admin:
    port: 80
    servicePort: 80
    enabled: true

# Ingress 配置
ingress:
  enabled: true
  className: traefik
  annotations:
    traefik.ingress.kubernetes.io/router.entrypoints: web,websecure
  hosts:
    api: api.magic-book.example.com
    h5: magic-book.example.com
    admin: admin.magic-book.example.com
  tls: []

# ConfigMap 配置
configMap:
  redis:
    addr: redis.dev-services.svc.cluster.local:6379
    db: "0"
    password: ""
  minio:
    endpoint: minio-api.dev-services.svc.cluster.local:9000
    bucket: magicbook
    useSSL: "false"

# Secret 配置（建议使用 --set-file 或预创建 Secret）
secret:
  create: false  # 设为 true 会从 values 创建 Secret（不推荐生产）
  mysqlDSN: root:password@tcp(mysql-service:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local
  jwtSecret: change-me-in-production
  minioAccessKey: minio
  minioSecretKey: minio123
  geminiApiKey: ""

# 迁移 Job 配置
migration:
  enabled: true
  image:
    repository: yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api
    tag: latest
  ttlSecondsAfterFinished: 300
  backoffLimit: 3
  timeout: 300

# HPA 配置
hpa:
  enabled: false
  api:
    minReplicas: 2
    maxReplicas: 10
    targetCPUUtilizationPercentage: 80
    targetMemoryUtilizationPercentage: 80

# 资源配置
resources:
  api:
    requests:
      memory: "128Mi"
      cpu: "100m"
    limits:
      memory: "512Mi"
      cpu: "500m"
  h5:
    requests:
      memory: "64Mi"
      cpu: "50m"
    limits:
      memory: "256Mi"
      cpu: "200m"
  admin:
    requests:
      memory: "64Mi"
      cpu: "50m"
    limits:
      memory: "256Mi"
      cpu: "200m"

# 健康检查配置
livenessProbe:
  api:
    path: /health
    initialDelaySeconds: 10
    periodSeconds: 10
  h5:
    path: /health
    initialDelaySeconds: 5
    periodSeconds: 10
  admin:
    path: /health
    initialDelaySeconds: 5
    periodSeconds: 10

readinessProbe:
  api:
    path: /health
    initialDelaySeconds: 5
    periodSeconds: 5
  h5:
    path: /health
    initialDelaySeconds: 3
    periodSeconds: 5
  admin:
    path: /health
    initialDelaySeconds: 3
    periodSeconds: 5

# Pod 标签和注解
podLabels: {}
podAnnotations: {}
```

### 3. 模板辅助函数 (_helpers.tpl)

定义通用的模板函数：

```yaml
{{- /*
生成服务名称
*/ -}}
{{- define "magic-book.fullname" -}}
{{- printf "%s-%s" (include "magic-book.name" .) .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- /*
生成服务特定的名称
*/ -}}
{{- define "magic-book.serviceName" -}}
{{- printf "%s-%s" (include "magic-book.fullname" .) .name | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- /*
渲染环境变量
*/ -}}
{{- define "magic-book.envVars" -}}
{{- if eq .name "api" -}}
- name: ENV
  value: {{ .global.env | quote }}
- name: MYSQL_DSN
  valueFrom:
    secretKeyRef:
      name: {{ include "magic-book.fullname" . }}
      key: mysql-dsn
{{- end -}}
{{- end -}}
```

### 4. Deployment 模板 (deployment.yaml)

使用 `range` 循环生成三个服务的 Deployment：

```yaml
{{- range $service, $config := .Values.services }}
{{- if $config.enabled }}
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ include "magic-book.serviceName" (dict "name" $service "context" $) }}
  labels:
    app: magic-book-{{ $service }}
    {{- include "magic-book.labels" $ | nindent 4 }}
spec:
  replicas: {{ get $.Values.replicas $service }}
  selector:
    matchLabels:
      app: magic-book-{{ $service }}
  template:
    metadata:
      labels:
        app: magic-book-{{ $service }}
        {{- include "magic-book.selectorLabels" $ | nindent 8 }}
    spec:
      {{- with $.Values.global.imagePullSecrets }}
      imagePullSecrets:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      containers:
      - name: {{ $service }}
        image: "{{ get $.Values.image $service | get "repository" }}:{{ get $.Values.image $service | get "tag" }}"
        imagePullPolicy: {{ get $.Values.image $service | get "pullPolicy" }}
        ports:
        - containerPort: {{ $config.port }}
        {{- if eq $service "api" }}
        env:
        - name: ENV
          value: {{ $.Values.global.env | quote }}
        - name: MYSQL_DSN
          valueFrom:
            secretKeyRef:
              name: {{ include "magic-book.fullname" $ }}
              key: mysql-dsn
        - name: REDIS_ADDR
          valueFrom:
            configMapKeyRef:
              name: {{ include "magic-book.fullname" $ }}
              key: redis-addr
        # ... 更多环境变量
        {{- end }}
        resources:
          {{- toYaml (get $.Values.resources $service) | nindent 10 }}
        livenessProbe:
          httpGet:
            path: {{ (get $.Values.livenessProbe $service).path }}
            port: {{ $config.port }}
            initialDelaySeconds: {{ (get $.Values.livenessProbe $service).initialDelaySeconds }}
            periodSeconds: {{ (get $.Values.livenessProbe $service).periodSeconds }}
        readinessProbe:
          httpGet:
            path: {{ (get $.Values.readinessProbe $service).path }}
            port: {{ $config.port }}
            initialDelaySeconds: {{ (get $.Values.readinessProbe $service).initialDelaySeconds }}
            periodSeconds: {{ (get $.Values.readinessProbe $service).periodSeconds }}
{{- end }}
{{- end }}
```

### 5. Service 模板 (service.yaml)

```yaml
{{- range $service, $config := .Values.services }}
{{- if $config.enabled }}
---
apiVersion: v1
kind: Service
metadata:
  name: {{ include "magic-book.serviceName" (dict "name" $service "context" $) }}
  labels:
    app: magic-book-{{ $service }}
    {{- include "magic-book.labels" $ | nindent 4 }}
spec:
  type: ClusterIP
  selector:
    app: magic-book-{{ $service }}
  ports:
  - protocol: TCP
    port: {{ $config.servicePort }}
    targetPort: {{ $config.port }}
{{- end }}
{{- end }}
```

### 6. Ingress 模板 (ingress.yaml)

```yaml
{{- if .Values.ingress.enabled }}
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ include "magic-book.fullname" . }}
  labels:
    {{- include "magic-book.labels" . | nindent 4 }}
  {{- with .Values.ingress.annotations }}
  annotations:
    {{- toYaml . | nindent 4 }}
  {{- end }}
spec:
  ingressClassName: {{ .Values.ingress.className }}
  {{- if .Values.ingress.tls }}
  tls:
    {{- range .Values.ingress.tls }}
    - hosts:
        {{- range .hosts }}
        - {{ . | quote }}
        {{- end }}
      secretName: {{ .secretName }}
    {{- end }}
  {{- end }}
  rules:
  {{- if .Values.services.api.enabled }}
  - host: {{ .Values.ingress.hosts.api | quote }}
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: {{ include "magic-book.serviceName" (dict "name" "api" "context" $) }}
            port:
              number: {{ .Values.services.api.servicePort }}
  {{- end }}
  {{- if .Values.services.h5.enabled }}
  - host: {{ .Values.ingress.hosts.h5 | quote }}
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: {{ include "magic-book.serviceName" (dict "name" "h5" "context" $) }}
            port:
              number: {{ .Values.services.h5.servicePort }}
  {{- end }}
  {{- if .Values.services.admin.enabled }}
  - host: {{ .Values.ingress.hosts.admin | quote }}
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: {{ include "magic-book.serviceName" (dict "name" "admin" "context" $) }}
            port:
              number: {{ .Values.services.admin.servicePort }}
  {{- end }}
{{- end }}
```

### 7. ConfigMap 模板 (configmap.yaml)

```yaml
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ include "magic-book.fullname" . }}
  labels:
    {{- include "magic-book.labels" . | nindent 4 }}
data:
  redis-addr: {{ .Values.configMap.redis.addr | quote }}
  redis-db: {{ .Values.configMap.redis.db | quote }}
  minio-endpoint: {{ .Values.configMap.minio.endpoint | quote }}
  minio-bucket: {{ .Values.configMap.minio.bucket | quote }}
  minio-use-ssl: {{ .Values.configMap.minio.useSSL | quote }}
```

### 8. Secret 模板 (secret.yaml)

注意：生产环境建议使用预创建的 Secret 或 `--set-file`。

```yaml
{{- if .Values.secret.create }}
---
apiVersion: v1
kind: Secret
metadata:
  name: {{ include "magic-book.fullname" . }}
  labels:
    {{- include "magic-book.labels" . | nindent 4 }}
type: Opaque
stringData:
  mysql-dsn: {{ .Values.secret.mysqlDSN | quote }}
  redis-password: {{ .Values.secret.redisPassword | quote }}
  jwt-secret: {{ .Values.secret.jwtSecret | quote }}
  minio-access-key: {{ .Values.secret.minioAccessKey | quote }}
  minio-secret-key: {{ .Values.secret.minioSecretKey | quote }}
  gemini-api-key: {{ .Values.secret.geminiApiKey | quote }}
{{- end }}
```

### 9. Migration Job 模板 (migration-job.yaml)

使用 Helm Hook 确保在主服务部署前执行：

```yaml
{{- if .Values.migration.enabled }}
---
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ include "magic-book.fullname" . }}-migrate
  labels:
    app: magic-book-migrate
    {{- include "magic-book.labels" . | nindent 4 }}
  annotations:
    "helm.sh/hook": pre-install,pre-upgrade
    "helm.sh/hook-weight": "-5"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  ttlSecondsAfterFinished: {{ .Values.migration.ttlSecondsAfterFinished }}
  backoffLimit: {{ .Values.migration.backoffLimit }}
  template:
    metadata:
      labels:
        app: magic-book-migrate
    spec:
      restartPolicy: Never
      containers:
      - name: migrate
        image: "{{ .Values.migration.image.repository }}:{{ .Values.migration.image.tag }}"
        command: ["/app/api", "--migrate"]
        env:
        - name: ENV
          value: {{ .Values.global.env | quote }}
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
        # ... 更多环境变量
{{- end }}
```

### 10. HPA 模板 (hpa.yaml)

```yaml
{{- if and .Values.hpa.enabled .Values.services.api.enabled }}
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: {{ include "magic-book.serviceName" (dict "name" "api" "context" $) }}
  labels:
    {{- include "magic-book.labels" $ | nindent 4 }}
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: {{ include "magic-book.serviceName" (dict "name" "api" "context" $) }}
  minReplicas: {{ .Values.hpa.api.minReplicas }}
  maxReplicas: {{ .Values.hpa.api.maxReplicas }}
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: {{ .Values.hpa.api.targetCPUUtilizationPercentage }}
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: {{ .Values.hpa.api.targetMemoryUtilizationPercentage }}
{{- end }}
```

## Data Models

### 环境配置文件差异

| 配置项 | values-dev.yaml | values-staging.yaml | values-prod.yaml |
|--------|----------------|---------------------|------------------|
| namespace | yuni-ai-test | yuni-ai-uat | yuni-ai-prod |
| replicas.api | 2 | 2 | 3 |
| replicas.h5 | 2 | 2 | 3 |
| replicas.admin | 1 | 1 | 2 |
| redis.addr | redis.dev-services.svc:6379 | 192.168.50.154:30379 | 生产 Redis |
| redis.db | 1 | 2 | 0 |
| minio.endpoint | minio-api.dev-services.svc:9000 | 192.168.50.154:30900 | 生产 MinIO |
| ingress.hosts.api | api.magic-book.yuni-ai.local | api.book-api.uat.inspirai.store | 生产域名 |
| ingress.hosts.h5 | magic-book.yuni-ai.local | book.uat.inspirai.store | 生产域名 |
| ingress.hosts.admin | admin.magic-book.yuni-ai.local | admin.book.uat.inspirai.store | 生产域名 |
| hpa.enabled | false | false | true |

### Secret 管理策略

1. **开发环境**：使用 `values-dev.yaml` 中的明文配置（`secret.create: true`）
2. **测试/生产环境**：
   - 方案 A：预创建 Secret，设置 `secret.create: false`
   - 方案 B：使用 `helm install -f secret-values.yaml`，secret-values.yaml 不入库
   - 方案 C：使用外部 Secret 管理工具（如 Sealed Secrets、Vault）

## Error Handling

### Helm 部署错误处理

| 错误场景 | 处理策略 |
|----------|----------|
| 镜像拉取失败 | 使用 `imagePullPolicy: IfNotPresent`，确保镜像已推送 |
| 迁移 Job 失败 | Hook 失败会阻止部署，自动回滚 |
| Secret 不存在 | 预检查，提示用户创建 Secret 或使用 `--set-file` |
| Ingress Class 不存在 | 提供 `ingress.enabled: false` 选项 |
| 资源配额不足 | 在 values 中提供合理的资源配置默认值 |

### 脚本集成错误处理

修改 `scripts/k8s-deploy.sh`：

```bash
# 替换 kustomize build 为 helm template
helm template magic-book ./helm/magic-book \
  --namespace "$namespace" \
  -f "./helm/magic-book/values-${env}.yaml" \
  --set image.api.tag="$API_TAG" \
  --set image.h5.tag="$H5_TAG" \
  --set image.admin.tag="$ADMIN_TAG" > "$tmp_all"

# 替换 kubectl apply 为 helm upgrade
helm upgrade --install magic-book ./helm/magic-book \
  --namespace "$namespace" \
  -f "./helm/magic-book/values-${env}.yaml" \
  --set image.api.tag="$API_TAG" \
  --set image.h5.tag="$H5_TAG" \
  --set image.admin.tag="$ADMIN_TAG" \
  --timeout 10m
```

## Testing Strategy

### 单元测试

1. **模板渲染测试**：使用 `helm template` 验证输出
2. **Values 验证**：使用 `helm lint` 检查语法

### 集成测试

```bash
# 1. 渲染测试
helm template test ./helm/magic-book -f helm/magic-book/values-dev.yaml

# 2. 干跑测试
helm install test ./helm/magic-book \
  -f helm/magic-book/values-dev.yaml \
  --dry-run --debug

# 3. 本地测试（使用 kind 或 minikube）
helm install test ./helm/magic-book -f helm/magic-book/values-dev.yaml

# 4. 升级测试
helm upgrade test ./helm/magic-book \
  -f helm/magic-book/values-dev.yaml \
  --set image.api.tag=v1.2.3

# 5. 回滚测试
helm rollback test 1
```

### 环境特定测试

| 环境 | 测试重点 |
|------|----------|
| dev | 功能验证，快速迭代 |
| staging | 性能测试，配置验证 |
| prod | 完整测试流程，回滚验证 |

## Design Decisions

### 1. 使用 range 循环生成多服务 Deployment

**决策**：使用单个模板配合 range 循环

**原因**：
- 减少代码重复
- 统一管理服务配置
- 易于添加新服务

**权衡**：模板复杂度略高，但通过辅助函数缓解

### 2. Secret 创建开关

**决策**：提供 `secret.create` 开关，默认 false

**原因**：
- 生产环境通常使用外部 Secret 管理
- 避免敏感信息进入 values 文件
- 灵活性高

### 3. 迁移 Job 作为 Helm Hook

**决策**：使用 `pre-install,pre-upgrade` hook

**原因**：
- 自动在主服务部署前执行
- 失败时自动阻止部署
- 支持多种删除策略

**权衡**：Hook 失败需要手动清理

### 4. 保持 Makefile 工作流

**决策**：修改 `scripts/k8s-deploy.sh` 使用 Helm

**原因**：
- 用户无需改变使用习惯
- 逐步迁移，降低风险
- 兼容现有 CI/CD

### 5. HPA 作为可选功能

**决策**：默认禁用，通过 `hpa.enabled` 启用

**原因**：
- 开发/测试环境通常不需要自动扩缩容
- 生产环境可根据需要启用
- 保持配置简洁

### 6. 使用命名前缀而非 namePrefix

**决策**：使用 Release 名称作为前缀

**原因**：
- 符合 Helm 最佳实践
- 支持多实例部署
- 避免命名冲突
