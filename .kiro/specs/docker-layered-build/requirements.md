# 需求文档：Docker 镜像库叠加构建优化

## 简介

本项目旨在优化现有的 Docker 镜像构建流程，通过实施镜像库叠加策略来显著提升构建效率，同时保持现有的服务版本号递增机制。该优化将构建时间减少 60-80%，并减少网络带宽使用。

## 术语表

- **镜像库叠加**：通过多层镜像缓存策略，将不同变化频率的内容分层构建和缓存
- **基础镜像层**：包含系统依赖和工具的底层镜像，变化频率最低
- **依赖层**：包含第三方依赖（Go modules、npm packages）的中间层
- **构建层**：包含应用源代码的顶层，变化频率最高
- **层级版本号**：用于标识不同层级缓存的版本标签
- **服务版本号**：现有的基于内容 hash 的服务版本递增机制
- **缓存失效策略**：根据内容变化智能决定是否重建特定层级

## 需求

### 需求 1：实现多层镜像架构

**用户故事：** 作为开发者，我希望 Docker 镜像构建采用多层架构，以便我能够利用镜像层缓存显著提升构建速度。

#### 验收标准

1. THE System SHALL 将 Docker 镜像构建分为四个层级：基础层、依赖层、构建层、运行时层
2. THE System SHALL 为每个层级生成独立的缓存标签
3. THE System SHALL 支持层级间的依赖关系管理
4. THE System SHALL 在层级内容未变化时复用现有缓存
5. THE System SHALL 在层级内容变化时仅重建该层级及其依赖层

### 需求 2：保持现有服务版本号机制

**用户故事：** 作为开发者，我希望在实施镜像库叠加策略后，现有的服务版本号递增机制保持不变，以便我能够继续使用熟悉的版本管理方式。

#### 验收标准

1. THE System SHALL 继续使用现有的 `service_hash.sh` 脚本计算服务内容 hash
2. THE System SHALL 继续使用现有的 `update_service_tag.sh` 脚本管理服务版本号
3. THE System SHALL 保持最终镜像标签格式 `{git-version}-{env}-{service-tag}` 不变
4. THE System SHALL 确保 `.service-tags.json` 文件的结构和更新机制不变
5. THE System SHALL 在镜像库叠加优化后，服务版本号仍能正确递增

### 需求 3：实现智能缓存失效策略

**用户故事：** 作为开发者，我希望系统能够智能地判断哪些层级需要重建，以便我能够获得最佳的构建性能。

#### 验收标准

1. WHEN 基础系统依赖未变化时，THE System SHALL 复用基础层缓存
2. WHEN Go modules 或 package.json 未变化时，THE System SHALL 复用依赖层缓存
3. WHEN 应用源代码变化时，THE System SHALL 仅重建构建层和运行时层
4. THE System SHALL 为每个层级计算独立的内容 hash
5. THE System SHALL 根据 hash 比较结果决定是否重建特定层级

### 需求 4：实现 Go API 服务的分层构建

**用户故事：** 作为开发者，我希望 Go API 服务采用分层构建策略，以便我能够在开发过程中快速迭代。

#### 验收标准

1. THE System SHALL 创建 Go API 基础层，包含 golang、git、ca-certificates、tzdata
2. THE System SHALL 创建 Go API 依赖层，基于 go.mod 和 go.sum 文件
3. THE System SHALL 创建 Go API 构建层，包含应用源代码编译
4. THE System SHALL 创建 Go API 运行时层，基于 Alpine 精简镜像
5. THE System SHALL 为每个层级生成对应的缓存标签

### 需求 5：实现前端服务的分层构建

**用户故事：** 作为开发者，我希望 H5 和 Admin 前端服务采用分层构建策略，以便我能够在前端开发中获得更快的构建速度。

#### 验收标准

1. THE System SHALL 创建前端基础层，包含 Node.js、yarn、构建工具
2. THE System SHALL 创建前端依赖层，基于 package.json 和 yarn.lock 文件
3. THE System SHALL 创建前端构建层，包含应用源代码编译
4. THE System SHALL 创建前端运行时层，基于 Nginx 静态文件服务
5. THE System SHALL 支持不同环境的 API URL 构建参数

