# Magic Book - AI 绘本平台

> 为 Claude 等 AI 助手准备的项目指南

## 项目简介

Magic Book 是一个 **AI 驱动的儿童绘本生成与管理平台**，采用前后端分离的 Monorepo 架构。管理员通过后台创建绘本（支持 GenAI 生成），普通用户通过前端浏览和收藏。

### 核心特性

- 🎨 **AI 绘本生成**：集成 GenAI（如 Gemini）自动生成故事和插图
- 📖 **双端分离**：用户端只读浏览，管理端创建发布
- 💝 **本地优先收藏**：IndexedDB 本地存储，登录后自动同步
- 🔐 **Mock 用户系统**：预留微信/抖音小程序对接接口

## 技术栈

| 层级 | 技术 |
|------|------|
| 用户前端 (`h5/`) | Vite + React 19 + TypeScript |
| 管理后台 (`admin/`) | Vite + React 19 + TypeScript |
| 共享库 (`core/`) | TypeScript（API client、types、services） |
| 后端 (`go/`) | Go 1.23 + Gin + GORM + JWT |
| 数据库 | MySQL 8.0（元数据）+ Redis 7（缓存） |
| 对象存储 | MinIO / S3（图片、音频） |

## 目录结构

```
magic-book/
├── services/
│   ├── h5/                 # 用户前端（端口 3000）
│   │   ├── src/App.tsx     # 主应用
│   │   ├── src/pages/      # 页面（GalleryPage, ReaderPage, FavoritesPage）
│   │   └── vite.config.ts
│   ├── admin/              # 管理后台（端口 3001）
│   │   ├── App.tsx
│   │   └── pages/          # 页面（LoginPage, BooksPage, CreateBookPage）
│   └── api/                # Go 后端（端口 8080）
│       ├── cmd/api/main.go # 入口
│       └── internal/
├── core/                   # 前端共享库
│   └── src/
│       ├── api/            # API 客户端
│       ├── services/
│       └── types.ts        # 共享类型定义
```
│       ├── config/         # 配置（环境变量）
│       ├── db/             # 数据模型（User, CUser, Book, Favorite）
│       ├── handlers/       # HTTP 处理器
│       ├── middleware/     # 中间件（Auth, CAuth, CORS）
│       ├── routes/         # 路由定义
│       └── storage/        # 对象存储（MinIO）
├── deployments/
│   ├── local/              # docker-compose.yml
│   └── k8s/                # Kustomize（base + overlays）
├── docs/                   # 文档（architecture, development, deployment）
├── debug/                  # 本地调试产物（bin/, log/, volumes/）
├── scripts/                # Shell 脚本
├── Makefile                # 统一命令入口
└── package.json            # Yarn Workspaces
```

## 常用命令

> **推荐使用 `just` 命令**（justfile 管理），`make` 命令仍可用但不再维护

```bash
# ==================== just 命令（推荐） ====================

# 开发服务器
just dev-api            # 启动 Go API 服务器（http://localhost:8080）
just dev-h5             # 启动 H5 前端（http://localhost:5173）
just dev-admin          # 启动 Admin 后台（http://localhost:5174）
just dev-start          # 后台启动所有开发服务
just dev-stop           # 停止所有开发服务
just dev-status         # 查看开发服务状态
just dev-logs api       # 查看 API 日志

# 本地构建
just build-api-local    # 本地构建 Go API
just build-h5-local     # 本地构建 H5 前端
just build-admin-local  # 本地构建 Admin 后台
just build-all-local    # 本地构建所有服务

# 部署（需要配置 K8s context）
just deploy test        # 部署到测试环境
just deploy uat         # 部署到 UAT 环境
just deploy prod        # 部署到生产环境
just release prod       # 一键发布（构建+推送+部署）

# 帮助
just help               # 显示详细帮助信息
just --list             # 列出所有可用命令

# ==================== make 命令（旧） ====================

# 前端开发
make front-dev          # 启动 H5 用户前端（http://localhost:3000）
make admin-dev          # 启动 admin 管理后台（http://localhost:3001）

# 后端开发
make go                 # 编译 Go 后端
make go-dev             # 运行 Go 后端（http://localhost:8080）

# 构建
make front              # 构建 H5 前端
make admin              # 构建 admin 前端

