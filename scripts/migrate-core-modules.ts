#!/usr/bin/env tsx
/**
 * Core 包模块迁移工具
 * 将 core 包中的模块复制到目标服务
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'fs';
import { join, dirname, relative } from 'path';

interface MigrationLog {
  sourceFile: string;
  targetFile: string;
  status: 'success' | 'skipped' | 'error';
  error?: string;
}

function ensureDir(dir: string) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

function copyFile(source: string, target: string): MigrationLog {
  try {
    ensureDir(dirname(target));

    // 读取源文件
    const content = readFileSync(source, 'utf-8');

    // 添加迁移注释(如果还没有)
    const migrationComment = `/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: ${new Date().toISOString()}
 * 原始路径: ${relative(process.cwd(), source)}
 */
`;

    let finalContent = content;
    if (!content.includes('此文件从 @yuni-ai/core 包迁移而来')) {
      finalContent = migrationComment + content;
    }

    // 写入目标文件
    writeFileSync(target, finalContent, 'utf-8');

    return {
      sourceFile: source,
      targetFile: target,
      status: 'success',
    };
  } catch (error) {
    return {
      sourceFile: source,
      targetFile: target,
      status: 'error',
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function migrateCoreToService(coreDir: string, targetDir: string, service: string): MigrationLog[] {
  const logs: MigrationLog[] = [];

  // 需要迁移的模块列表
  const modules = [
    'src/types.ts',
    'src/config.ts',
    'src/api/client.ts',
    'src/api/cAuthApi.ts',
    'src/api/cBooksApi.ts',
    'src/api/favoritesApi.ts',
    'src/api/feedbackApi.ts',
    'src/api/tasksApi.ts',
    'src/api/batchTasksApi.ts',
    'src/api/charactersApi.ts',
    'src/api/booksApi.ts',
    'src/api/tagsApi.ts',
    'src/api/exportApi.ts',
    'src/services/favoriteService.ts',
  ];

  console.log(`\n🚀 开始迁移到 ${service} 服务...\n`);

  for (const module of modules) {
    const sourcePath = join(coreDir, module);
    const targetPath = join(targetDir, module);

    if (!existsSync(sourcePath)) {
      logs.push({
        sourceFile: sourcePath,
        targetFile: targetPath,
        status: 'skipped',
        error: '源文件不存在',
      });
      continue;
    }

    const log = copyFile(sourcePath, targetPath);
    logs.push(log);

    if (log.status === 'success') {
      console.log(`✅ ${module} -> ${relative(process.cwd(), targetPath)}`);
    } else {
      console.log(`❌ ${module}: ${log.error}`);
    }
  }

  return logs;
}

function main() {
  const projectRoot = process.cwd();
  const coreDir = join(projectRoot, 'core');
  const h5Dir = join(projectRoot, 'services/h5');
  const adminDir = join(projectRoot, 'services/admin');

  console.log('📦 Core 包模块迁移工具\n');
  console.log(`📂 Core 目录: ${coreDir}`);
  console.log(`📱 H5 目录: ${h5Dir}`);
  console.log(`🔧 Admin 目录: ${adminDir}`);

  // 迁移到 H5 服务
  const h5Logs = migrateCoreToService(coreDir, h5Dir, 'H5');

  // 迁移到 Admin 服务
  const adminLogs = migrateCoreToService(coreDir, adminDir, 'Admin');

  // 统计结果
  const allLogs = [...h5Logs, ...adminLogs];
  const success = allLogs.filter(l => l.status === 'success').length;
  const skipped = allLogs.filter(l => l.status === 'skipped').length;
  const errors = allLogs.filter(l => l.status === 'error').length;

  console.log('\n\n📊 迁移统计:');
  console.log(`✅ 成功: ${success}`);
  console.log(`⏭️  跳过: ${skipped}`);
  console.log(`❌ 失败: ${errors}`);

  if (errors > 0) {
    console.log('\n❌ 迁移过程中出现错误，请检查日志。');
    process.exit(1);
  } else {
    console.log('\n✅ 所有模块迁移成功!');
  }
}

main();
