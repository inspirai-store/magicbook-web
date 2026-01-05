# Magic Book - 本地开发初始化指南

## 前提条件

你已经本地启动了以下中间件：
- **MySQL**: `localhost:3306` (用户: root, 密码: root123)
- **Redis**: `localhost:6379` (无密码)
- **MinIO**: `localhost:9000` (用户: minioadmin, 密码: minioadmin123)

## 快速初始化（5分钟）

### 1. 安装依赖

```bash
# 安装前端依赖（使用 Yarn Workspaces）
yarn install
```

### 2. 创建数据库

```bash
# 创建 magicbook 数据库
mysql -h127.0.0.1 -uroot -proot123 -e "CREATE DATABASE IF NOT EXISTS magicbook CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
```

### 3. 配置环境变量

```bash
# 设置 Go 后端环境变量（可选，有默认值）
export MYSQL_DSN="root:root123@tcp(127.0.0.1:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local"
export REDIS_ADDR="localhost:6379"
export REDIS_PASSWORD=""
export REDIS_DB="0"
export MINIO_ENDPOINT="localhost:9000"
export MINIO_ACCESS_KEY="minioadmin"
export MINIO_SECRET_KEY="minioadmin123"
export MINIO_BUCKET="magicbook"
export MINIO_USE_SSL="false"
export JWT_SECRET="your-secret-key-change-in-production"
```

### 4. 初始化数据库

有两种方式：

#### 方式 A：使用 just 命令（推荐）

```bash
# 启动 API 服务（会自动初始化数据库）
just dev-api
```

服务启动时会自动执行：
- ✅ 创建数据库表（AutoMigrate）
- ✅ 创建默认管理员账户（admin/admin）
- ✅ 初始化 AI 提供商配置
- ✅ 初始化 AI 场景配置

#### 方式 B：手动初始化

如果你想单独运行初始化，可以在 `services/api/cmd/api/main.go` 中添加初始化调用，或创建一个初始化脚本。

### 5. 启动服务

**终端 1 - 启动 Go API 后端**：

```bash
just dev-api
# 服务将在 http://localhost:8080 启动
```

**终端 2 - 启动 H5 用户前端**：

```bash
just dev-h5
# 服务将在 http://localhost:5173 启动
```

**终端 3 - 启动 Admin 管理后台**：

```bash
just dev-admin
# 服务将在 http://localhost:5174 启动
```

## 详细说明

### 数据库表结构

系统会自动创建以下表：

| 表名 | 说明 |
|------|------|
| `users` | 管理员用户表 |
| `c_users` | C端用户表（微信/抖音）|
| `books` | 绘本元数据表 |
| `book_versions` | 绘本版本表 |
| `favorites` | 用户收藏表 |
| `tags` | 标签表 |
| `book_tags` | 绘本-标签关联表 |
| `character_tags` | 角色标签表 |
| `ai_providers` | AI 提供商配置 |
| `ai_scene_configs` | AI 场景配置 |
| `ai_models` | AI 模型配置 |
| `generation_tasks` | AI 生成任务 |
| `batch_tasks` | 批量任务 |
| `batch_task_items` | 批量任务项 |
| `character_profiles` | 角色配置文件 |

### 初始化数据

系统会自动初始化以下默认数据：

#### 1. 默认管理员账户

```
用户名: admin
密码: admin
```

**重要**: 首次登录后请立即修改密码！

#### 2. AI 提供商配置

- Google Gemini (已启用)
- OpenAI (未启用)
- Anthropic Claude (未启用)
- DeepSeek (未启用)

#### 3. AI 场景默认配置

- 文本生成: `gemini-2.0-flash`
- 图片生成: `gemini-2.0-flash-preview-image-generation`
- 音频生成: `gemini-2.5-flash-preview-tts`

### 服务端口

| 服务 | 端口 | 访问地址 |
|------|------|----------|
| Go API | 8080 | http://localhost:8080 |
| H5 前端 | 5173 | http://localhost:5173 |
| Admin 后台 | 5174 | http://localhost:5174 |

### 环境变量说明