# 部署
make up-local           # 启动本地 Docker Compose
make down-local         # 停止本地 Docker Compose
make k8s-dev            # 部署到 dev K8s 环境
```

## 本地中间件配置

> ⚠️ 使用本地已有的中间件，不需要 docker-compose 启动

| 中间件 | 连接信息 |
|--------|----------|
| MySQL | `root:root123@localhost:3306` |
| Redis | `localhost:6379`（无密码） |
| MinIO | `localhost:9000`（minioadmin/minioadmin123） |

### Go 后端环境变量

```bash
MYSQL_DSN="root:root123@tcp(127.0.0.1:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local"
REDIS_ADDR="localhost:6379"
REDIS_PASSWORD=""
MINIO_ENDPOINT="localhost:9000"
MINIO_ACCESS_KEY="minioadmin"
MINIO_SECRET_KEY="minioadmin123"
MINIO_BUCKET="magicbook"
```

## 数据模型

### 用户体系（双表模型）

| 表名 | 用途 | 认证方式 |
|------|------|----------|
| `users` | 管理员 | 用户名/密码 + JWT（24h） |
| `c_users` | C 端用户 | Mock 微信 / 真实微信小程序 + JWT（7d） |

### 核心表

```sql
-- 管理员
CREATE TABLE users (id, username, password, role, created_at, updated_at);

-- C 端用户
CREATE TABLE c_users (id, open_id, union_id, platform, nickname, avatar_url, phone, ...);

-- 绘本
CREATE TABLE books (id, user_id, title, cover_url, status, published_at, ...);
-- status: draft → reviewing → published → archived

-- 收藏
CREATE TABLE favorites (id, user_id, book_id, created_at);
```

## API 路由

### 管理端（需要管理员 JWT）

| 路由 | 方法 | 说明 |
|------|------|------|
| `/api/auth/login` | POST | 管理员登录 |
| `/api/admin/books` | GET/POST | 绘本列表/创建 |
| `/api/admin/books/:id` | GET/PUT/DELETE | 绘本 CRUD |
| `/api/admin/books/:id/publish` | POST | 发布绘本 |
| `/api/genai/generate` | POST | GenAI 代理 |

### C 端（部分需要 C 端 JWT）

| 路由 | 方法 | 权限 | 说明 |
|------|------|------|------|
| `/api/c/auth/mock-wechat` | POST | 无 | Mock 微信登录 |
| `/api/c/books` | GET | 无 | 已发布绘本列表 |
| `/api/c/books/:id` | GET | 无 | 绘本详情 |
| `/api/c/user/profile` | GET/PUT | JWT | 用户信息 |
| `/api/c/favorites` | GET/POST | JWT | 收藏列表/添加 |
| `/api/c/favorites/:book_id` | DELETE | JWT | 取消收藏 |
| `/api/c/favorites/sync` | POST | JWT | 同步本地收藏 |

## 开发注意事项

### 代码风格

1. **使用中文注释**：所有代码注释使用中文
2. **Makefile 管理**：所有命令通过 Makefile 统一入口
3. **无状态设计**：服务无 session，依赖 JWT + Redis 缓存
4. **本地优先**：收藏等功能先存 IndexedDB，登录后同步

### 前端开发

- 使用 Yarn Workspaces（不是 pnpm）
- `core/` 是共享库，被 `h5/` 和 `admin/` 引用
- 前端类型定义在 `core/src/types.ts`
- API 客户端在 `core/src/api/`
- **禁止使用 `alert()` 弹窗**：使用自定义 Toast 或对话框组件替代浏览器原生 alert
- **禁止使用 Emoji**：图标使用 SVG 或 Unicode 符号（如 `↻`、`✓`、`✕`），不要使用 emoji 表情符号

### 后端开发

- 入口在 `services/api/cmd/api/main.go`
- 配置通过环境变量注入（`internal/config/config.go`）
- 数据模型在 `internal/db/models.go`
- 路由注册在 `internal/routes/routes.go`

### 不要做的事情

- ❌ 不要用 docker-compose 启动中间件（使用本地已有的）
- ❌ 不要在前端暴露 GenAI API Key（通过后端代理）
- ❌ 不要创建新的 README 文件（除非明确要求）
- ❌ 不要过度工程化（保持简单）
- ❌ 不要使用 `alert()`、`confirm()`、`prompt()` 等浏览器原生弹窗（使用自定义组件）

## 后续规划

### Phase 1：Mock 用户（当前）✅

- [x] Mock 微信授权接口
- [x] C 端用户数据模型
- [x] 本地收藏 + 登录同步
- [x] h5 前端只读改造

### Phase 2：真实微信小程序

- [ ] 后端对接微信 `code2Session`
- [ ] 配置 `WECHAT_APP_ID` / `WECHAT_APP_SECRET`
- [ ] 前端适配 H5 WebView 或 Taro 重构

### Phase 3：抖音小程序 + 多平台

- [ ] 后端对接抖音开放平台
- [ ] 统一多平台用户（通过 `union_id` 或手机号）

## 快速启动

```bash
# 1. 安装依赖
yarn install

# 2. 创建数据库
mysql -h127.0.0.1 -uroot -proot123 -e "CREATE DATABASE IF NOT EXISTS magicbook"

# 3. 启动后端（新终端）
cd services/api && MYSQL_DSN="root:root123@tcp(127.0.0.1:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local" \
REDIS_ADDR="localhost:6379" go run cmd/api/main.go

