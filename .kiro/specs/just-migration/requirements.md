# 需求文档：Just 项目管理迁移

## 简介

本项目是一个 monorepo 结构的全栈应用，包含 Go 后端 API、TypeScript 前端（H5 用户端和 Admin 管理后台）。当前使用 Makefile 进行项目管理，计划迁移到 `just` 命令运行器以提供更好的开发体验、更清晰的命令语法和更好的跨平台兼容性。

本次迁移将优先完成各个模块的构建功能，然后逐步扩展到本地开发环境、Kubernetes 部署和数据库迁移等功能。

## 术语表

- **Just**: 一个现代化的命令运行器，类似 make 但语法更简洁，跨平台兼容性更好
- **Justfile**: just 的配置文件，定义可执行的命令（recipes）
- **API_Service**: Go 语言编写的后端 API 服务
- **H5_Service**: 基于 React + Vite 的用户前端服务
- **Admin_Service**: 基于 React + Vite 的管理后台服务
- **Core_Package**: 共享的 TypeScript 核心包，被 H5 和 Admin 依赖
- **Monorepo**: 单一代码仓库包含多个相关项目
- **Docker_Image**: 容器镜像，用于打包和部署应用
- **Build_Context**: Docker 构建时的工作目录上下文
- **Workspace**: Yarn workspace，用于管理 monorepo 中的多个 npm 包

## 需求

### 需求 1：创建 Justfile 基础结构

**用户故事：** 作为开发者，我希望有一个清晰的 Justfile 结构，以便我能够轻松理解和使用项目命令。

#### 验收标准

1. THE System SHALL 在项目根目录创建 justfile 文件
2. THE Justfile SHALL 包含清晰的注释说明每个命令的用途
3. THE Justfile SHALL 定义常用变量（镜像仓库地址、环境名称等）
4. THE Justfile SHALL 提供 help 命令列出所有可用命令及其说明
5. THE Justfile SHALL 使用模块化的 recipe 组织方式，按功能分组

### 需求 2：实现 Go API 构建功能

**用户故事：** 作为开发者，我希望能够使用 just 命令构建 Go API 服务，以便我能够快速编译和测试后端代码。

#### 验收标准

1. WHEN 执行 `just build-api` 命令时，THE System SHALL 编译 Go API 服务到 debug/bin/api
2. THE System SHALL 支持通过环境变量指定 GOOS 和 GOARCH
3. WHEN 编译成功时，THE System SHALL 输出二进制文件的路径
4. WHEN 编译失败时，THE System SHALL 显示清晰的错误信息并返回非零退出码
5. THE System SHALL 在编译前自动创建输出目录（如果不存在）

### 需求 3：实现 Go API Docker 镜像构建

**用户故事：** 作为开发者，我希望能够使用 just 命令构建 Go API 的 Docker 镜像，以便我能够将后端服务容器化部署。

#### 验收标准

1. WHEN 执行 `just build api ENV` 命令时，THE System SHALL 先计算服务 tag，然后构建 Docker 镜像
2. THE System SHALL 使用项目根目录作为构建上下文
3. THE System SHALL 使用格式 `{git-version}-{env}-{service-tag}` 作为镜像标签
4. THE System SHALL 在构建前自动调用 `just service-tag api` 更新服务版本
5. WHEN 构建成功时，THE System SHALL 输出镜像的完整名称和标签
6. THE System SHALL 支持 Docker BuildKit 加速构建

### 需求 4：实现 H5 前端构建功能

**用户故事：** 作为开发者，我希望能够使用 just 命令构建 H5 前端服务，以便我能够生成生产环境的静态资源。

#### 验收标准

1. WHEN 执行 `just build-h5` 命令时，THE System SHALL 使用 yarn workspace 构建 H5 前端
2. THE System SHALL 在构建前确保依赖已安装
3. THE System SHALL 将构建产物输出到 services/h5/dist 目录
4. WHEN 构建成功时，THE System SHALL 显示构建完成的消息
5. WHEN 构建失败时，THE System SHALL 显示清晰的错误信息并返回非零退出码

### 需求 5：实现 H5 前端 Docker 镜像构建

**用户故事：** 作为开发者，我希望能够使用 just 命令构建 H5 前端的 Docker 镜像，以便我能够将前端服务容器化部署。

#### 验收标准

