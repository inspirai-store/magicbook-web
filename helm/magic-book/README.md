# Magic Book Helm Chart

AI 绘本平台 - Magic Book 的 Kubernetes Helm Chart。

## 安装

### 前置要求

- Kubernetes 1.19+
- Helm 3.0+
- 已配置的 kubectl context

### 快速安装

```bash
# 添加 Helm 仓库（如果使用仓库）
helm repo add magic-book https://charts.example.com
helm repo update

# 安装到指定环境
helm install magic-book-dev ./helm/magic-book \
  -n yuni-ai-test \
  -f ./helm/magic-book/values-dev.yaml \
  --create-namespace
```

### 使用 Makefile（推荐）

```bash
# 一键发布到 dev 环境
make dev

# 发布到 staging 环境
make staging

# 发布到 prod 环境
make prod
```

## 配置

### Values 结构

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| `global.env` | 运行环境 | `production` |
| `image.*.repository` | 镜像仓库 | - |
| `image.*.tag` | 镜像标签 | `latest` |
| `replicas.*` | 副本数 | `api:2, h5:2, admin:1` |
| `ingress.enabled` | 启用 Ingress | `true` |
| `ingress.hosts.*` | 服务域名 | - |
| `configMap.redis.*` | Redis 配置 | - |
| `configMap.minio.*` | MinIO 配置 | - |
| `secret.create` | 创建 Secret | `false` |
| `migration.enabled` | 启用迁移 Job | `true` |
| `init.enabled` | 启用初始化 Job | `false` |
| `hpa.enabled` | 启用 HPA | `false` |

### 多环境配置

环境特定的 values 文件存放在 `config/helm/` 目录：

- `config/helm/values-dev.yaml` - 开发环境（yuni-ai-test）
- `config/helm/values-staging.yaml` - 测试环境（yuni-ai-uat）
- `config/helm/values-prod.yaml` - 生产环境（yuni-ai-prod）

创建新的环境配置：

```bash
# 复制示例文件
cp config/helm/value.example.yaml config/helm/values-your-env.yaml

# 编辑配置
vim config/helm/values-your-env.yaml

# 使用新配置部署
helm install magic-book-your-env ./helm/magic-book \
  -f config/helm/values-your-env.yaml
```

### Secret 配置

**推荐方式**：使用 Makefile 从 `.env` 文件创建 Secret

```bash
# Dev 环境（从 config/env/.env.test 创建）
make secret-dev

# Staging 环境（从 config/env/.env.staging 创建）
make secret-staging

# Prod 环境（从 config/env/.env.prod 创建）
make secret-prod
```

脚本会自动：
- 从 `.env` 文件读取环境变量
- 构建 `mysql-dsn`（从 MYSQL_HOST/PORT/USER/PASSWORD/DATABASE）
- 创建 Kubernetes Secret 并推送到对应环境

创建后，在 values 文件中设置 `secret.create: false`。

**手动创建**（不推荐）：

```bash
kubectl create secret generic magic-book-prod-secret \
  -n yuni-ai-prod \
  --from-literal=mysql-dsn='...' \
  --from-literal=jwt-secret='...' \
  --from-literal=gemini-api-key='...'
```

## 数据库迁移

### Migration Job

- 作为 Helm Hook 在 `pre-install` 和 `pre-upgrade` 时自动执行
- 失败时会阻止部署，需要人工处理
- 成功后自动清理（TTL 5 分钟）

### 查看迁移日志

```bash
# 使用 Makefile
make helm-migrate-logs ENV=dev

# 使用 kubectl
kubectl logs -n yuni-ai-test job/magic-book-dev-migrate
```

### 迁移失败处理

1. 查看失败日志
2. 修复问题（数据库连接、权限等）
3. 删除失败的 Job：`kubectl delete job magic-book-dev-migrate -n yuni-ai-test`
4. 重新部署：`helm upgrade magic-book-dev ./helm/magic-book -n yuni-ai-test -f values-dev.yaml`

## 初始化 Job

Init Job 用于首次部署时创建中间件资源（MinIO bucket 等）。

**注意**：首次部署后请将 `init.enabled` 设置为 `false`。

```bash
# 首次部署时启用
helm install magic-book-dev ./helm/magic-book \
  -f values-dev.yaml \
  --set init.enabled=true

# 后续部署禁用
helm upgrade magic-book-dev ./helm/magic-book \
  -f values-dev.yaml  # init.enabled=false
```

## 升级和回滚

### 升级

```bash
# 使用 Makefile
make dev

# 使用 Helm
helm upgrade magic-book-dev ./helm/magic-book \
  -n yuni-ai-test \
  -f values-dev.yaml \
  --set image.api.tag=v1.2.3
```

### 查看历史

```bash
make history ENV=dev
# 或
helm history magic-book-dev -n yuni-ai-test
```

### 回滚

```bash
# 回滚到上一版本
make rollback ENV=dev

# 回滚到指定版本
helm rollback magic-book-dev 2 -n yuni-ai-test
```

## 故障排查

### Pod 无法启动

```bash
# 查看 Pod 状态
kubectl get pods -n yuni-ai-test -l app.kubernetes.io/instance=magic-book-dev

# 查看 Pod 日志
kubectl logs -n yuni-ai-test deployment/magic-book-dev-api

# 查看 Pod 事件
kubectl describe pod -n yuni-ai-test <pod-name>
```

### 服务无法访问

1. 检查 Ingress 配置：`kubectl get ingress -n yuni-ai-test`
2. 检查 Service：`kubectl get svc -n yuni-ai-test`
3. 检查 DNS 解析
4. 检查 Ingress Controller 日志

### 迁移失败

1. 查看迁移日志：`make helm-migrate-logs ENV=dev`
2. 检查数据库连接和权限
3. 删除失败的 Job 后重试

## 调试命令

```bash
# Lint 检查
make helm-lint ENV=dev

# 渲染模板（不安装）
make helm-template ENV=dev

# Dry-run 模式
helm upgrade --install magic-book-dev ./helm/magic-book \
  -n yuni-ai-test \
  -f values-dev.yaml \
  --dry-run --debug
```

## 兼容性

### 从 Kustomize 迁移

旧的 Kustomize 配置已备份到：
- `k8s/` (保留但标记为 deprecated)
- `scripts/k8s-deploy.sh.kustomize.bak`

迁移步骤：

1. 创建 Secret（如果尚未创建）
2. 使用 Helm 部署：`make dev`
3. 验证部署：`make status ENV=dev`
4. 如有问题，回滚：`make rollback ENV=dev`

### 环境名映射

| 旧名称 | 新名称 | 说明 |
|--------|--------|------|
| test | dev | 开发环境 |
| uat | staging | 测试环境 |
| prod | prod | 生产环境 |

旧命令仍然兼容（`make test` → `make dev`）。