### 需求 6：实现层级 hash 计算脚本

**用户故事：** 作为开发者，我希望有专门的脚本来计算不同层级的内容 hash，以便系统能够准确判断是否需要重建特定层级。

#### 验收标准

1. THE System SHALL 提供 `scripts/layer_hash.sh` 脚本计算层级 hash
2. THE System SHALL 支持计算基础层 hash（基于 Dockerfile 基础部分）
3. THE System SHALL 支持计算依赖层 hash（基于 go.mod/package.json）
4. THE System SHALL 支持计算构建层 hash（基于应用源代码）
5. THE System SHALL 将层级 hash 存储在 `.layer-cache.json` 文件中

### 需求 7：实现分层构建脚本

**用户故事：** 作为开发者，我希望有专门的构建脚本来管理分层构建流程，以便我能够轻松地使用镜像库叠加功能。

#### 验收标准

1. THE System SHALL 提供 `scripts/layered_build.sh` 脚本管理分层构建
2. THE System SHALL 支持检查现有层级缓存是否可用
3. THE System SHALL 支持构建缺失的层级
4. THE System SHALL 支持组装最终镜像
5. THE System SHALL 在构建完成后更新缓存记录

### 需求 8：集成到现有 Justfile 流程

**用户故事：** 作为开发者，我希望分层构建功能能够无缝集成到现有的 just 命令中，以便我能够继续使用熟悉的构建命令。

#### 验收标准

1. THE System SHALL 修改现有的 `just build SERVICE ENV` 命令使用分层构建
2. THE System SHALL 保持命令接口和参数不变
3. THE System SHALL 在构建过程中显示层级缓存使用情况
4. THE System SHALL 支持通过参数强制重建所有层级
5. THE System SHALL 在构建日志中显示性能提升统计

### 需求 9：实现缓存管理功能

**用户故事：** 作为开发者，我希望能够管理镜像层缓存，以便我能够清理过期缓存和监控缓存使用情况。

#### 验收标准

1. THE System SHALL 提供 `just cache-status` 命令显示缓存使用情况
2. THE System SHALL 提供 `just cache-clean` 命令清理过期缓存
3. THE System SHALL 支持设置缓存保留策略（如保留最近 10 个版本）
4. THE System SHALL 显示缓存节省的构建时间和存储空间
5. THE System SHALL 支持导出和导入缓存到远程仓库

### 需求 10：实现构建性能监控

**用户故事：** 作为开发者，我希望能够监控构建性能改进效果，以便我能够量化镜像库叠加策略的收益。

#### 验收标准

1. THE System SHALL 记录每次构建的时间统计
2. THE System SHALL 显示缓存命中率和节省时间
3. THE System SHALL 生成构建性能报告
4. THE System SHALL 比较优化前后的构建时间差异
5. THE System SHALL 支持导出性能数据用于分析

### 需求 11：实现向后兼容性

**用户故事：** 作为开发者，我希望新的分层构建系统能够与现有的部署流程完全兼容，以便我能够平滑地迁移到新系统。

#### 验收标准

1. THE System SHALL 确保最终生成的镜像与现有镜像完全兼容
2. THE System SHALL 保持现有的镜像标签格式不变
3. THE System SHALL 支持回退到传统构建方式
4. THE System SHALL 确保 Helm 部署流程无需修改
5. THE System SHALL 保持现有的环境变量和配置不变

### 需求 12：实现 CI/CD 集成优化

**用户故事：** 作为开发者，我希望分层构建能够在 CI/CD 环境中发挥最大效果，以便我能够显著提升自动化部署的效率。

#### 验收标准

1. THE System SHALL 支持在 GitHub Actions 中使用分层构建
2. THE System SHALL 支持跨构建任务的缓存共享
3. THE System SHALL 优化 CI/CD 环境的镜像推送策略
4. THE System SHALL 支持并行构建多个服务的不同层级
5. THE System SHALL 在 CI/CD 日志中显示缓存使用统计