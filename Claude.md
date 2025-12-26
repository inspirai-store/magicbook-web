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
| 用户前端 (`book/`) | Vite + React 19 + TypeScript |
| 管理后台 (`admin/`) | Vite + React 19 + TypeScript |
| 共享库 (`core/`) | TypeScript（API client、types、services） |
| 后端 (`go/`) | Go 1.23 + Gin + GORM + JWT |
| 数据库 | MySQL 8.0（元数据）+ Redis 7（缓存） |
| 对象存储 | MinIO / S3（图片、音频） |

## 目录结构

```
magic-book/
├── book/                   # 用户前端（端口 3000）
│   ├── App.tsx             # 主应用
│   ├── components/         # 组件（BookViewer, Library, Layout）
│   ├── services/           # 服务（geminiService, storageService）
│   └── vite.config.ts
├── admin/                  # 管理后台（端口 3001）
│   ├── App.tsx
│   └── pages/              # 页面（LoginPage, BooksPage, CreateBookPage）
├── core/                   # 前端共享库
│   └── src/
│       ├── api/            # API 客户端
│       │   ├── client.ts       # 通用 HTTP 客户端
│       │   ├── cAuthApi.ts     # C 端认证 API
│       │   ├── cBooksApi.ts    # C 端书籍 API
│       │   └── favoritesApi.ts # 收藏 API
│       ├── services/
│       │   └── favoriteService.ts  # IndexedDB 收藏服务
│       └── types.ts        # 共享类型定义
├── go/                     # Go 后端（端口 8080）
│   ├── cmd/api/main.go     # 入口
│   └── internal/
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

```bash
# 前端开发
make front-dev          # 启动 book 用户前端（http://localhost:3000）
make admin-dev          # 启动 admin 管理后台（http://localhost:3001）

# 后端开发
make go                 # 编译 Go 后端到 debug/bin/api
make go-dev             # 运行 Go 后端（http://localhost:8080）

# 构建
make front              # 构建 book 前端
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
- `core/` 是共享库，被 `book/` 和 `admin/` 引用
- 前端类型定义在 `core/src/types.ts`
- API 客户端在 `core/src/api/`

### 后端开发

- 入口在 `go/cmd/api/main.go`
- 配置通过环境变量注入（`internal/config/config.go`）
- 数据模型在 `internal/db/models.go`
- 路由注册在 `internal/routes/routes.go`

### 不要做的事情

- ❌ 不要用 docker-compose 启动中间件（使用本地已有的）
- ❌ 不要在前端暴露 GenAI API Key（通过后端代理）
- ❌ 不要创建新的 README 文件（除非明确要求）
- ❌ 不要过度工程化（保持简单）

## 后续规划

### Phase 1：Mock 用户（当前）✅

- [x] Mock 微信授权接口
- [x] C 端用户数据模型
- [x] 本地收藏 + 登录同步
- [x] book 前端只读改造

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

