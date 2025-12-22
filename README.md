# Magic Book Monorepo

一个前后端分离的 AI 绘本生成与管理平台，支持本地开发、Docker Compose 部署和 Kubernetes 多环境部署。

## 快速开始

### 一键启动（推荐）

\`\`\`bash
# 1. 安装依赖
yarn install

# 2. 创建数据库
mysql -h127.0.0.1 -uroot -proot123 -e "CREATE DATABASE IF NOT EXISTS magicbook"

# 3. 一键启动所有服务（前后端，支持局域网访问）
make start-all

# 4. 查看访问地址
make show-access
\`\`\`

服务将在以下端口启动：
- **Go 后端**: http://localhost:13000
- **Book 用户前端**: http://localhost:13001  
- **Admin 管理后台**: http://localhost:13002

### 局域网访问

启动服务后会自动配置局域网访问（`0.0.0.0` 监听），可通过以下方式访问：

\`\`\`bash
# 查看局域网访问地址
make show-access

# 停止所有服务
make stop-all
\`\`\`

**手机/平板访问步骤**：
1. 确保设备与电脑在同一 WiFi 网络
2. 获取电脑局域网 IP（通过 `make show-access`）
3. 在设备浏览器访问 `http://[局域网IP]:13001`

详细说明见 [LOCAL_ACCESS.md](LOCAL_ACCESS.md)

### 单独启动服务

\`\`\`bash
# 启动 Go 后端
make go-dev  # http://localhost:13000

# 启动用户前端
make front-dev  # http://localhost:13001

# 启动管理后台
make admin-dev  # http://localhost:13002
\`\`\`

## 项目结构

\`\`\`
├── book/            # 用户前端（Vite + React）
├── admin/           # 管理后台（Vite + React）
├── core/            # 前端共享库（types、API client）
├── go/              # Go 后端（Gin + GORM + JWT）
├── deployments/     # 部署配置
│   ├── local/       # docker-compose.yml
│   └── k8s/         # Kustomize (base + overlays)
├── docs/            # 文档
├── debug/           # 本地调试产物
└── scripts/         # 辅助脚本
\`\`\`

## 常用命令

| 命令 | 说明 |
|------|------|
| \`make help\` | 显示所有命令 |
| \`make start-all\` | 一键启动所有服务（支持局域网访问） |
| \`make stop-all\` | 停止所有服务 |
| \`make show-access\` | 显示服务访问地址（含二维码） |
| \`make front-dev\` | 启动用户前端（book） |
| \`make admin-dev\` | 启动管理后台 |
| \`make go-dev\` | 运行 Go 后端（开发模式） |
| \`make go\` | 编译 Go 后端 |
| \`make up-local\` | 启动本地 Docker Compose |
| \`make down-local\` | 停止本地 Docker Compose |
| \`make k8s-dev\` | 部署到 K8s dev 环境 |

## 技术栈

- **前端**: React 19 + TypeScript + Vite
- **后端**: Go 1.23 + Gin + GORM
- **数据库**: MySQL 8.0 + Redis 7
- **对象存储**: MinIO (S3 兼容)
- **部署**: Docker Compose + Kubernetes (Kustomize)

## 文档

- [架构文档](docs/architecture.md)
- [开发指南](docs/development.md)
- [部署文档](docs/deployment.md)
- [局域网访问指南](LOCAL_ACCESS.md) - 手机/平板访问配置

## 本地中间件配置

本项目使用本地已有的中间件，无需 docker-compose 启动：

| 中间件 | 连接信息 |
|--------|----------|
| MySQL | `root:root123@localhost:3306` |
| Redis | `localhost:6379`（无密码） |
| MinIO | `localhost:9000`（minioadmin/minioadmin123） |

详见：[.cursor/rules/connect.mdc](.cursor/rules/connect.mdc)

## 贡献

欢迎提交 PR！请确保代码通过 lint 检查并遵循项目规范。

## License

MIT

