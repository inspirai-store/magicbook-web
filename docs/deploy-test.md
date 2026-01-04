# Test 环境部署指南

本文档说明如何确保 `make test` 能够正确发布到 test 环境（inner 集群的 yuni-ai-test namespace）。

## 环境信息

| 项目 | 值 |
|------|-----|
| **环境名称** | test |
| **集群** | inner |
| **Namespace** | yuni-ai-test |
| **Release 名称** | magic-book-test |
| **镜像仓库** | yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni |

## 部署前提条件

### 1. kubectl 配置
确保 kubectl context `inner` 已配置：
```bash
kubectl config get-contexts inner
```

### 2. Namespace 存在
```bash
kubectl --context inner get namespace yuni-ai-test
```

### 3. 镜像仓库凭证
镜像拉取 secret 必须存在：
```bash
kubectl --context inner -n yuni-ai-test get secret docker-registry-secret
```

如果不存在，请联系集群管理员创建。

### 4. 应用 Secret
应用配置 secret 必须存在：
```bash
kubectl --context inner -n yuni-ai-test get secret magic-book-test
```

如果不存在，运行：
```bash
make secret-test
```

该命令会从 `config/env/.env.test` 读取环境变量并创建 K8s secret。

### 5. 镜像已构建并推送
部署前确保镜像已推送到远端仓库。可通过以下命令检查：
```bash
make print-vars ENV=test
```

查看输出的镜像 tag，然后验证远端镜像是否存在：
```bash
docker manifest inspect <IMAGE_NAME>:<TAG>
```

## 一键检查

运行以下命令检查所有前提条件：
```bash
make check-test
```

该命令会自动检查：
- ✓ kubectl context 是否可用
- ✓ namespace 是否存在
- ✓ docker-registry-secret 是否存在
- ✓ magic-book-test secret 是否存在
- ✓ Helm Chart 配置是否有效
- ✓ 镜像是否存在于远端仓库
- ✓ 是否有旧的 dev release（需要清理）

## 部署流程

### 方式 1: 一键部署（推荐）

```bash
make test
```

该命令会自动执行：
1. 构建镜像（临时 tag）
2. 计算版本号（基于文件 hash）
3. Retag 镜像为正式版本号
4. 推送镜像到远端仓库（如果不存在）
5. Helm 部署到 K8s

### 方式 2: 分步部署

```bash
# 1. 检查前提条件
make check-test

# 2. 构建镜像（可选，如果镜像已存在）
make image ENV=test

# 3. 推送镜像（可选）
make push ENV=test

# 4. 部署到 K8s
make apply ENV=test
```

### 方式 3: 仅更新配置（不构建镜像）

如果只需要更新 K8s 配置而不构建新镜像：
```bash
make helm-upgrade-only ENV=test
```

## 部署后验证

### 1. 查看 Helm Release 状态
```bash
make status ENV=test
```

### 2. 查看 Pod 状态
```bash
kubectl --context inner -n yuni-ai-test get pods -l app.kubernetes.io/instance=magic-book-test
```

### 3. 查看日志
```bash
make logs ENV=test
```

### 4. 查看部署历史
```bash
make history ENV=test
```

## 访问地址

部署成功后，可通过以下地址访问：

| 服务 | 地址 |
|------|------|
| **H5 用户前端** | https://book.inner.inspirai.store |
| **Admin 管理后台** | https://book-admin.inner.inspirai.store |
| **API 后端** | https://book-api.inner.inspirai.store |

默认管理员账户：
- 用户名: `admin`
- 密码: `admin`

## 常见问题

### Q1: 镜像构建失败
**原因**: Docker 未运行或构建过程出错

**解决**:
```bash
# 启动 Docker Desktop
open -a Docker

# 等待 Docker 启动后重试
make test
```

### Q2: Secret 不存在
**原因**: 未创建应用 secret

**解决**:
```bash
make secret-test
```

### Q3: 旧的 dev release 冲突
**原因**: namespace 中存在旧的 `magic-book-dev` release

**解决**:
```bash
helm --kube-context inner -n yuni-ai-test uninstall magic-book-dev
```

### Q4: Helm 部署超时
**原因**: Pod 启动失败或镜像拉取超时

**解决**:
```bash
# 查看 Pod 状态
kubectl --context inner -n yuni-ai-test get pods -l app.kubernetes.io/instance=magic-book-test

# 查看 Pod 详情
kubectl --context inner -n yuni-ai-test describe pod <POD_NAME>

# 查看日志
kubectl --context inner -n yuni-ai-test logs <POD_NAME>
```

### Q5: 版本号未更新
**原因**: 代码未修改，版本号基于文件 hash 计算

**说明**: 这是正常的。如果代码未修改，会复用已有版本的镜像。

## 回滚

如果部署出现问题，可以回滚到上一版本：
```bash
# 回滚到上一版本
make rollback ENV=test

# 或回滚到指定版本
./scripts/k8s-deploy.sh test rollback <REVISION>
```

## 完全卸载

⚠️ **危险操作**：这会删除所有部署的资源

```bash
make helm-uninstall ENV=test
```

## 相关命令汇总

```bash
# 部署相关
make test                 # 一键部署
make check-test           # 检查前提条件
make apply ENV=test       # 仅部署（不构建）
make status ENV=test      # 查看状态
make logs ENV=test        # 查看日志
make rollback ENV=test    # 回滚

# Secret 管理
make secret-test          # 创建 secret

# 镜像相关
make image ENV=test       # 构建镜像
make push ENV=test        # 推送镜像
make print-vars ENV=test  # 查看镜像信息

# Helm 调试
make helm-lint ENV=test      # Lint 检查
make helm-template ENV=test  # 渲染模板
make helm-diff ENV=test      # 查看差异（需要 helm diff 插件）
make validate ENV=test       # 验证配置

# 版本管理
make version-test         # 查看版本信息
```

## 持续集成建议

在 CI/CD 流程中，建议的步骤：

```bash
# 1. 检查前提条件
make check-test || exit 1

# 2. 构建并部署
make test

# 3. 验证部署
make status ENV=test

# 4. 运行健康检查（可选）
curl -f https://book-api.inner.inspirai.store/health || exit 1
```

## 注意事项

1. **版本号管理**: 版本号基于文件 hash 自动计算，确保镜像与代码一致
2. **Secret 安全**: `.env.test` 文件包含敏感信息，不应提交到 Git
3. **镜像推送**: 确保已登录镜像仓库 (`docker login`)
4. **资源限制**: 检查 namespace 的资源配额，避免部署失败
5. **兼容性**: `make dev` 命令已重定向到 `make test`，保持向后兼容
