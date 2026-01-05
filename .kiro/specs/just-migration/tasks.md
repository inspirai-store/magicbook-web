# 实现计划：Just 项目管理迁移

## 概述

本实现计划将 Makefile 项目管理系统迁移到 just 命令运行器。按照优先级，首先实现核心构建功能，然后逐步扩展到开发环境、部署和运维功能。

## 任务

- [x] 1. 创建项目基础结构
  - 创建 justfile 文件和基础配置
  - 创建 scripts/ 目录和版本管理脚本
  - 配置 .gitignore
  - _需求：1.1, 1.3_

- [x] 1.1 创建 Justfile 基础结构
  - 在项目根目录创建 justfile 文件
  - 定义常用变量（镜像仓库地址、API URL 映射等）
  - 实现 help recipe 显示所有可用命令
  - 添加清晰的注释说明
  - _需求：1.1, 1.2, 1.3, 1.4_

- [x] 1.2 创建版本管理脚本目录结构
  - 创建 scripts/ 目录（如果不存在）
  - 创建 .tags/ 目录（添加到 .gitignore）
  - 初始化 .service-tags.json 文件（如果不存在）
  - _需求：13.3, 13.1.6_

- [x] 2. 实现版本管理核心功能
  - 实现 Git 版本号获取
  - 实现服务内容 hash 计算
  - 实现服务版本号自动递增
  - _需求：13, 13.1_

- [x] 2.1 实现 get_git_version.sh 脚本
  - 使用 git describe --tags --abbrev=0 获取最近的 tag
  - 去除 "v" 前缀（如果存在）
  - 如果没有 tag，返回 "0.0.0"
  - 添加错误处理（不在 Git 仓库中的情况）
  - _需求：13.1, 13.1.7_

- [x] 2.2 为 get_git_version.sh 编写单元测试
  - 测试有 Git tag 的情况
  - 测试无 Git tag 的情况
  - 测试 "v" 前缀处理
  - _需求：13.1_

- [x] 2.3 实现 service_hash.sh 脚本
  - 使用 git ls-tree -r HEAD services/$SERVICE 列出文件
  - 提取所有文件的 hash 值
  - 使用 git hash-object --stdin 计算总 hash
  - 添加错误处理（服务目录不存在的情况）
  - _需求：13.4, 13.1.1, 13.1.4_

- [x] 2.4 为 service_hash.sh 编写属性测试
  - **属性 1：服务内容 Hash 一致性**
  - **验证：需求 13.4**
  - 测试内容不变时 hash 不变
  - 测试内容变化时 hash 变化
  - _需求：13.4_

- [x] 2.5 实现 update_service_tag.sh 脚本
  - 调用 service_hash.sh 计算当前 hash
  - 从 .service-tags.json 读取上次的 hash 和版本号
  - 比较 hash，决定是否递增版本号
  - 更新 .service-tags.json 文件
  - 将版本号写入 .tags/$SERVICE 文件
  - 添加错误处理和 JSON 解析
  - _需求：13.2, 13.5, 13.6, 13.1.2, 13.1.5, 13.1.6_

- [x] 2.6 为 update_service_tag.sh 编写属性测试
  - **属性 2：服务版本号幂等性**
  - **验证：需求 13.5**
  - **属性 3：服务版本号单调递增**
  - **验证：需求 13.6**
  - 测试内容不变时版本号不变（幂等性）
  - 测试内容变化时版本号递增
  - _需求：13.2, 13.5, 13.6_

- [x] 2.7 在 Justfile 中实现版本管理 recipes
  - 实现 get-version recipe
  - 实现 service-tag SERVICE recipe
  - 添加参数验证
  - _需求：13.1, 13.2_


- [x] 3. 实现 Go API 构建功能
  - 实现本地构建
  - 实现 Docker 镜像构建
  - 集成版本管理
  - _需求：2, 3_

- [x] 3.1 实现 Go API 本地构建 recipe
  - 实现 build-api-local recipe
  - 支持 GOOS 和 GOARCH 环境变量
  - 自动创建输出目录 debug/bin
  - 输出二进制文件路径
  - 添加错误处理
  - _需求：2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 3.2 为 Go API 本地构建编写单元测试
  - 测试基本构建功能
  - 测试 GOOS/GOARCH 环境变量
  - 测试输出目录自动创建
  - 测试构建失败情况
  - _需求：2.1, 2.2, 2.5_

