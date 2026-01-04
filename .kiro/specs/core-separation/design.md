# 设计文档：Core 代码分离重构

## 概述

本设计文档描述了如何将共享的 core 包（@yuni-ai/core）拆分到 h5 和 admin 两个独立服务中。通过分析当前的代码使用情况，我们将采用代码复制的策略，让两个服务完全独立，消除共享依赖。

设计的核心原则是优先考虑服务独立性而非代码复用。虽然这会导致一定程度的代码重复，但能够让两个服务在未来独立演进，降低耦合度。

## 架构

### 当前架构

```
┌─────────────────────────────────────────┐
│              Core Package               │
│  - types.ts (共享类型定义)                │
│  - config.ts (API 配置)                 │
│  - api/ (API 客户端)                     │
│  - services/ (业务服务)                  │
└──────────────┬──────────────────────────┘
               │ 依赖
    ┌──────────┴──────────┐
    │                     │
┌───▼────┐           ┌────▼───┐
│   H5   │           │ Admin  │
│ Service│           │Service │
└────────┘           └────────┘
```

### 目标架构

```
┌─────────────────┐           ┌─────────────────┐
│   H5 Service    │           │  Admin Service  │
│  - types.ts     │           │  - types.ts     │
│  - config.ts    │           │  - config.ts    │
│  - api/         │           │  - api/         │
│  - services/    │           │  - services/    │
└─────────────────┘           └─────────────────┘
```

### 迁移策略

采用**完全复制策略**：
1. 分析每个模块的使用情况
2. 将被使用的模块复制到对应服务
3. 对于共同使用的模块，分别复制到两个服务
4. 更新导入路径为相对路径
5. 删除原 core 包

## 组件和接口

### 1. 依赖分析组件

**功能：** 分析 core 包中每个模块的使用情况

**输入：**
- core/src/ 目录下的所有模块
- services/h5/ 和 services/admin/ 中的所有 TypeScript 文件

**输出：**
- 使用情况报告（JSON 格式）
- 每个模块的使用者列表

**分析逻辑：**
```typescript
interface ModuleUsage {
  modulePath: string;           // 模块路径（相对于 core/src）
  usedByH5: boolean;           // 是否被 H5 使用
  usedByAdmin: boolean;        // 是否被 Admin 使用
  h5ImportPaths: string[];     // H5 中的导入文件路径
  adminImportPaths: string[];  // Admin 中的导入文件路径
  exportedItems: string[];     // 导出的项目列表
}

interface UsageReport {
  modules: ModuleUsage[];
  h5OnlyModules: string[];     // 只被 H5 使用的模块
  adminOnlyModules: string[];  // 只被 Admin 使用的模块
  sharedModules: string[];     // 被两者共同使用的模块
  unusedModules: string[];     // 未被使用的模块
}
```

### 2. 代码迁移组件

**功能：** 将 core 模块复制到目标服务并更新导入路径

**迁移规则：**
- H5 专用模块 → `services/h5/src/`
- Admin 专用模块 → `services/admin/src/`
- 共享模块 → 分别复制到两个服务

**目录映射：**
```
core/src/types.ts          → services/h5/src/types.ts
                           → services/admin/src/types.ts

core/src/config.ts         → services/h5/src/config.ts
                           → services/admin/src/config.ts

core/src/api/client.ts     → services/h5/src/api/client.ts
                           → services/admin/src/api/client.ts

core/src/api/cBooksApi.ts  → services/h5/src/api/cBooksApi.ts
core/src/api/booksApi.ts   → services/admin/src/api/booksApi.ts
```

### 3. 导入路径更新组件

**功能：** 更新服务中的导入语句，从 @yuni-ai/core 改为相对路径

**更新规则：**
```typescript
// 更新前
import { Book, getPublishedBooks } from '@yuni-ai/core';

// 更新后
import { Book } from '../types';
import { getPublishedBooks } from '../api/cBooksApi';
```

**路径计算逻辑：**
- 分析导入的具体项目
- 根据项目来源确定目标文件路径
- 计算相对路径
- 更新导入语句

### 4. 构建配置更新组件

**功能：** 更新 package.json 和构建配置

**更新内容：**
- 移除对 @yuni-ai/core 的依赖
- 更新 TypeScript 配置（如果需要）
- 更新 Vite 配置（如果需要）

## 数据模型

### 当前 Core 包模块分析

基于代码分析，当前 core 包的使用情况如下：