| 变量名 | 默认值 | 说明 |
|--------|--------|------|
| `ENV` | development | 运行环境 |
| `PORT` | 8080 | API 服务端口 |
| `MYSQL_DSN` | - | MySQL 连接字符串 |
| `REDIS_ADDR` | localhost:6379 | Redis 地址 |
| `REDIS_PASSWORD` | "" | Redis 密码 |
| `REDIS_DB` | 0 | Redis 数据库编号 |
| `JWT_SECRET` | dev-secret-key | JWT 密钥（生产环境需修改）|
| `MINIO_ENDPOINT` | localhost:9000 | MinIO 地址 |
| `MINIO_ACCESS_KEY` | minioadmin | MinIO Access Key |
| `MINIO_SECRET_KEY` | minioadmin123 | MinIO Secret Key |
| `MINIO_BUCKET` | magicbook | MinIO 存储桶 |
| `MINIO_USE_SSL` | false | MinIO 是否使用 SSL |

### 前端环境变量

| 变量名 | 默认值 | 说明 |
|--------|--------|------|
| `VITE_API_URL` | http://localhost:8080 | API 服务地址 |

## 常见问题

### Q: 数据库连接失败？

```bash
# 检查 MySQL 是否运行
mysql -h127.0.0.1 -uroot -proot123 -e "SELECT 1"

# 检查数据库是否存在
mysql -h127.0.0.1 -uroot -proot123 -e "SHOW DATABASES LIKE 'magicbook'"
```

### Q: Redis 连接失败？

```bash
# 检查 Redis 是否运行
redis-cli ping
```

### Q: MinIO 连接失败？

```bash
# 检查 MinIO 是否运行
curl http://localhost:9000/minio/health/live

# 或访问 MinIO 控制台
# 浏览器打开 http://localhost:9001
# 用户名: minioadmin
# 密码: minioadmin123
```

### Q: 前端无法连接 API？

1. 确保 API 服务已启动（`just dev-api`）
2. 检查 API 服务是否在正确端口运行（`curl http://localhost:8080/health`）
3. 检查前端 `VITE_API_URL` 环境变量配置

### Q: 如何重新初始化数据库？

```bash
# 删除并重新创建数据库
mysql -h127.0.0.1 -uroot -proot123 -e "DROP DATABASE IF EXISTS magicbook"
mysql -h127.0.0.1 -uroot -proot123 -e "CREATE DATABASE magicbook CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"

# 重启 API 服务（会自动初始化）
just dev-api
```

## 开发工作流

### 1. 日常开发

```bash
# 启动 API 服务（终端 1）
just dev-api

# 启动 H5 前端（终端 2）
just dev-h5

# 启动 Admin 后台（终端 3）
just dev-admin
```

### 2. 查看日志

API 服务日志会直接输出到终端，包括：
- 数据库连接日志
- HTTP 请求日志
- 错误日志

### 3. 调试技巧

```bash
# 查看 API 健康状态
curl http://localhost:8080/health

# 查看环境变量
just dev-api --verbose  # 如果有 verbose 模式
```

### 4. 代码修改后

- **Go 代码**: 修改后需要手动重启 API 服务（Ctrl+C 然后 `just dev-api`）
- **React 代码**: Vite 支持热重载，修改后自动刷新

## 下一步

初始化完成后：

1. **访问管理后台**: http://localhost:5174
   - 使用默认管理员账户登录（admin/admin）
   - 修改默认密码

2. **配置 AI 提供商**:
   - 进入 AI 提供商配置页面
   - 添加 API Key（如 Gemini API Key）

3. **创建第一个绘本**:
   - 点击"创建绘本"按钮
   - 填写绘本信息
   - 使用 AI 生成内容

4. **查看和测试**:
   - 访问 H5 用户端: http://localhost:5173
   - 测试绘本浏览和收藏功能

## 技术栈

- **后端**: Go 1.23 + Gin + GORM + JWT
- **前端**: React 19 + TypeScript + Vite
- **数据库**: MySQL 8.0 + Redis 7
- **对象存储**: MinIO (S3 兼容)
- **认证**: JWT (管理员) + Mock 微信授权（C端用户）

## 注意事项

1. **生产环境部署前**:
   - 修改默认管理员密码
   - 修改 JWT_SECRET
   - 配置真实的 AI 提供商 API Key
   - 启用 HTTPS

2. **数据库迁移**:
   - 开发环境使用 AutoMigrate
   - 生产环境建议使用版本化迁移工具

3. **敏感信息**:
   - 不要提交 API Key 到代码仓库
   - 使用环境变量管理敏感配置
   - 定期更新依赖包

## 更多信息

- 项目 README: [README.md](../README.md)
- 架构文档: [docs/architecture.md](../docs/architecture.md)
- 开发指南: [docs/development.md](../docs/development.md)
