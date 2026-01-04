# 部署文档

## 部署架构

本项目支持三种部署方式：
1. **本地开发**: Docker Compose（MySQL + Redis + MinIO + Go API）
2. **K8s dev**: 开发环境
3. **K8s staging/prod**: 预发布/生产环境（兼容旧的 test/uat 命令）

## 本地部署（Docker Compose）

### 启动
\`\`\`bash
make up-local
\`\`\`

### 停止
\`\`\`bash
make down-local
\`\`\`

### 清理数据卷
\`\`\`bash
rm -rf debug/volumes/*
make up-local  # 重新启动
\`\`\`

### 服务端口
- MySQL: \`localhost:3306\`
- Redis: \`localhost:6379\`
- MinIO: \`localhost:9000\` (API), \`localhost:9001\` (Web Console)
- Go API: \`localhost:8080\`

## K8s 部署（Kustomize）

### 前置条件
1. K8s 集群（1.20+）
2. 已安装 \`kubectl\` 和 \`kustomize\`
3. 已配置好 MySQL/Redis 外部中间件（或集群内部署）

### 构建镜像

#### Go 后端镜像
\`\`\`bash
# 在 services/api/ 目录创建 Dockerfile
docker build -t magic-book-api:dev-latest -f services/api/Dockerfile .
docker push <your-registry>/magic-book-api:dev-latest
\`\`\`

#### 前端镜像（可选，静态文件可直接走 CDN/对象存储）
\`\`\`bash
# H5 前端
cd services/h5 && yarn build
# 将 dist/ 上传到 CDN 或打包成 nginx 镜像
\`\`\`

### 部署到 dev 环境
\`\`\`bash
make k8s-dev
# 或手动
kubectl apply -k k8s/overlays/dev
\`\`\`

### 部署到 staging 环境
\`\`\`bash
make uat
\`\`\`

### 部署到 test 环境

#### 1. 创建 Secret

测试环境使用 `dev-services` 命名空间中的共享中间件服务。首先创建 Secret：

\`\`\`bash
# 使用脚本创建
./scripts/create-test-secret.sh yuni-ai-test

# 或手动创建
kubectl create secret generic magic-book \
  --from-literal=mysql-dsn='devuser:kyeO0JYhhO3R4XLeQg6APRgXTi/XAimp@tcp(mysql.dev-services.svc.cluster.local:3306)/devdb?charset=utf8mb4&parseTime=True&loc=Local' \
  --from-literal=redis-password='HL+4E5JXv2zGQ1TivobhKcNvXtdSB189' \
  --from-literal=jwt-secret='test-jwt-secret-change-me' \
  --from-literal=minio-access-key='minioadmin' \
  --from-literal=minio-secret-key='c4vap2id5+D3iacpxXa5/2nBDK9rmVC6' \
  --from-literal=gemini-api-key='' \
  --namespace=yuni-ai-test
\`\`\`

#### 2. 构建检查服务镜像

\`\`\`bash
cd services/check
docker build -t yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-check:latest .
docker push yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-check:latest
\`\`\`

#### 3. 部署 Helm Chart

\`\`\`bash
helm upgrade --install magic-book ./helm/magic-book \
  --namespace yuni-ai-test \
  --create-namespace \
  --values config/helm/values-test.yaml \
  --wait \
  --timeout 10m
\`\`\`

#### 4. 验证部署

\`\`\`bash
# 检查 Check Job 状态
kubectl get jobs -n yuni-ai-test

# 查看 Check Job 日志
kubectl logs -n yuni-ai-test job/magic-book-check -n yuni-ai-test

# 检查 Pod 状态
kubectl get pods -n yuni-ai-test

# 检查 Ingress
kubectl get ingress -n yuni-ai-test

# 测试服务访问
curl https://book-api.inner.inspirai.store/health
curl https://book.inner.inspirai.store/health
curl https://book-admin.inner.inspirai.store/health
\`\`\`

### 部署到 prod 环境
\`\`\`bash
make apply ENV=prod
\`\`\`

### 查看部署状态
\`\`\`bash
# dev 环境
kubectl get pods -n yuni-ai-dev

# test 环境
kubectl get pods -n yuni-ai-test

# uat 环境
kubectl get pods -n yuni-ai-uat
\`\`\`

### 查看日志
\`\`\`bash
kubectl logs -n yuni-ai-dev -l app=magic-book-api -f
\`\`\`

## 配置管理

### ConfigMap（非敏感配置）
在 \`k8s/base/configmap.yaml\` 修改：
\`\`\`yaml
data:
  redis-addr: "redis-service:6379"
\`\`\`

### Secret（敏感信息）
**开发环境**：复制 \`k8s/secrets/secrets.example.yaml\` 到 \`k8s/overlays/dev/secrets.yaml\` 并修改（\`secrets.yaml\` 不提交）。

**生产环境**：建议使用 External Secrets Operator 或 Vault：
\`\`\`bash
# 示例：从 K8s Secret 注入
kubectl create secret generic magic-book-secret -n yuni-ai-uat \\
  --from-literal=mysql-dsn='root:xxx@tcp(mysql:3306)/magicbook' \\
  --from-literal=redis-password='xxx' \\
  --from-literal=jwt-secret='xxx'
\`\`\`

## 域名与 Ingress

### 本地测试
编辑 \`/etc/hosts\`：
\`\`\`
127.0.0.1 api-dev.magic-book.yuni-ai.local
127.0.0.1 api-test.magic-book.yuni-ai.local
127.0.0.1 api-uat.magic-book.yuni-ai.local
\`\`\`

通过 \`kubectl port-forward\` 转发：
\`\`\`bash
kubectl port-forward -n yuni-ai-dev svc/dev-magic-book-api 8080:80
# 访问 http://api-dev.magic-book.yuni-ai.local:8080/health
\`\`\`

### 生产环境
在 \`k8s/overlays/staging/ingress-patch.yaml\` 修改为真实域名：
\`\`\`yaml
spec:
  rules:
  - host: api.magic-book.com
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: magic-book-api
            port:
              number: 80
\`\`\`

并配置 TLS：
\`\`\`yaml
spec:
  tls:
  - hosts:
    - api.magic-book.com
    secretName: magic-book-tls
\`\`\`

## 资源配额

### 默认配置（base）
- **Requests**: 100m CPU, 128Mi Memory
- **Limits**: 500m CPU, 512Mi Memory

### 调整（在 overlay 中）
创建 \`k8s/overlays/staging/resources-patch.yaml\`：
\`\`\`yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: magic-book-api
spec:
  template:
    spec:
      containers:
      - name: api
        resources:
          requests:
            cpu: "500m"
            memory: "512Mi"
          limits:
            cpu: "2000m"
            memory: "2Gi"
\`\`\`

在 \`kustomization.yaml\` 引入：
\`\`\`yaml
patchesStrategicMerge:
  - resources-patch.yaml
\`\`\`

## 回滚

### K8s Deployment
\`\`\`bash
# 查看历史
kubectl rollout history deployment/dev-magic-book-api -n yuni-ai-dev

# 回滚到上一版本
kubectl rollout undo deployment/dev-magic-book-api -n yuni-ai-dev

# 回滚到指定版本
kubectl rollout undo deployment/dev-magic-book-api -n yuni-ai-dev --to-revision=3
\`\`\`

## 监控与告警（建议）

- **Prometheus**: 采集 metrics（可在 Go 中集成 \`prometheus/client_golang\`）
- **Grafana**: 可视化
- **Loki**: 日志聚合
- **Alertmanager**: 告警通知

## CI/CD（建议）

### GitHub Actions 示例
\`\`\`yaml
name: Deploy to Dev
on:
  push:
    branches: [develop]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v3
    - name: Build Go Image
      run: |
        docker build -t <registry>/magic-book-api:${{ github.sha }} .
        docker push <registry>/magic-book-api:${{ github.sha }}
    - name: Deploy to K8s
      run: |
        kubectl apply -k k8s/overlays/dev
        kubectl set image deployment/dev-magic-book-api api=<registry>/magic-book-api:${{ github.sha }} -n yuni-ai-dev
\`\`\`