1. WHEN 执行 `just build h5 ENV` 命令时，THE System SHALL 先计算服务 tag，然后构建 Docker 镜像
2. THE System SHALL 使用项目根目录作为构建上下文
3. THE System SHALL 支持通过参数指定 API URL（VITE_API_URL 构建参数）
4. THE System SHALL 根据目标环境（test/uat/prod）自动设置正确的 API URL
5. THE System SHALL 使用格式 `{git-version}-{env}-{service-tag}` 作为镜像标签
6. WHEN 构建成功时，THE System SHALL 输出镜像的完整名称和标签

### 需求 6：实现 Admin 后台构建功能

**用户故事：** 作为开发者，我希望能够使用 just 命令构建 Admin 管理后台，以便我能够生成生产环境的静态资源。

#### 验收标准

1. WHEN 执行 `just build-admin` 命令时，THE System SHALL 使用 yarn workspace 构建 Admin 后台
2. THE System SHALL 在构建前确保依赖已安装
3. THE System SHALL 将构建产物输出到 services/admin/dist 目录
4. WHEN 构建成功时，THE System SHALL 显示构建完成的消息
5. WHEN 构建失败时，THE System SHALL 显示清晰的错误信息并返回非零退出码

### 需求 7：实现 Admin 后台 Docker 镜像构建

**用户故事：** 作为开发者，我希望能够使用 just 命令构建 Admin 后台的 Docker 镜像，以便我能够将管理后台容器化部署。

#### 验收标准

1. WHEN 执行 `just build admin ENV` 命令时，THE System SHALL 先计算服务 tag，然后构建 Docker 镜像
2. THE System SHALL 使用项目根目录作为构建上下文
3. THE System SHALL 支持通过参数指定 API URL（VITE_API_URL 构建参数）
4. THE System SHALL 根据目标环境（test/uat/prod）自动设置正确的 API URL
5. THE System SHALL 使用格式 `{git-version}-{env}-{service-tag}` 作为镜像标签
6. WHEN 构建成功时，THE System SHALL 输出镜像的完整名称和标签

### 需求 8：实现批量构建功能

**用户故事：** 作为开发者，我希望能够使用一个命令同时构建所有服务，以便我能够快速准备完整的部署包。

#### 验收标准

1. WHEN 执行 `just build-all` 命令时，THE System SHALL 依次构建 API、H5 和 Admin 服务
2. THE System SHALL 在每个服务构建前显示正在构建的服务名称
3. WHEN 任何一个服务构建失败时，THE System SHALL 立即停止并返回非零退出码
4. WHEN 所有服务构建成功时，THE System SHALL 显示总体成功的消息
5. THE System SHALL 支持通过参数选择性构建特定服务（例如只构建前端）

### 需求 9：实现批量镜像构建功能

**用户故事：** 作为开发者，我希望能够使用一个命令同时构建所有服务的 Docker 镜像，以便我能够快速准备完整的容器化部署。

#### 验收标准

1. WHEN 执行 `just image-all` 命令时，THE System SHALL 依次构建 API、H5 和 Admin 的 Docker 镜像
2. THE System SHALL 支持通过参数指定目标环境（test/uat/prod）
3. THE System SHALL 根据环境自动设置正确的镜像标签和构建参数
4. WHEN 任何一个镜像构建失败时，THE System SHALL 立即停止并返回非零退出码
5. WHEN 所有镜像构建成功时，THE System SHALL 显示所有构建的镜像名称和标签

### 需求 10：实现开发服务器启动功能

**用户故事：** 作为开发者，我希望能够使用 just 命令快速启动开发服务器，以便我能够进行本地开发和调试。

#### 验收标准

1. WHEN 执行 `just dev-api` 命令时，THE System SHALL 启动 Go API 开发服务器
2. WHEN 执行 `just dev-h5` 命令时，THE System SHALL 启动 H5 前端开发服务器
3. WHEN 执行 `just dev-admin` 命令时，THE System SHALL 启动 Admin 后台开发服务器
4. THE System SHALL 从环境变量或默认值读取数据库、Redis、MinIO 等配置
5. THE System SHALL 在启动时显示服务访问地址

### 需求 11：实现本地 Docker Compose 管理

**用户故事：** 作为开发者，我希望能够使用 just 命令管理本地 Docker Compose 环境，以便我能够快速启动和停止本地依赖服务。

#### 验收标准

1. WHEN 执行 `just up-local` 命令时，THE System SHALL 启动本地 Docker Compose 服务
2. WHEN 执行 `just down-local` 命令时，THE System SHALL 停止本地 Docker Compose 服务
3. THE System SHALL 使用 deployments/local 目录下的 docker-compose 配置
4. THE System SHALL 在启动后显示服务状态和访问地址
5. THE System SHALL 支持通过参数控制是否重新构建镜像