- [x] 3.3 实现 Go API Docker 镜像构建 recipe
  - 实现 build api ENV recipe
  - 自动调用 service-tag api 更新版本
  - 使用格式 {git-version}-{env}-{service-tag} 作为标签
  - 使用项目根目录作为构建上下文
  - 启用 Docker BuildKit
  - 输出镜像完整名称和标签
  - _需求：3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 3.4 为 Go API Docker 镜像构建编写属性测试
  - **属性 4：Docker 镜像标签格式一致性**
  - **验证：需求 3.3**
  - 测试镜像标签格式正确性
  - 测试版本号自动更新
  - _需求：3.3, 3.4_

- [x] 4. 实现 H5 前端构建功能
  - 实现本地构建
  - 实现 Docker 镜像构建
  - 集成版本管理和 API URL 配置
  - _需求：4, 5_

- [x] 4.1 实现 H5 前端本地构建 recipe
  - 实现 build-h5-local recipe
  - 使用 yarn workspace h5 build
  - 确保依赖已安装
  - 输出到 services/h5/dist
  - 显示构建完成消息
  - 添加错误处理
  - _需求：4.1, 4.2, 4.3, 4.4, 4.5_

- [x] 4.2 为 H5 前端本地构建编写单元测试
  - 测试基本构建功能
  - 测试依赖自动安装
  - 测试输出目录
  - 测试构建失败情况
  - _需求：4.1, 4.2, 4.3_

- [x] 4.3 实现 H5 前端 Docker 镜像构建 recipe
  - 实现 build h5 ENV recipe
  - 自动调用 service-tag h5 更新版本
  - 根据环境设置 VITE_API_URL 构建参数
  - 使用格式 {git-version}-{env}-{service-tag} 作为标签
  - 使用项目根目录作为构建上下文
  - 输出镜像完整名称和标签
  - _需求：5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

- [x] 4.4 为 H5 前端 Docker 镜像构建编写属性测试
  - **属性 4：Docker 镜像标签格式一致性**
  - **验证：需求 5.5**
  - **属性 10：API URL 环境映射正确性**
  - **验证：需求 5.4**
  - 测试镜像标签格式正确性
  - 测试 API URL 环境映射
  - _需求：5.4, 5.5_

- [x] 5. 实现 Admin 后台构建功能
  - 实现本地构建
  - 实现 Docker 镜像构建
  - 集成版本管理和 API URL 配置
  - _需求：6, 7_

- [x] 5.1 实现 Admin 后台本地构建 recipe
  - 实现 build-admin-local recipe
  - 使用 yarn workspace admin build
  - 确保依赖已安装
  - 输出到 services/admin/dist
  - 显示构建完成消息
  - 添加错误处理
  - _需求：6.1, 6.2, 6.3, 6.4, 6.5_

- [x] 5.2 为 Admin 后台本地构建编写单元测试
  - 测试基本构建功能
  - 测试依赖自动安装
  - 测试输出目录
  - 测试构建失败情况
  - _需求：6.1, 6.2, 6.3_

- [x] 5.3 实现 Admin 后台 Docker 镜像构建 recipe
  - 实现 build admin ENV recipe
  - 自动调用 service-tag admin 更新版本
  - 根据环境设置 VITE_API_URL 构建参数
  - 使用格式 {git-version}-{env}-{service-tag} 作为标签
  - 使用项目根目录作为构建上下文
  - 输出镜像完整名称和标签
  - _需求：7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

- [x] 5.4 为 Admin 后台 Docker 镜像构建编写属性测试
  - **属性 4：Docker 镜像标签格式一致性**
  - **验证：需求 7.5**
  - **属性 10：API URL 环境映射正确性**
  - **验证：需求 7.4**
  - 测试镜像标签格式正确性
  - 测试 API URL 环境映射
  - _需求：7.4, 7.5_

- [x] 6. 检查点 - 确保所有核心构建功能正常工作
  - 确保所有测试通过，询问用户是否有问题

- [x] 7. 实现批量构建功能
  - 实现批量本地构建
  - 实现批量镜像构建
  - _需求：8, 9_

