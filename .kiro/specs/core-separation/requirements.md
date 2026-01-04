# 需求文档：Core 代码分离重构

## 简介

当前项目采用 monorepo 结构，其中 h5 和 admin 两个前端服务共享一个 core 包（@yuni-ai/core）。随着项目发展，两个服务的需求逐渐分化，共享代码带来了不必要的耦合和维护复杂性。本次重构将把 core 包中的代码分别移动到 h5 和 admin 各自的目录中，让两个服务完全独立，只保留各自需要的代码部分。

## 术语表

- **Core_Package**: 当前的共享 TypeScript 核心包，位于 core/ 目录
- **H5_Service**: 用户前端服务，位于 services/h5/ 目录
- **Admin_Service**: 管理后台服务，位于 services/admin/ 目录
- **API_Client**: API 客户端代码，用于与后端服务通信
- **Type_Definitions**: TypeScript 类型定义文件
- **Service_Layer**: 业务逻辑服务层代码
- **Configuration**: 配置相关代码
- **Dependency_Analysis**: 依赖关系分析，确定哪些代码被哪个服务使用

## 需求

### 需求 1：分析 Core 包的使用情况

**用户故事：** 作为开发者，我希望了解 core 包中的每个模块被 h5 和 admin 如何使用，以便我能够准确地分离代码。

#### 验收标准

1. THE System SHALL 分析 h5 服务中所有对 @yuni-ai/core 的导入语句
2. THE System SHALL 分析 admin 服务中所有对 @yuni-ai/core 的导入语句
3. THE System SHALL 识别只被 h5 使用的 core 模块
4. THE System SHALL 识别只被 admin 使用的 core 模块
5. THE System SHALL 识别被两个服务共同使用的 core 模块
6. THE System SHALL 生成使用情况报告，列出每个模块的使用者

### 需求 2：将 H5 专用代码移动到 H5 服务

**用户故事：** 作为开发者，我希望将只被 h5 使用的 core 代码移动到 h5 服务内部，以便 h5 服务拥有完全独立的代码库。

#### 验收标准

1. WHEN 识别出只被 h5 使用的模块时，THE System SHALL 将这些模块复制到 services/h5/src/ 目录
2. THE System SHALL 保持原有的目录结构（如 api/、services/ 等）
3. THE System SHALL 更新 h5 服务中的导入语句，从 @yuni-ai/core 改为相对路径导入
4. THE System SHALL 确保移动后的代码在 h5 服务中正常工作
5. THE System SHALL 移除 h5 服务对 @yuni-ai/core 包的依赖

### 需求 3：将 Admin 专用代码移动到 Admin 服务

**用户故事：** 作为开发者，我希望将只被 admin 使用的 core 代码移动到 admin 服务内部，以便 admin 服务拥有完全独立的代码库。

#### 验收标准

1. WHEN 识别出只被 admin 使用的模块时，THE System SHALL 将这些模块复制到 services/admin/src/ 目录
2. THE System SHALL 保持原有的目录结构（如 api/、services/ 等）
3. THE System SHALL 更新 admin 服务中的导入语句，从 @yuni-ai/core 改为相对路径导入
4. THE System SHALL 确保移动后的代码在 admin 服务中正常工作
5. THE System SHALL 移除 admin 服务对 @yuni-ai/core 包的依赖

### 需求 4：处理共享代码的重复

**用户故事：** 作为开发者，我希望将被两个服务共同使用的代码分别复制到两个服务中，以便两个服务完全独立，不再有任何共享依赖。

#### 验收标准

1. WHEN 识别出被两个服务共同使用的模块时，THE System SHALL 将这些模块分别复制到 services/h5/src/ 和 services/admin/src/ 目录
2. THE System SHALL 在两个服务中分别更新导入语句
3. THE System SHALL 确保复制的代码在两个服务中都能正常工作
4. THE System SHALL 接受代码重复，优先考虑服务独立性
5. THE System SHALL 在复制的代码中添加注释，说明这是从 core 包迁移而来

### 需求 5：更新构建配置

**用户故事：** 作为开发者，我希望更新构建配置以反映新的代码结构，以便构建系统能够正确处理重构后的代码。

#### 验收标准

1. THE System SHALL 更新 services/h5/package.json，移除对 @yuni-ai/core 的依赖
2. THE System SHALL 更新 services/admin/package.json，移除对 @yuni-ai/core 的依赖
3. THE System SHALL 更新 TypeScript 配置文件，确保类型检查正常工作
4. THE System SHALL 更新 Vite 配置文件（如果需要），确保构建正常工作
5. THE System SHALL 验证两个服务都能独立构建成功

### 需求 6：清理 Core 包

**用户故事：** 作为开发者，我希望在代码迁移完成后清理不再需要的 core 包，以便简化项目结构。

#### 验收标准

1. WHEN 所有代码都已迁移到各自服务时，THE System SHALL 删除 core/ 目录
2. THE System SHALL 更新根目录的 package.json（如果有 workspace 配置）
3. THE System SHALL 更新 .gitignore 文件（如果有 core 相关配置）
4. THE System SHALL 更新项目文档，反映新的代码结构
5. THE System SHALL 确保删除 core 包后，两个服务仍能正常工作

### 需求 7：验证重构结果

**用户故事：** 作为开发者，我希望验证重构后的代码能够正常工作，以便确保重构没有引入任何问题。

#### 验收标准

1. THE System SHALL 验证 h5 服务能够独立构建成功
2. THE System SHALL 验证 admin 服务能够独立构建成功
3. THE System SHALL 验证 h5 服务的所有功能正常工作
4. THE System SHALL 验证 admin 服务的所有功能正常工作
5. THE System SHALL 确保没有任何对 @yuni-ai/core 的残留引用
6. THE System SHALL 运行现有的测试套件（如果存在），确保所有测试通过

### 需求 8：更新开发工具配置

**用户故事：** 作为开发者，我希望更新开发工具配置以适应新的代码结构，以便开发体验保持一致。

#### 验收标准

1. THE System SHALL 更新 justfile 中的构建命令，确保能够正确构建重构后的服务
2. THE System SHALL 更新 Docker 构建配置，确保容器化构建正常工作
3. THE System SHALL 更新 IDE 配置文件（如 .vscode/settings.json），确保代码提示和导航正常
4. THE System SHALL 更新 ESLint 和 Prettier 配置（如果存在），确保代码格式化正常
5. THE System SHALL 验证开发服务器能够正常启动

### 需求 9：创建迁移文档

**用户故事：** 作为开发者，我希望有详细的迁移文档记录这次重构的过程和结果，以便团队成员了解变更内容。

#### 验收标准

1. THE System SHALL 创建迁移文档，记录重构的原因和目标
2. THE System SHALL 记录代码迁移的详细过程和决策
3. THE System SHALL 记录新的代码结构和组织方式
4. THE System SHALL 记录开发者需要了解的变更点
5. THE System SHALL 提供故障排除指南，帮助解决可能出现的问题