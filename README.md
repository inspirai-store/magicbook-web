# Magic Book Monorepo

一个前后端分离的 AI 绘本生成与管理平台，支持本地开发、Docker Compose 部署和 Kubernetes 多环境部署。

## 快速开始

### 1. 安装依赖
\`\`\`bash
yarn install
\`\`\`

### 2. 启动本地环境
\`\`\`bash
# 启动中间件（MySQL、Redis、MinIO）
make up-local

# 启动 Go 后端（需等待中间件就绪）
cd go && go run cmd/api/main.go

# 启动用户前端
make front-dev  # http://localhost:3000

# 启动管理后台
make admin-dev  # http://localhost:3001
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
| \`make front-dev\` | 启动用户前端（book） |
| \`make admin-dev\` | 启动管理后台 |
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

## 贡献

欢迎提交 PR！请确保代码通过 lint 检查并遵循项目规范。

## License

MIT

