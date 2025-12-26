# Helm 发布快速参考

## 一键发布（推荐）

```bash
# 开发环境
make dev

# 测试环境
make staging

# 生产环境
make prod
```

## 单步操作

### 构建和推送
```bash
# 构建所有组件镜像
make image COMPONENTS="api h5 admin"

# 推送镜像
make push

# 或只构建特定组件
make image COMPONENTS=api
make image COMPONENTS=h5
make image COMPONENTS=admin
```

### Helm 部署
```bash
# 部署（包含镜像版本计算）
make apply ENV=dev

# 仅升级配置（不构建镜像）
make helm-upgrade-only ENV=dev

# 查看状态
make status ENV=dev

# 查看日志
make logs ENV=dev

# 回滚
make rollback ENV=dev

# 查看历史
make history ENV=dev
```

## Helm 调试命令

### 验证 Chart
```bash
# Lint 检查
make helm-lint ENV=dev

# 渲染模板（不安装）
make helm-template ENV=dev

# 查看升级差异（需要 helm diff 插件）
make helm-diff ENV=dev
```

### 管理 Release
```bash
# 查看 Helm Release 状态
make helm-status ENV=dev

# 查看 Helm Release 历史
make helm-history ENV=dev

# 查看迁移 Job 日志
make helm-migrate-logs ENV=dev

# 卸载 Release（危险！）
make helm-uninstall ENV=dev
```

## 配置文件

环境配置文件位于 `config/helm/`：

```
config/helm/
├── value.example.yaml    # 配置模板
├── values-dev.yaml       # Dev 环境（Git 忽略）
├── values-staging.yaml   # Staging 环境（Git 忽略）
└── values-prod.yaml      # Prod 环境（Git 忽略）
```

## 常见场景

### 快速更新配置（不构建镜像）
```bash
# 1. 编辑配置
vim config/helm/values-dev.yaml

# 2. 仅升级配置
make helm-upgrade-only ENV=dev
```

### 查看部署前的变更
```bash
# 安装 helm diff 插件
helm plugin install https://github.com/databus23/helm-diff

# 查看差异
make helm-diff ENV=dev
```

### 迁移失败处理
```bash
# 1. 查看迁移日志
make helm-migrate-logs ENV=dev

# 2. 修复问题后，重试部署
make apply ENV=dev

# 或手动删除失败的 Job 后重试
kubectl delete job magic-book-dev-migrate -n yuni-ai-test
make apply ENV=dev
```

### 紧急回滚
```bash
# 回滚到上一版本
make rollback ENV=dev

# 查看历史版本
make history ENV=dev

# 回滚到指定版本
helm rollback magic-book-dev 2 -n yuni-ai-test
```

## 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `ENV` | 目标环境 | `test` |
| `COMPONENTS` | 构建的组件 | `api h5 admin` |
| `API_TAG` | API 镜像标签 | 自动计算 |
| `H5_TAG` | H5 镜像标签 | 自动计算 |
| `ADMIN_TAG` | Admin 镜像标签 | 自动计算 |
| `PUSH` | 是否推送镜像 | `1` |
| `NOPUSH` | 跳过推送 | 空 |

## 示例

### 只部署 API 组件
```bash
make image COMPONENTS=api
make apply ENV=dev COMPONENTS=api
```

### 使用指定镜像标签
```bash
make apply ENV=dev API_TAG=v1.2.3 H5_TAG=v1.2.3 ADMIN_TAG=v1.2.3
```

### 跳过镜像推送（本地测试）
```bash
make dev NOPUSH=1
```
