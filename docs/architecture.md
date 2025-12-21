# Magic Book - 系统架构文档

## 项目概述

Magic Book 是一个前后端分离的 AI 绘本生成与管理平台，采用 Monorepo 组织形式，支持本地开发、Docker Compose 本地部署和 Kubernetes 多环境部署（dev/test/uat）。

## 技术栈

### 前端
- **book**: 用户前端（Vite + React 19 + TypeScript）- 只读浏览 + 收藏
- **admin**: 管理后台（Vite + React 19 + TypeScript）- 绘本创建与管理
- **core**: 共享库（types、API client、favoriteService）

### 后端
- **Go 1.23**: Gin 框架 + GORM + JWT 鉴权
- **MySQL 8.0**: 元数据存储（用户、书籍、收藏）
- **Redis 7**: 缓存与限流
- **MinIO** (可选): 对象存储（S3 兼容）

### 部署
- **本地**: Docker Compose（开发调试）
- **K8s**: Kustomize (base + overlays)
- **命名空间**: `yuni-ai-dev` / `yuni-ai-test` / `yuni-ai-uat`

## 目录结构

\`\`\`
.
├── book/               # 用户前端（端口 3000）- 只读浏览 + 收藏
├── admin/              # 管理后台（端口 3001）- 绘本创建与发布
├── core/               # 前端共享库
│   └── src/
│       ├── api/        # API 客户端（cAuthApi, cBooksApi, favoritesApi）
│       ├── services/   # 本地服务（favoriteService - IndexedDB）
│       └── types.ts    # 共享类型定义
├── go/                 # Go 后端
│   ├── cmd/api/        # HTTP 入口
│   └── internal/
│       ├── config/     # 配置加载
│       ├── db/         # 数据库模型（User, CUser, Book, Favorite）
│       ├── handlers/   # HTTP 处理器
│       ├── middleware/ # 中间件（Auth, CAuth, CORS）
│       ├── routes/     # 路由定义
│       └── storage/    # 对象存储（MinIO/S3）
├── deployments/
│   ├── local/          # docker-compose.yml
│   └── k8s/            # Kustomize (base + overlays)
├── docs/               # 文档
├── debug/              # 本地调试产物
├── scripts/            # 辅助脚本
├── Makefile            # 统一入口
└── package.json        # Yarn workspaces
\`\`\`

## 架构图

\`\`\`mermaid
flowchart TB
  subgraph users [用户端]
    cUser[C端用户] -->|浏览/收藏| bookFront[book前端:3000]
  end
  
  subgraph admins [管理端]
    adminUser[管理员] -->|创建/发布| adminFront[admin前端:3001]
  end
  
  bookFront -->|只读API| goApi[go-api:8080]
  adminFront -->|管理API| goApi
  
  goApi -->|SQL| mysql[(MySQL)]
  goApi -->|Cache/RateLimit| redis[(Redis)]
  goApi -->|S3 API| minio[(MinIO)]
  goApi -->|Server Key| genai[GenAI Provider]
  
  bookFront -.->|本地收藏| indexedDB[(IndexedDB)]
  indexedDB -.->|登录后同步| goApi
\`\`\`

## 用户体系

### 双用户模型

| 用户类型 | 表名 | 说明 |
|----------|------|------|
| 管理员 | `users` | 后台管理，可创建/发布绘本 |
| C 端用户 | `c_users` | 普通用户，只能浏览/收藏绘本 |

### C 端用户数据模型

\`\`\`sql
CREATE TABLE c_users (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  open_id VARCHAR(64) NOT NULL UNIQUE,   -- 微信/抖音 openid
  union_id VARCHAR(64),                   -- 微信 unionid（跨小程序）
  platform ENUM('wechat', 'douyin', 'mock') DEFAULT 'mock',
  nickname VARCHAR(64),
  avatar_url VARCHAR(512),
  phone VARCHAR(20),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
\`\`\`

### 认证流程

\`\`\`mermaid
sequenceDiagram
  participant User as C端用户
  participant Book as book前端
  participant API as Go后端
  participant WX as 微信服务器
  
  Note over User,WX: Mock 阶段（当前）
  User->>Book: 点击登录
  Book->>API: POST /api/c/auth/mock-wechat
  API->>API: 生成 mock openid
  API-->>Book: JWT + 用户信息
  
  Note over User,WX: 真实微信小程序（后续）
  User->>Book: wx.login()
  Book->>API: POST /api/c/auth/wechat {code}
  API->>WX: code2Session
  WX-->>API: openid + session_key
  API-->>Book: JWT + 用户信息
\`\`\`

## 权限模型

### 绘本状态流转

\`\`\`
draft → reviewing → published → archived
  │         │           │           │
  │         │           │           └── 管理员归档
  │         │           └── 用户可见
  │         └── 管理员审核（可选）
  └── 管理员创建
\`\`\`

### API 权限矩阵

| 路由前缀 | 权限要求 | 说明 |
|----------|----------|------|
| `/api/auth/*` | 无 | 管理员登录 |
| `/api/admin/*` | 管理员 JWT | 绘本 CRUD、发布 |
| `/api/genai/*` | 管理员 JWT | GenAI 代理 |
| `/api/c/auth/*` | 无 | C 端用户登录 |
| `/api/c/books` | 无 | 浏览已发布绘本 |
| `/api/c/user/*` | C 端 JWT | 用户信息 |
| `/api/c/favorites/*` | C 端 JWT | 收藏管理 |

## 收藏功能

### 本地优先策略

1. **未登录用户**：收藏存储在浏览器 IndexedDB
2. **登录后**：自动同步到服务器（取并集）
3. **跨设备**：登录后可在任意设备访问收藏

### 收藏数据模型

\`\`\`sql
CREATE TABLE favorites (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,  -- 关联 c_users.id
  book_id BIGINT NOT NULL,  -- 关联 books.id
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_user_book (user_id, book_id)
);
\`\`\`

### 同步流程

\`\`\`mermaid
sequenceDiagram
  participant Local as IndexedDB
  participant Book as book前端
  participant API as Go后端
  participant DB as MySQL
  
  Book->>Local: 获取本地收藏 [1,2,3]
  Book->>API: POST /api/c/favorites/sync {book_ids: [1,2,3]}
  API->>DB: 查询现有收藏 [2,4]
  API->>DB: 合并（取并集）→ [1,2,3,4]
  API-->>Book: 返回完整列表 [1,2,3,4]
  Book->>Local: 更新本地收藏
\`\`\`

## 对象存储结构

\`\`\`
magicbook/
├── books/
│   └── {book_id}/
│       ├── content.json      # 完整绘本内容
│       ├── cover.png         # 封面
│       └── pages/
│           ├── 1.png         # 第1页插图
│           ├── 1_cn.mp3      # 第1页中文音频
│           └── 1_en.mp3      # 第1页英文音频
\`\`\`

## API 设计

### 管理端 API

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/auth/login` | POST | 管理员登录 |
| `/api/admin/books` | GET | 获取所有绘本 |
| `/api/admin/books` | POST | 创建绘本 |
| `/api/admin/books/:id` | GET/PUT/DELETE | 绘本 CRUD |
| `/api/admin/books/:id/publish` | POST | 发布绘本 |
| `/api/admin/books/:id/objects/presign` | POST | 预签名 URL |
| `/api/genai/generate` | POST | GenAI 代理 |

### C 端 API

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/c/auth/mock-wechat` | POST | Mock 微信登录 |
| `/api/c/auth/wechat` | POST | 真实微信登录（待实现） |
| `/api/c/user/profile` | GET/PUT | 用户信息 |
| `/api/c/books` | GET | 已发布绘本列表 |
| `/api/c/books/:id` | GET | 绘本详情 |
| `/api/c/favorites` | GET | 收藏列表 |
| `/api/c/favorites` | POST | 添加收藏 |
| `/api/c/favorites/:book_id` | DELETE | 取消收藏 |
| `/api/c/favorites/sync` | POST | 同步本地收藏 |

## 后续小程序对接路线图

### Phase 1：Mock 用户（当前）
- [x] Mock 微信授权接口
- [x] C 端用户数据模型
- [x] 本地收藏 + 登录同步
- [x] book 前端只读改造

### Phase 2：真实微信小程序
- [ ] 后端对接微信 `code2Session`
- [ ] 配置 `WECHAT_APP_ID` / `WECHAT_APP_SECRET`
- [ ] 前端适配：H5 WebView 或 Taro 重构
- [ ] 获取微信头像/昵称

### Phase 3：抖音小程序 + 多平台
- [ ] 后端对接抖音开放平台
- [ ] 统一多平台用户（通过 `union_id` 或手机号）
- [ ] 扩展运营能力（推送、分享、支付）

### 配置扩展（config）

\`\`\`go
// 后续新增配置项
WechatAppID     string // 微信小程序 AppID
WechatAppSecret string // 微信小程序 AppSecret
DouyinAppID     string // 抖音小程序 AppID
DouyinAppSecret string // 抖音小程序 AppSecret
\`\`\`

## 无状态设计

1. **JWT 鉴权**: 无需服务端 session，token 包含用户信息
2. **Redis 缓存**: 短期缓存，可清空重建
3. **对象存储**: 内容与服务解耦，支持水平扩展
4. **配置外部化**: 环境变量/ConfigMap/Secret 注入

## 安全

- **密钥管理**: GenAI API Key、微信 AppSecret 仅存在后端环境变量
- **JWT**: C 端用户 7 天有效期，管理员 24 小时有效期
- **CORS**: 可配置允许的前端域名
- **K8s Secret**: 生产环境通过 External Secrets Operator 注入