#### H5 服务使用的模块：
```typescript
// 类型定义
import { Book, Page } from '@yuni-ai/core';

// 配置
import { getApiBaseUrl } from '@yuni-ai/core';

// API 客户端
import { apiClient, setAccessToken } from '@yuni-ai/core';

// C 端 API
import { 
  getPublishedBooks, 
  getPublishedBook, 
  getPublishedBookContent, 
  fetchPagesFromSlots 
} from '@yuni-ai/core';

// 收藏服务
import { favoriteService } from '@yuni-ai/core';

// 收藏 API
import { getFavorites, removeFavorite } from '@yuni-ai/core';

// 反馈 API
import { submitFeedback, getFeedbackHistory, FeedbackRecord } from '@yuni-ai/core';
```

#### Admin 服务使用的模块：
```typescript
// 类型定义
import { 
  Book, 
  ApiClient, 
  GenerationMetadata, 
  CharacterRef,
  Tag,
  // ... 其他类型
} from '@yuni-ai/core';

// 配置
import { getApiBaseUrl } from '@yuni-ai/core';

// API 客户端
import { ApiClient, setAccessToken } from '@yuni-ai/core';

// 管理端 API
import { 
  exportBooks, 
  exportBook, 
  importBooks,
  listTags,
  createTag,
  updateTag,
  deleteTag,
  // ... 其他管理 API
} from '@yuni-ai/core';
```

#### 共享模块：
- `types.ts` - 被两个服务广泛使用
- `config.ts` - 被两个服务使用
- `api/client.ts` - 被两个服务使用

#### 服务专用模块：
- **H5 专用：**
  - `api/cBooksApi.ts` - C 端绘本 API
  - `api/favoritesApi.ts` - 收藏 API
  - `api/feedbackApi.ts` - 反馈 API
  - `services/favoriteService.ts` - 收藏服务

- **Admin 专用：**
  - `api/booksApi.ts` - 管理端绘本 API
  - `api/batchTasksApi.ts` - 批任务 API
  - `api/charactersApi.ts` - 角色 API
  - `api/tagsApi.ts` - 标签 API
  - `api/tasksApi.ts` - 任务 API
  - `api/exportApi.ts` - 导出 API
  - `api/cAuthApi.ts` - 认证 API

### 迁移映射表

```typescript
interface MigrationMapping {
  // 共享模块（复制到两个服务）
  shared: {
    'types.ts': ['services/h5/src/types.ts', 'services/admin/src/types.ts'],
    'config.ts': ['services/h5/src/config.ts', 'services/admin/src/config.ts'],
    'api/client.ts': ['services/h5/src/api/client.ts', 'services/admin/src/api/client.ts'],
  },
  
  // H5 专用模块
  h5Only: {
    'api/cBooksApi.ts': 'services/h5/src/api/cBooksApi.ts',
    'api/favoritesApi.ts': 'services/h5/src/api/favoritesApi.ts',
    'api/feedbackApi.ts': 'services/h5/src/api/feedbackApi.ts',
    'services/favoriteService.ts': 'services/h5/src/services/favoriteService.ts',
  },
  
  // Admin 专用模块
  adminOnly: {
    'api/booksApi.ts': 'services/admin/src/api/booksApi.ts',
    'api/batchTasksApi.ts': 'services/admin/src/api/batchTasksApi.ts',
    'api/charactersApi.ts': 'services/admin/src/api/charactersApi.ts',
    'api/tagsApi.ts': 'services/admin/src/api/tagsApi.ts',
    'api/tasksApi.ts': 'services/admin/src/api/tasksApi.ts',
    'api/exportApi.ts': 'services/admin/src/api/exportApi.ts',
    'api/cAuthApi.ts': 'services/admin/src/api/cAuthApi.ts',
  }
}
```

## 正确性属性

*正确性属性是关于系统行为的形式化陈述，应该在所有有效执行中保持为真。这些属性作为人类可读规范和机器可验证正确性保证之间的桥梁。*

### 属性 1：模块使用分析准确性

*对于任何*给定的代码库结构，依赖分析系统应该准确识别每个 core 模块被哪些服务使用，并且分析结果应该与实际的导入语句完全一致。

**验证：需求 1.1, 1.2, 1.3, 1.4, 1.5**

### 属性 2：文件复制完整性

*对于任何*需要迁移的模块，复制操作应该确保目标文件与源文件内容完全一致，并且保持原有的目录结构。

