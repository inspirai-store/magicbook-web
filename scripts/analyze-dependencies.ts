#!/usr/bin/env tsx
/**
 * Core 包依赖分析工具
 * 分析 h5 和 admin 服务对 core 包的使用情况
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, relative, dirname } from 'path';

interface ImportInfo {
  modulePath: string;
  importedItems: string[];
  filePath: string;
}

interface ModuleUsage {
  modulePath: string;
  usedByH5: boolean;
  usedByAdmin: boolean;
  h5Imports: ImportInfo[];
  adminImports: ImportInfo[];
}

interface UsageReport {
  modules: ModuleUsage[];
  h5OnlyModules: string[];
  adminOnlyModules: string[];
  sharedModules: string[];
  unusedModules: string[];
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

function extractImports(filePath: string): ImportInfo[] {
  const content = readFileSync(filePath, 'utf-8');
  const imports: ImportInfo[] = [];

  // 匹配 import 语句，包括多行导入
  const importRegex = /import\s+(?:(?:\{[^}]*\})|(?:\*\s+as\s+\w+)|(?:\w+))\s+from\s+['"](@yuni-ai\/core)(?:\/[^'"]*)?['"]/g;

  let match;
  while ((match = importRegex.exec(content)) !== null) {
    const fullMatch = match[0];

    // 提取导入的项目
    const itemsMatch = fullMatch.match(/\{([^}]*)\}/);
    const importedItems = itemsMatch
      ? itemsMatch[1].split(',').map(s => s.trim().split(' as ')[0].trim())
      : [];

    imports.push({
      modulePath: match[1],
      importedItems,
      filePath,
    });
  }

  return imports;
}

function analyzeModuleUsage(coreDir: string, h5Dir: string, adminDir: string): UsageReport {
  // 获取 core 包中的所有模块
  const coreModules = getAllFiles(join(coreDir, 'src'), ['.ts'])
    .filter(f => !f.endsWith('.d.ts'))
    .map(f => relative(coreDir, f).replace('src/', ''));

  // 获取 h5 和 admin 的所有源文件
  const h5Files = getAllFiles(h5Dir);
  const adminFiles = getAllFiles(adminDir);

  const modules: ModuleUsage[] = [];

  for (const module of coreModules) {
    const moduleUsage: ModuleUsage = {
      modulePath: module,
      usedByH5: false,
      usedByAdmin: false,
      h5Imports: [],
      adminImports: [],
    };

    // 分析 h5 中的使用情况
    for (const file of h5Files) {
      const imports = extractImports(file);
      for (const imp of imports) {
        if (imp.modulePath === '@yuni-ai/core') {
          moduleUsage.usedByH5 = true;
          moduleUsage.h5Imports.push(imp);
        }
      }
    }

    // 分析 admin 中的使用情况
    for (const file of adminFiles) {
      const imports = extractImports(file);
      for (const imp of imports) {
        if (imp.modulePath === '@yuni-ai/core') {
          moduleUsage.usedByAdmin = true;
          moduleUsage.adminImports.push(imp);
        }
      }
    }

    modules.push(moduleUsage);
  }

  // 分类模块
  const h5OnlyModules = modules
    .filter(m => m.usedByH5 && !m.usedByAdmin)
    .map(m => m.modulePath);

  const adminOnlyModules = modules
    .filter(m => m.usedByAdmin && !m.usedByH5)
    .map(m => m.modulePath);

  const sharedModules = modules
    .filter(m => m.usedByH5 && m.usedByAdmin)
    .map(m => m.modulePath);

  const unusedModules = modules
    .filter(m => !m.usedByH5 && !m.usedByAdmin)
    .map(m => m.modulePath);

  return {
    modules,
    h5OnlyModules,
    adminOnlyModules,
    sharedModules,
    unusedModules,
  };
}

function main() {
  const projectRoot = process.cwd();
  const coreDir = join(projectRoot, 'core');
  const h5Dir = join(projectRoot, 'services/h5/src');
  const adminDir = join(projectRoot, 'services/admin');

  console.log('🔍 开始分析 Core 包使用情况...\n');

  const report = analyzeModuleUsage(coreDir, h5Dir, adminDir);

  console.log('📊 分析结果:\n');

  console.log(`✅ 共享模块 (${report.sharedModules.length} 个):`);
  report.sharedModules.forEach(m => console.log(`   - ${m}`));

  console.log(`\n📱 H5 专用模块 (${report.h5OnlyModules.length} 个):`);
  report.h5OnlyModules.forEach(m => console.log(`   - ${m}`));

  console.log(`\n🔧 Admin 专用模块 (${report.adminOnlyModules.length} 个):`);
  report.adminOnlyModules.forEach(m => console.log(`   - ${m}`));

  if (report.unusedModules.length > 0) {
    console.log(`\n❌ 未使用模块 (${report.unusedModules.length} 个):`);
    report.unusedModules.forEach(m => console.log(`   - ${m}`));
  }

  console.log('\n\n📄 详细导入信息:\n');

  for (const module of report.modules) {
    if (module.h5Imports.length > 0 || module.adminImports.length > 0) {
      console.log(`\n📦 ${module.modulePath}:`);

      if (module.usedByH5) {
        console.log(`   ✅ H5 使用:`);
        const uniqueFiles = [...new Set(module.h5Imports.map(i => i.filePath))];
        uniqueFiles.forEach(f => {
          const relPath = relative(projectRoot, f);
          console.log(`      - ${relPath}`);
        });
      }

      if (module.usedByAdmin) {
        console.log(`   ✅ Admin 使用:`);
        const uniqueFiles = [...new Set(module.adminImports.map(i => i.filePath))];
        uniqueFiles.forEach(f => {
          const relPath = relative(projectRoot, f);
          console.log(`      - ${relPath}`);
        });
      }
    }
  }

  // 保存报告到 JSON 文件
  const reportPath = join(projectRoot, 'scripts/dependency-report.json');
  const reportContent = JSON.stringify(report, null, 2);
  require('fs').writeFileSync(reportPath, reportContent);

  console.log(`\n\n💾 报告已保存到: ${relative(projectRoot, reportPath)}`);
}

main();