# 4. 启动前端（新终端）
make front-dev    # 用户端 http://localhost:3000
make admin-dev    # 管理端 http://localhost:3001

# 5. 访问
# 用户端：http://localhost:3000
# 管理端：http://localhost:3001（账号 admin/admin）
```

## 多环境部署配置

项目采用 Helm + Kubernetes 部署，支持 Test / UAT / Prod 三个环境。

### 环境配置总表

| 配置项 | Test | UAT | Prod |
|--------|------|-----|------|
| **K8s 集群** | inner | aliyun | aliyun |
| **命名空间** | `yuni-ai-test` | `yuni-magic-uat` | `yuni-magic-prd` |
| **Ingress Class** | `traefik` | `alb` | `alb` |
| **TLS Secret** | `magic-book-test-tls` | `yunizeni-uat-tls` | `yunizeni-prd-tls` |
| **HPA 自动扩缩** | 禁用 | 禁用 | 启用（3-10 副本） |

### 镜像仓库配置

| 访问场景 | 镜像仓库地址 |
|----------|-------------|
| **外部推送（CI/CD）** | `yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/` |
| **集群内拉取（UAT/Prod）** | `yunizeni-registry-vpc.cn-shenzhen.cr.aliyuncs.com/yunizeni/` |
| **集群内拉取（Test）** | `yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/` |

> ⚠️ **重要**：UAT 和 Prod 环境部署在阿里云 K8s 集群，需使用 VPC 内网地址拉取镜像以节省流量和提高速度。

服务镜像命名：
- API: `yuni-magicbook-api`
- H5: `yuni-magicbook-h5`
- Admin: `yuni-magicbook-admin`

### 域名配置

| 服务 | Test | UAT | Prod |
|------|------|-----|------|
| **API** | `book-api.inner.inspirai.store` | `book-api.uat.yunizeni.com` | `book-api.yunizeni.com` |
| **H5** | `book.inner.inspirai.store` | `book.uat.yunizeni.com` | `book.yunizeni.com` |
| **Admin** | `book-admin.inner.inspirai.store` | `book-admin.uat.yunizeni.com` | `book-admin.yunizeni.com` |

### 中间件配置

#### MySQL（UAT/Prod 使用集群内 Service）

| 环境 | 主机 | 数据库名 | 用户 |
|------|------|----------|------|
| Test | 本地 MySQL | `magicbook` | `root` |
| UAT | `mysql.yunizeni:3306` | `yuni-magic-book-uat` | `yuni` |
| Prod | `mysql.yunizeni:3306` | `yuni-magic-book-prd` | `yuni` |

#### Redis（UAT/Prod 使用集群内 Service）

| 环境 | 地址 | DB |
|------|------|-----|
| Test | `redis.dev-services.svc.cluster.local:6379` | 1 |
| UAT | `redis.yunizeni:6379` | 1 |
| Prod | `redis.yunizeni:6379` | 0 |

#### OSS / 对象存储

| 环境 | 类型 | Endpoint | Bucket |
|------|------|----------|--------|
| Test | MinIO | `minio-api.dev-services.svc.cluster.local:9000` | `magicbook` |
| UAT | 阿里云 OSS | `s3.oss-cn-shenzhen-internal.aliyuncs.com` | `yunizeni-uat` |
| Prod | 阿里云 OSS | `s3.oss-cn-shenzhen-internal.aliyuncs.com` | `yunizeni-prd` |

### 副本数与资源配额

| 服务 | Test/UAT 副本 | Prod 副本 | Prod 内存上限 |
|------|--------------|----------|--------------|
| API | 2 | 3 | 1Gi |
| H5 | 2 | 3 | 512Mi |
| Admin | 1 | 2 | 512Mi |

### Secret 配置

UAT/Prod 环境需预创建 `magic-book`，包含以下 Key：

| Key | 说明 |
|-----|------|
| `mysql-dsn` | MySQL 连接字符串 |
| `redis-password` | Redis 密码 |
| `jwt-secret` | JWT 签名密钥 |
| `minio-access-key` | OSS/S3 Access Key ID |
| `minio-secret-key` | OSS/S3 Access Key Secret |
| `gemini-api-key` | Gemini API 密钥 |

> 注：虽然使用阿里云 OSS，但环境变量和 Secret key 保持 `minio-*` 命名以兼容现有代码。

### 部署命令

```bash
# 部署到各环境
just deploy test
just deploy uat
just deploy prod

# 强制部署（跳过检查）
just deploy-force prod

# 一键发布（构建 + 推送 + 部署）
just release prod
```

### Helm 配置文件位置

```
helm/magic-book/
├── Chart.yaml
├── values.yaml           # 默认配置
├── values-test.yaml      # Test 环境覆盖
├── values-uat.yaml       # UAT 环境覆盖
├── values-prd.yaml       # Prod 环境覆盖
└── templates/            # K8s 资源模板
```