**验证：需求 2.1, 2.2, 3.1, 3.2, 4.1**

### 属性 3：导入路径替换正确性

*对于任何*包含 @yuni-ai/core 导入的文件，路径替换操作应该将所有导入语句正确转换为相对路径，并且新路径能够正确解析到存在的文件。

**验证：需求 2.3, 3.3, 4.2**

### 属性 4：依赖配置更新一致性

*对于任何*服务的 package.json 文件，更新操作应该完全移除对 @yuni-ai/core 的依赖，并且不影响其他依赖项。

**验证：需求 2.5, 3.5, 5.1, 5.2**

### 属性 5：构建成功性

*对于任何*迁移后的服务，执行构建命令应该成功完成，返回零退出码，并且不产生任何编译错误或模块解析错误。

**验证：需求 5.5, 7.1, 7.2**

### 属性 6：残留引用清理完整性

*对于任何*迁移完成的项目，全局搜索应该找不到任何对 @yuni-ai/core 的残留引用，包括导入语句、配置文件和文档。

**验证：需求 7.5**

### 属性 7：文件系统状态一致性

*对于任何*完成的迁移操作，文件系统应该满足：所有需要的文件都存在于正确位置，原 core 目录被完全删除，没有临时文件残留。

**验证：需求 6.1**

### 属性 8：开发工具配置兼容性

*对于任何*迁移后的服务，所有开发工具配置（TypeScript、Vite、ESLint 等）应该正确工作，开发服务器能够正常启动。

**验证：需求 8.1, 8.2, 8.3, 8.4, 8.5**

## 错误处理

### 1. 文件操作错误

**场景：** 文件复制、删除、修改过程中的错误

**处理策略：**
- 在操作前检查文件/目录是否存在
- 在操作前检查权限
- 使用原子操作（先写临时文件，再重命名）
- 提供详细的错误信息和恢复建议

**实现：**
```typescript
async function copyFileWithErrorHandling(src: string, dest: string) {
  try {
    // 检查源文件是否存在
    if (!await fileExists(src)) {
      throw new Error(`源文件不存在: ${src}`);
    }
    
    // 确保目标目录存在
    await ensureDir(path.dirname(dest));
    
    // 复制文件
    await copyFile(src, dest);
    
  } catch (error) {
    throw new Error(`复制文件失败 ${src} -> ${dest}: ${error.message}`);
  }
}
```

### 2. 导入路径解析错误

**场景：** 更新导入路径时计算错误或目标文件不存在

**处理策略：**
- 在更新导入路径前验证目标文件存在
- 提供路径计算的详细日志
- 支持回滚机制

**实现：**
```typescript
function updateImportPath(filePath: string, oldImport: string, newImport: string) {
  // 验证新的导入路径是否有效
  const resolvedPath = resolveImportPath(filePath, newImport);
  if (!fileExists(resolvedPath)) {
    throw new Error(`导入路径解析失败: ${newImport} (从 ${filePath})`);
  }
  
  // 更新文件内容
  updateFileContent(filePath, content => 
    content.replace(oldImport, newImport)
  );
}
```

### 3. 构建失败错误

**场景：** 迁移后服务无法构建

**处理策略：**
- 在每个迁移步骤后进行构建验证
- 提供详细的构建错误信息
- 支持部分回滚

**实现：**
```typescript
async function validateBuild(servicePath: string) {
  try {
    const result = await execCommand('npm run build', { cwd: servicePath });
    if (result.exitCode !== 0) {
      throw new Error(`构建失败: ${result.stderr}`);
    }
  } catch (error) {
    throw new Error(`构建验证失败: ${error.message}`);
  }
}
```

### 4. 依赖冲突错误

**场景：** 移除 core 依赖后出现未解析的依赖

**处理策略：**
- 在移除依赖前检查是否还有引用
- 提供依赖检查工具
- 支持手动解决冲突

### 5. 回滚机制

**场景：** 迁移过程中出现不可恢复的错误

**处理策略：**
- 在开始迁移前创建完整备份
- 记录每个操作步骤
- 支持逐步回滚

**实现：**
```typescript
class MigrationTransaction {
  private operations: Operation[] = [];
  
  async execute(operation: Operation) {
    // 记录操作用于回滚
    this.operations.push(operation);
    await operation.execute();
  }
  
  async rollback() {
    // 逆序执行回滚操作
    for (const op of this.operations.reverse()) {
      await op.rollback();
    }
  }
}
```

