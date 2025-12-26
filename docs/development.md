# 本地开发指南

## 环境要求

- **Node.js**: 18+ (推荐 20+)
- **Yarn**: 1.22+ (Classic)
- **Go**: 1.23+
- **Docker** & **Docker Compose**: 最新版本
- **kubectl** & **kustomize** (可选): 用于 K8s 部署

## 快速开始

### 1. 安装依赖

\`\`\`bash
# 根目录安装所有 workspace 依赖
yarn install
\`\`\`

### 2. 启动本地中间件（MySQL + Redis + MinIO）

\`\`\`bash
make up-local
\`\`\`

等待所有容器健康检查通过（约 10-20 秒）。可以通过 \`docker ps\` 确认状态。

### 3. 启动 Go 后端

\`\`\`bash
# 方式1: 直接运行（开发模式）
cd services/api && go run cmd/api/main.go

# 方式2: 编译后运行
make go      # 编译到 debug/bin/api
make go-dev  # 运行编译产物
\`\`\`

后端默认监听 \`:8080\`，健康检查: \`http://localhost:8080/health\`

### 4. 启动前端

#### book 前端（用户侧）
\`\`\`bash
make front-dev
# 或
cd services/book && yarn dev
\`\`\`
访问: http://localhost:3000

#### admin 前端（管理后台）
\`\`\`bash
make admin-dev
# 或
cd services/admin && yarn dev
\`\`\`
访问: http://localhost:3001

默认账号: \`admin / admin\`（模拟登录，实际需后端数据库初始化）

## 开发调试

### 前端热更新
book 和 admin 都使用 Vite，代码修改后自动刷新。

### 后端热更新
推荐使用 \`air\` 或 \`reflex\`：
\`\`\`bash
cd services/api
go install github.com/cosmtrek/air@latest
air  # 监听代码变化自动重启
\`\`\`

### 查看日志
- **容器日志**: \`docker compose -f deployments/local/docker-compose.yml logs -f\`
- **Go 日志**: 默认输出到 stdout（如果配置了 \`debug/log\`，会同时写文件）

## 环境变量

### 后端 (go/)
在 \`go/\` 目录创建 \`.env\`（本地开发）：
\`\`\`env
ENV=development
PORT=8080
MYSQL_DSN=root:password@tcp(localhost:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local
REDIS_ADDR=localhost:6379
REDIS_PASSWORD=redispass
JWT_SECRET=dev-secret-key
\`\`\`

### 前端 (book/)
在 \`book/\` 创建 \`.env.local\`：
\`\`\`env
VITE_API_URL=http://localhost:8080
GEMINI_API_KEY=your-gemini-key  # 后续迁移到后端后移除
\`\`\`

## 常见问题

### Q: MySQL 连接失败？
A: 确保 \`make up-local\` 已启动并健康检查通过。可尝试 \`docker restart magicbook-mysql\`。

### Q: admin 登录失败？
A: 当前是模拟登录（hardcode），实际需要在数据库插入初始管理员：
\`\`\`sql
-- 进入 MySQL 容器
docker exec -it magicbook-mysql mysql -uroot -ppassword magicbook

-- 插入管理员（密码: admin，bcrypt hash）
INSERT INTO users (username, password, role) VALUES 
('admin', '$2a$10$N9qo8uLOickgx2ZMRZoMye/JBX.IKBbq2vFdZx/e0h7a5rFyVmNxa', 'admin');
\`\`\`

### Q: 前端跨域错误？
A: 后端已配置 CORS 中间件（\`Access-Control-Allow-Origin: *\`），生产环境建议改为具体域名。

## Makefile 命令速查

| 命令 | 说明 |
|------|------|
| \`make help\` | 显示所有命令 |
| \`make front-dev\` | 启动 book 前端开发服务器 |
| \`make front\` | 构建 book 前端 |
| \`make admin-dev\` | 启动 admin 前端开发服务器 |
| \`make admin\` | 构建 admin 前端 |
| \`make go\` | 编译 Go 后端 |
| \`make go-dev\` | 运行 Go 后端（需先编译） |
| \`make up-local\` | 启动本地 Docker Compose |
| \`make down-local\` | 停止本地 Docker Compose |

## 代码风格

- **前端**: 使用 ESLint + Prettier（可通过 \`yarn workspace book lint\` 检查）
- **后端**: \`gofmt\` + \`golint\`（推荐 \`golangci-lint\`）

## 提交规范

建议使用 Conventional Commits：
- \`feat: 新增书籍对象存储接口\`
- \`fix: 修复 JWT 过期时间计算\`
- \`docs: 更新部署文档\`