- [x] 7.1 实现批量本地构建 recipe
  - 实现 build-all-local recipe
  - 依次调用 build-api-local、build-h5-local、build-admin-local
  - 在每个服务构建前显示服务名称
  - 任何服务构建失败时立即停止
  - 所有服务构建成功时显示总体成功消息
  - _需求：8.1, 8.2, 8.3, 8.4_

- [x] 7.2 实现批量镜像构建 recipe
  - 实现 build-all ENV recipe
  - 依次调用 build api ENV、build h5 ENV、build admin ENV
  - 在每个服务构建前显示服务名称
  - 任何服务构建失败时立即停止
  - 所有服务构建成功时显示所有镜像信息
  - _需求：9.1, 9.2, 9.3, 9.4, 9.5_

- [x] 7.3 为批量构建编写属性测试
  - **属性 6：构建失败快速失败**
  - **验证：需求 8.3, 9.4**
  - 测试任何服务失败时立即停止
  - 测试返回非零退出码
  - _需求：8.3, 9.4_

- [x] 8. 实现辅助功能
  - 实现参数验证
  - 实现依赖检查
  - 实现清理功能
  - _需求：18, 19_

- [x] 8.1 实现参数验证 recipes
  - 实现 _validate-env ENV recipe
  - 实现 _validate-service SERVICE recipe
  - 验证环境参数（test/uat/prod）
  - 验证服务参数（api/h5/admin）
  - 显示清晰的错误消息
  - _需求：错误处理_

- [x] 8.2 实现依赖检查 recipes
  - 实现 _check-tool TOOL recipe
  - 检查 docker、git、jq、yarn、go 等工具
  - 显示清晰的错误消息和安装建议
  - _需求：错误处理_

- [x] 8.3 实现清理功能 recipe
  - 实现 clean recipe
  - 删除 debug/bin 目录
  - 删除 services/h5/dist 目录
  - 删除 services/admin/dist 目录
  - 删除 .tags 目录
  - 显示将要删除的目录
  - _需求：18.1, 18.2, 18.3, 18.4, 18.5_

- [x] 8.4 实现依赖安装 recipe
  - 实现 install recipe
  - 检查必要工具是否已安装
  - 使用 yarn install 安装前端依赖
  - 使用 go mod download 下载 Go 依赖
  - 显示安装完成消息
  - _需求：19.1, 19.2, 19.3, 19.4, 19.5_


- [x] 9. 实现开发环境管理
  - 实现开发服务器启动
  - 实现 Docker Compose 管理
  - _需求：10, 11_

- [x] 9.1 实现 Go API 开发服务器 recipe
  - 实现 dev-api recipe
  - 使用 go run cmd/api/main.go 启动
  - 从环境变量或默认值读取配置
  - 显示服务访问地址
  - _需求：10.1, 10.4, 10.5_

- [x] 9.2 实现前端开发服务器 recipes
  - 实现 dev-h5 recipe
  - 实现 dev-admin recipe
  - 使用 yarn dev 启动
  - 显示服务访问地址
  - _需求：10.2, 10.3, 10.5_

- [x] 9.3 实现 Docker Compose 管理 recipes
  - 实现 up-local recipe
  - 实现 down-local recipe
  - 使用 deployments/local/docker-compose.yml
  - 显示服务状态和访问地址
  - 支持重新构建镜像参数
  - _需求：11.1, 11.2, 11.3, 11.4, 11.5_

- [ ] 10. 实现镜像推送功能
  - 实现单个服务推送
  - 实现批量推送
  - 实现远程镜像检查
  - _需求：14_

- [ ] 10.1 实现单个服务镜像推送 recipe
  - 实现 push SERVICE ENV recipe
  - 检查本地镜像是否存在
  - 检查远程镜像是否已存在（避免重复推送）
  - 推送镜像到远程仓库
  - 显示镜像完整地址
  - _需求：14.1, 14.2, 14.3, 14.5, 14.6, 14.7_

- [ ] 10.2 实现批量镜像推送 recipe
  - 实现 push-all ENV recipe
  - 依次推送 api、h5、admin 镜像
  - 显示推送进度
  - _需求：14.4_

- [ ] 11. 实现 Kubernetes 部署功能
  - 实现 Helm 部署
  - 实现部署状态查看
  - 实现日志查看
  - _需求：12, 17_