## 测试策略

### 测试方法

本项目采用双重测试方法：

1. **单元测试**：验证特定示例、边缘情况和错误条件
2. **属性测试**：验证通用属性在所有输入下都成立

两种测试方法是互补的，共同提供全面的测试覆盖。

### 单元测试

单元测试专注于：
- 特定的迁移场景
- 边缘情况和错误条件
- 文件操作的正确性

**测试框架：** Jest + TypeScript

**测试范围：**

1. **依赖分析测试**
   - 测试模块使用情况分析的准确性
   - 测试导入语句解析的正确性
   - 测试使用报告生成的完整性

2. **文件操作测试**
   - 测试文件复制的正确性
   - 测试目录创建的正确性
   - 测试文件删除的安全性

3. **导入路径更新测试**
   - 测试路径计算的准确性
   - 测试导入语句替换的正确性
   - 测试相对路径解析的正确性

**示例测试用例：**

```typescript
describe('依赖分析', () => {
  test('应该正确识别 H5 专用模块', () => {
    const usage = analyzeModuleUsage('core/src', ['services/h5', 'services/admin']);
    expect(usage.h5OnlyModules).toContain('api/cBooksApi.ts');
    expect(usage.h5OnlyModules).toContain('api/favoritesApi.ts');
  });

  test('应该正确识别共享模块', () => {
    const usage = analyzeModuleUsage('core/src', ['services/h5', 'services/admin']);
    expect(usage.sharedModules).toContain('types.ts');
    expect(usage.sharedModules).toContain('config.ts');
  });
});

describe('文件迁移', () => {
  test('应该正确复制文件到目标位置', async () => {
    await migrateModule('core/src/types.ts', 'services/h5/src/types.ts');
    expect(await fileExists('services/h5/src/types.ts')).toBe(true);
    
    const originalContent = await readFile('core/src/types.ts');
    const copiedContent = await readFile('services/h5/src/types.ts');
    expect(copiedContent).toBe(originalContent);
  });
});
```

### 属性测试

属性测试专注于：
- 通用的迁移属性
- 大规模的文件操作验证
- 系统级的一致性检查

**测试框架：** 自定义属性测试框架

**测试配置：**
- 每个属性测试至少运行 100 次迭代
- 每个测试必须引用其设计文档中的属性
- 标签格式：**Feature: core-separation, Property {number}: {property_text}**

**属性测试实现：**

```typescript
// 属性 1：代码迁移完整性
// Feature: core-separation, Property 1: 代码迁移完整性
test('迁移后的模块内容应该与原模块完全一致', async () => {
  for (let i = 0; i < 100; i++) {
    // 随机选择一个模块进行迁移测试
    const module = selectRandomModule();
    const targetPath = generateTargetPath(module);
    
    await migrateModule(module.path, targetPath);
    
    const originalContent = await readFile(module.path);
    const migratedContent = await readFile(targetPath);
    
    expect(migratedContent).toBe(originalContent);
  }
});

// 属性 3：构建成功性
// Feature: core-separation, Property 3: 构建成功性
test('迁移后的服务应该能够成功构建', async () => {
  const services = ['services/h5', 'services/admin'];
  
  for (const service of services) {
    for (let i = 0; i < 50; i++) {
      // 执行完整迁移
      await performMigration(service);
      
      // 验证构建成功
      const buildResult = await runBuild(service);
      expect(buildResult.exitCode).toBe(0);
      expect(buildResult.stderr).toBe('');
    }
  }
});
```

### 集成测试

**测试范围：**
- 完整的迁移流程
- 服务间的独立性验证
- 开发工具的兼容性

**测试环境：**
- 干净的项目副本
- 隔离的文件系统环境
- 完整的开发工具链

### 测试执行

**本地执行：**
```bash
# 运行所有测试
npm test

# 运行单元测试
npm run test:unit

# 运行属性测试
npm run test:property

# 运行集成测试
npm run test:integration
```

**CI/CD 执行：**
- PR 触发：运行快速测试（单元测试 + 关键属性测试）
- 主分支合并：运行完整测试套件
- 定时执行：每日运行完整测试套件

### 测试覆盖目标

- **代码覆盖率**：> 90%
- **关键路径覆盖率**：100%（文件操作、导入更新、构建验证）
- **属性测试覆盖率**：所有正确性属性都有对应的测试