### 需求 12：实现 Kubernetes 部署功能

**用户故事：** 作为开发者，我希望能够使用 just 命令部署到 Kubernetes 集群，以便我能够快速发布应用到不同环境。

#### 验收标准

1. WHEN 执行 `just deploy ENV=test` 命令时，THE System SHALL 使用 Helm 部署到指定环境
2. THE System SHALL 支持 test、uat、prod 三个环境
3. THE System SHALL 在部署前验证 Helm Chart 配置
4. THE System SHALL 使用环境对应的 values 文件
5. THE System SHALL 在部署后显示部署状态和访问地址
6. THE System SHALL 支持通过参数指定要部署的服务（api/h5/admin）

### 需求 13：实现版本管理功能

**用户故事：** 作为开发者，我希望能够使用 just 命令管理应用版本，以便我能够追踪和控制不同环境的版本号。

#### 验收标准

1. WHEN 执行 `just get-version` 命令时，THE System SHALL 从 Git tag 获取当前版本号（格式：x.x.x）
2. WHEN 执行 `just service-tag SERVICE` 命令时，THE System SHALL 计算服务内容 hash 并自动递增服务 tag（仅当内容变化时）
3. THE System SHALL 使用 .service-tags.json 文件存储每个服务的 hash 和 tag 版本号
4. THE System SHALL 使用 Git ls-tree 计算服务目录的内容 hash（包括源码、Dockerfile、构建脚本、资源文件）
5. WHEN 服务内容未变化时，THE System SHALL 保持服务 tag 不变
6. WHEN 服务内容发生变化时，THE System SHALL 自动递增服务 tag 版本号
7. THE System SHALL 生成最终 Docker tag 格式为：`{git-version}-{env}-{service-tag}`（例如：1.4.0-prod-7）

### 需求 13.1：实现版本管理辅助脚本

**用户故事：** 作为开发者，我希望有独立的脚本来处理版本计算逻辑，以便 Justfile 保持简洁并且脚本可以在 CI/CD 中复用。

#### 验收标准

1. THE System SHALL 提供 scripts/service_hash.sh 脚本计算服务内容 hash
2. THE System SHALL 提供 scripts/update_service_tag.sh 脚本更新服务 tag
3. THE System SHALL 提供 scripts/get_git_version.sh 脚本获取 Git 版本号
4. THE scripts/service_hash.sh SHALL 使用 `git ls-tree -r HEAD services/$SERVICE` 计算 hash
5. THE scripts/update_service_tag.sh SHALL 读取和更新 .service-tags.json 文件
6. THE scripts/update_service_tag.sh SHALL 将服务版本号输出到 .tags/$SERVICE 文件
7. THE scripts/get_git_version.sh SHALL 使用 `git describe --tags --abbrev=0` 获取版本号

### 需求 14：实现镜像推送功能

**用户故事：** 作为开发者，我希望能够使用 just 命令推送 Docker 镜像到远程仓库，以便我能够将镜像分发到部署环境。

#### 验收标准

1. WHEN 执行 `just push-api` 命令时，THE System SHALL 推送 API 镜像到远程仓库
2. WHEN 执行 `just push-h5` 命令时，THE System SHALL 推送 H5 镜像到远程仓库
3. WHEN 执行 `just push-admin` 命令时，THE System SHALL 推送 Admin 镜像到远程仓库
4. WHEN 执行 `just push-all` 命令时，THE System SHALL 推送所有镜像到远程仓库
5. THE System SHALL 在推送前检查镜像是否存在
6. THE System SHALL 在推送前检查远程仓库是否已存在相同标签的镜像（避免重复推送）
7. THE System SHALL 在推送成功后显示镜像的完整地址

### 需求 15：实现一键发布流程

**用户故事：** 作为开发者，我希望能够使用一个命令完成从构建到部署的完整流程，以便我能够快速发布新版本。

#### 验收标准

1. WHEN 执行 `just release ENV` 命令时，THE System SHALL 依次执行：更新服务 tag、构建镜像、推送镜像、部署到 K8s
2. THE System SHALL 在每个步骤前显示正在执行的操作
3. WHEN 任何步骤失败时，THE System SHALL 立即停止并显示错误信息
4. THE System SHALL 支持通过参数选择性执行某些步骤（例如跳过推送）
5. WHEN 所有步骤成功时，THE System SHALL 显示发布摘要（版本号、镜像标签、部署环境）
6. THE System SHALL 在发布完成后自动提交 .service-tags.json 的变更到 Git

