# Core 包分离迁移文档

## 迁移概述

本次重构将共享的 `@yuni-ai/core` 包完全分离到 `h5` 和 `admin` 两个独立服务中。通过代码复制的方式,让两个服务完全独立,消除共享依赖,提升服务的独立性和可维护性。

**迁移日期:** 2026-01-03
**迁移原因:** 随着项目发展,h5 和 admin 两个服务的需求逐渐分化,共享代码带来了不必要的耦合和维护复杂性

## 迁移内容

### 迁移的模块

以下模块从 `core/src/` 目录分别复制到两个服务:

- `types.ts` - TypeScript 类型定义
- `config.ts` - API 配置
- `api/client.ts` - API 客户端基础
- `api/cAuthApi.ts` - C端认证API
- `api/cBooksApi.ts` - C端绘本API
- `api/favoritesApi.ts` - 收藏API
- `api/feedbackApi.ts` - 反馈API
- `api/tasksApi.ts` - 任务API
- `api/batchTasksApi.ts` - 批任务API
- `api/charactersApi.ts` - 角色API
- `api/booksApi.ts` - 管理端绘本API
- `api/tagsApi.ts` - 标签API
- `api/exportApi.ts` - 导出API
- `services/favoriteService.ts` - 收藏服务

### 新增文件

每个服务新增了统一的导出文件:

- `services/h5/src/core.ts` - H5服务的统一导出文件
- `services/admin/src/core.ts` - Admin服务的统一导出文件

## 迁移后的代码结构

### H5 服务

```
services/h5/
├── src/
│   ├── core.ts                    # 新增: 统一导出文件
│   ├── types.ts                   # 从 core 迁移
│   ├── config.ts                  # 从 core 迁移
│   ├── api/                       # 从 core 迁移
│   │   ├── client.ts
│   │   ├── cAuthApi.ts
│   │   ├── cBooksApi.ts
│   │   ├── favoritesApi.ts
│   │   ├── feedbackApi.ts
│   │   ├── tasksApi.ts
│   │   ├── batchTasksApi.ts
│   │   ├── charactersApi.ts
│   │   ├── booksApi.ts
│   │   ├── tagsApi.ts
│   │   └── exportApi.ts
│   └── services/
│       └── favoriteService.ts     # 从 core 迁移
```

### Admin 服务

```
services/admin/
├── src/
│   ├── core.ts                    # 新增: 统一导出文件
│   ├── types.ts                   # 从 core 迁移
│   ├── config.ts                  # 从 core 迁移
│   ├── api/                       # 从 core 迁移
│   │   ├── client.ts
│   │   ├── cAuthApi.ts
│   │   ├── cBooksApi.ts
│   │   ├── favoritesApi.ts
│   │   ├── feedbackApi.ts
│   │   ├── tasksApi.ts
│   │   ├── batchTasksApi.ts
│   │   ├── charactersApi.ts
│   │   ├── booksApi.ts
│   │   ├── tagsApi.ts
│   │   └── exportApi.ts
│   └── services/
│       └── favoriteService.ts     # 从 core 迁移
```

## 导入路径变更

### 迁移前

```typescript
import { Book, getPublishedBooks } from '@yuni-ai/core';
```

### 迁移后

**H5 服务 (src/ 根目录下的文件):**
```typescript
import { Book, getPublishedBooks } from './core.ts';
```

**H5 服务 (src/pages/, src/components/ 等子目录下的文件):**
```typescript
import { Book, getPublishedBooks } from '../core.ts';
```

**Admin 服务 (根目录下的文件):**
```typescript
import { Book, getPublishedBooks } from './src/core.ts';
```

## 依赖配置变更

### H5 package.json

**删除:**
```json
{
  "dependencies": {
    "@yuni-ai/core": "0.0.0"  // 删除此依赖
  }
}
```

### Admin package.json

**删除:**
```json
{
  "dependencies": {
    "@yuni-ai/core": "0.0.0"  // 删除此依赖
  }
}
```

## 迁移工具

本次迁移使用了以下自动化工具:

1. **依赖分析工具** (`scripts/analyze-dependencies.ts`)
   - 分析 core 包的使用情况
   - 识别共享模块和专用模块
   - 生成依赖关系报告

2. **模块迁移工具** (`scripts/migrate-core-modules.ts`)
   - 自动复制 core 模块到目标服务
   - 保持原有目录结构
   - 添加迁移注释

3. **导入路径更新工具** (`scripts/update-imports.ts`)
   - 自动更新导入语句
   - 生成统一的导出文件
   - 批量处理多个文件

## 开发者需要了解的变更

### 1. 不再使用 @yuni-ai/core

所有从 `@yuni-ai/core` 的导入都已替换为本地相对路径导入。两个服务现在完全独立,不再有共享的 core 包。

### 2. 代码独立性

H5 和 Admin 服务现在各自拥有完整的代码副本。这意味着:
- 两个服务可以独立演进
- 修改一个服务的代码不会影响另一个服务
- 会产生一定程度的代码重复(这是为了服务独立性所做的权衡)

### 3. 导入方式

所有从 core 迁移的模块都通过统一的 `core.ts` 文件导出:

```typescript
// services/h5/src/core.ts 或 services/admin/src/core.ts
export * from './types';
export * from './config';
export * from './api/client';
// ... 其他导出
```

### 4. 迁移标记

从 core 迁移的文件都包含以下注释:

```typescript
/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T...
 * 原始路径: core/src/...
 */
```

## 验证结果

### 构建验证

✅ H5 服务构建成功
```bash
cd services/h5 && yarn build
# ✓ built in 1.75s
```

✅ Admin 服务构建成功
```bash
cd services/admin && yarn build
# ✓ built in 1.68s
```

### 依赖清理验证

✅ 已确认项目中不再有任何对 `@yuni-ai/core` 的引用
✅ core 目录已被完全删除
✅ 两个服务的 package.json 已移除对 core 的依赖

## 故障排除

### 问题1: 构建时出现模块解析错误

**症状:** `Could not resolve "./core"` 或类似的错误

**解决方案:**
1. 检查导入路径是否正确(需要包含 `.ts` 扩展名)
2. H5 服务:
   - `src/` 根目录文件: `from './core.ts'`
   - 子目录文件: `from '../core.ts'`
3. Admin 服务:
   - 根目录文件: `from './src/core.ts'`

### 问题2: TypeScript 类型错误

**症状:** 类型定义找不到

**解决方案:**
- 确保所有类型都从 `core.ts` 导入
- 检查 `types.ts` 文件是否正确迁移

### 问题3: API 调用失败

**症状:** 运行时 API 调用出现错误

**解决方案:**
- 检查 `config.ts` 中的 API 配置
- 确保 `api/client.ts` 正确配置

## 迁移后的好处

1. **服务独立性**: 两个服务完全独立,可以各自演进
2. **降低耦合**: 不再有共享依赖带来的约束
3. **简化部署**: 不需要管理共享包的版本
4. **清晰边界**: 代码归属明确,易于维护

## 未来考虑

虽然这次迁移导致了代码重复,但这是为了服务独立性所做的有意权衡。如果未来确实需要在两个服务间共享代码,可以考虑:

1. 提取共用的工具函数到独立的 npm 包
2. 使用 monorepo 工具(如 Turborepo)管理多个服务
3. 建立内部的组件库

但目前,保持两个服务的独立性和简单性是优先考虑的。

## 联系方式

如有任何问题或需要进一步的帮助,请联系:
- 查看项目文档: `docs/`
- 检查迁移脚本: `scripts/`
- 查看设计文档: `.kiro/specs/core-separation/`