- [ ] 11.1 实现 Helm 部署 recipe
  - 实现 deploy ENV recipe
  - 验证 Helm Chart 配置
  - 使用环境对应的 values 文件
  - 执行 helm upgrade --install
  - 显示部署状态和访问地址
  - 支持指定要部署的服务参数
  - _需求：12.1, 12.2, 12.3, 12.4, 12.5, 12.6_

- [ ] 11.2 实现部署状态查看 recipe
  - 实现 status ENV recipe
  - 使用 kubectl get pods 查看 Pod 状态
  - 显示服务访问地址
  - _需求：12.5_

- [ ] 11.3 实现日志查看 recipes
  - 实现 logs-api ENV recipe
  - 实现 logs-h5 ENV recipe
  - 实现 logs-admin ENV recipe
  - 支持指定日志行数参数
  - 支持实时跟踪日志（-f 参数）
  - 使用 kubectl logs 获取日志
  - _需求：17.1, 17.2, 17.3, 17.4, 17.5, 17.6_

- [ ] 12. 实现 Helm 调试功能
  - 实现 Helm lint
  - 实现 Helm template
  - 实现 Helm diff
  - _需求：20_

- [ ] 12.1 实现 Helm 调试 recipes
  - 实现 helm-lint ENV recipe
  - 实现 helm-template ENV recipe
  - 实现 helm-diff ENV recipe
  - 使用环境对应的 values 文件
  - 高亮显示错误和警告
  - _需求：20.1, 20.2, 20.3, 20.4, 20.5_

- [ ] 13. 实现一键发布流程
  - 实现完整的发布流程
  - 集成所有步骤
  - _需求：15_

- [ ] 13.1 实现一键发布 recipe
  - 实现 release ENV recipe
  - 依次执行：更新服务 tag、构建镜像、推送镜像、部署到 K8s
  - 在每个步骤前显示正在执行的操作
  - 任何步骤失败时立即停止
  - 显示发布摘要（版本号、镜像标签、部署环境）
  - 自动提交 .service-tags.json 的变更到 Git
  - _需求：15.1, 15.2, 15.3, 15.4, 15.5, 15.6_

- [ ] 14. 实现 GitHub Actions 集成
  - 创建 CI/CD 工作流
  - 实现自动发布
  - _需求：15.1_

- [ ] 14.1 创建 GitHub Actions 工作流文件
  - 创建 .github/workflows/release.yml
  - 配置在 Git tag 推送时触发（v*.*.*）
  - 安装必要的依赖（jq、just）
  - 对所有服务执行构建
  - 提交 .service-tags.json 的变更
  - 配置 Git 用户为 github-actions
  - _需求：15.1.1, 15.1.2, 15.1.3, 15.1.4, 15.1.5, 15.1.6_

- [ ] 15. 实现数据库迁移管理（可选）
  - 实现迁移执行
  - 实现迁移状态查看
  - _需求：16_

- [ ] 15.1 实现数据库迁移 recipes
  - 实现 migrate-up recipe
  - 实现 migrate-down recipe
  - 实现 migrate-status recipe
  - 支持指定目标环境的数据库连接
  - 显示将要执行的迁移脚本
  - 显示执行结果
  - _需求：16.1, 16.2, 16.3, 16.4, 16.5, 16.6_

- [ ] 16. 最终检查点 - 确保所有功能正常工作
  - 确保所有测试通过，询问用户是否有问题

- [ ] 17. 文档和清理
  - 更新 README.md
  - 添加迁移指南
  - 清理旧的 Makefile（可选）

- [ ] 17.1 更新项目文档
  - 更新 README.md，添加 just 命令使用说明
  - 创建 MIGRATION.md，记录从 Makefile 到 just 的迁移步骤
  - 更新 docs/development.md，替换 make 命令为 just 命令
  - 添加常见问题解答（FAQ）

- [ ] 17.2 清理和归档
  - 将 Makefile 重命名为 Makefile.old（保留备份）
  - 更新 .gitignore，添加 .tags/ 目录
  - 提交所有更改到 Git
  - 创建迁移完成的 Git tag

## 注意事项

- 所有测试任务都是必需的，确保从一开始就有全面的测试覆盖
- 每个任务都引用了具体的需求，便于追溯
- 检查点任务确保增量验证
- 属性测试验证通用正确性属性
- 单元测试验证特定示例和边缘情况