### 需求 15.1：实现 GitHub Actions 自动发布

**用户故事：** 作为开发者，我希望在推送 Git tag 时自动触发发布流程，以便实现 CI/CD 自动化。

#### 验收标准

1. WHEN 推送格式为 `v*.*.*` 的 Git tag 时，THE System SHALL 自动触发 GitHub Actions 工作流
2. THE GitHub_Actions SHALL 安装必要的依赖（jq、just）
3. THE GitHub_Actions SHALL 对所有服务执行 `just build SERVICE ENV` 命令
4. THE GitHub_Actions SHALL 在构建完成后提交 .service-tags.json 的变更
5. THE GitHub_Actions SHALL 配置 Git 用户为 github-actions
6. WHEN .service-tags.json 无变更时，THE System SHALL 跳过提交步骤

### 需求 16：实现数据库迁移管理

**用户故事：** 作为开发者，我希望能够使用 just 命令管理数据库迁移，以便我能够安全地更新数据库结构。

#### 验收标准

1. WHEN 执行 `just migrate-up` 命令时，THE System SHALL 执行所有待执行的数据库迁移
2. WHEN 执行 `just migrate-down` 命令时，THE System SHALL 回滚最近一次数据库迁移
3. WHEN 执行 `just migrate-status` 命令时，THE System SHALL 显示当前数据库迁移状态
4. THE System SHALL 支持通过参数指定目标环境的数据库连接
5. THE System SHALL 在执行迁移前显示将要执行的迁移脚本
6. THE System SHALL 在执行迁移后显示执行结果

### 需求 17：实现日志查看功能

**用户故事：** 作为开发者，我希望能够使用 just 命令快速查看应用日志，以便我能够调试和监控应用运行状态。

#### 验收标准

1. WHEN 执行 `just logs-api ENV=test` 命令时，THE System SHALL 显示 API 服务的日志
2. WHEN 执行 `just logs-h5 ENV=test` 命令时，THE System SHALL 显示 H5 服务的日志
3. WHEN 执行 `just logs-admin ENV=test` 命令时，THE System SHALL 显示 Admin 服务的日志
4. THE System SHALL 支持通过参数指定日志行数（默认显示最近 100 行）
5. THE System SHALL 支持实时跟踪日志（-f 参数）
6. THE System SHALL 使用 kubectl logs 命令获取 K8s 环境的日志

### 需求 18：实现清理功能

**用户故事：** 作为开发者，我希望能够使用 just 命令清理构建产物和临时文件，以便我能够保持工作目录整洁。

#### 验收标准

1. WHEN 执行 `just clean` 命令时，THE System SHALL 删除所有构建产物目录
2. THE System SHALL 删除 debug/bin 目录
3. THE System SHALL 删除 services/h5/dist 目录
4. THE System SHALL 删除 services/admin/dist 目录
5. THE System SHALL 在删除前显示将要删除的目录
6. THE System SHALL 支持通过参数选择性清理特定服务的产物

### 需求 19：实现依赖安装功能

**用户故事：** 作为开发者，我希望能够使用 just 命令安装项目依赖，以便我能够快速设置开发环境。

#### 验收标准

1. WHEN 执行 `just install` 命令时，THE System SHALL 安装所有项目依赖
2. THE System SHALL 使用 yarn install 安装前端依赖
3. THE System SHALL 使用 go mod download 下载 Go 依赖
4. THE System SHALL 在安装前检查必要的工具是否已安装（yarn、go、docker）
5. WHEN 安装成功时，THE System SHALL 显示安装完成的消息

### 需求 20：实现 Helm 调试功能

**用户故事：** 作为开发者，我希望能够使用 just 命令调试 Helm Chart 配置，以便我能够在部署前验证配置的正确性。

#### 验收标准

1. WHEN 执行 `just helm-lint ENV=test` 命令时，THE System SHALL 运行 helm lint 检查 Chart
2. WHEN 执行 `just helm-template ENV=test` 命令时，THE System SHALL 渲染 Helm 模板用于调试
3. WHEN 执行 `just helm-diff ENV=test` 命令时，THE System SHALL 显示升级差异
4. THE System SHALL 使用环境对应的 values 文件
5. THE System SHALL 在输出中高亮显示错误和警告
