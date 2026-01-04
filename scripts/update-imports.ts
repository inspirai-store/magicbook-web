#!/usr/bin/env tsx
/**
 * 导入路径更新工具
 * 将 @yuni-ai/core 导入替换为相对路径导入
 */

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, dirname, relative } from 'path';

interface UpdateResult {
  filePath: string;
  status: 'success' | 'skipped' | 'error';
  error?: string;
}

function getAllFiles(dir: string, extensions: string[] = ['.ts', '.tsx']): string[] {
  const files: string[] = [];

  if (!existsSync(dir)) {
    return files;
  }

  const entries = readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...getAllFiles(fullPath, extensions));
    } else if (entry.isFile() && extensions.some(ext => entry.name.endsWith(ext))) {
      files.push(fullPath);
    }
  }

  return files;
}

function createIndexFile(serviceDir: string): void {
  const indexContent = `// 自动生成的导出文件
// 将所有 core 模块重新导出
export * from './types';
export * from './config';
export * from './api/client';
export * from './api/cAuthApi';
export * from './api/cBooksApi';
export * from './api/favoritesApi';
export * from './api/feedbackApi';
export * from './api/tasksApi';
export * from './api/batchTasksApi';
export * from './api/charactersApi';
export * from './api/booksApi';
export * from './api/tagsApi';
export * from './api/exportApi';
export * from './services/favoriteService';
`;

  writeFileSync(join(serviceDir, 'src', 'core.ts'), indexContent, 'utf-8');
}

function updateImportsInService(serviceDir: string, serviceName: string) {
  console.log(`\n🔄 更新 ${serviceName} 服务的导入路径...\n`);

  // 首先创建 index 文件
  createIndexFile(serviceDir);
  console.log(`✅ 创建 core.ts 导出文件`);

  const srcDir = join(serviceDir, 'src');
  const files = getAllFiles(srcDir);

  let updated = 0;
  let skipped = 0;

  for (const file of files) {
    if (file.endsWith('core.ts')) continue; // 跳过刚创建的文件

    const content = readFileSync(file, 'utf-8');

    if (!content.includes('@yuni-ai/core')) {
      skipped++;
      continue;
    }

    // 替换 @yuni-ai/core 为 ./core
    const updatedContent = content.replace(
      /from\s+['"]@yuni-ai\/core['"]/g,
      "from './core'"
    );

    writeFileSync(file, updatedContent, 'utf-8');
    console.log(`✅ ${relative(serviceDir, file)}`);
    updated++;
  }

  console.log(`\n📊 更新了 ${updated} 个文件,跳过 ${skipped} 个文件`);
}

function main() {
  const projectRoot = process.cwd();
  const h5Dir = join(projectRoot, 'services/h5');
  const adminDir = join(projectRoot, 'services/admin');

  console.log('📦 导入路径更新工具\n');

  // 更新 H5 服务
  updateImportsInService(h5Dir, 'H5');

  // 更新 Admin 服务
  updateImportsInService(adminDir, 'Admin');

  console.log('\n✅ 所有导入路径更新成功!');
}

main();
