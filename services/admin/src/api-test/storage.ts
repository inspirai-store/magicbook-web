/**
 * API 测试工具 - 存储管理
 */

import {
  ApiTestStorage,
  ApiTestSettings,
  TestCase,
  TestCaseFolder,
  TestScenario,
  TestHistory,
  SessionVariable,
} from './types';

const STORAGE_KEY = 'magic-book-api-test';

// ==================== 默认配置 ====================

const DEFAULT_SETTINGS: ApiTestSettings = {
  defaultTimeout: 30000,
  autoSaveHistory: true,
  maxHistoryItems: 100,
  jsonViewerCollapsed: false,
  customApiUrl: undefined,       // 留空使用运行时自动推断
};

const DEFAULT_STORAGE: ApiTestStorage = {
  testCases: [],
  folders: [],
  scenarios: [],
  history: [],
  variables: [],
  settings: DEFAULT_SETTINGS,
};

// ==================== 存储操作 ====================

/**
 * 加载存储数据
 */
export function loadStorage(): ApiTestStorage {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // 合并默认值，确保新字段有默认值
      return {
        ...DEFAULT_STORAGE,
        ...parsed,
        settings: { ...DEFAULT_SETTINGS, ...parsed.settings },
      };
    }
  } catch (e) {
    console.error('加载 API 测试数据失败:', e);
  }
  return { ...DEFAULT_STORAGE };
}

/**
 * 保存存储数据
 */
export function saveStorage(storage: ApiTestStorage): void {
  try {
    // 限制历史记录数量
    if (storage.history.length > storage.settings.maxHistoryItems) {
      storage.history = storage.history.slice(-storage.settings.maxHistoryItems);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storage));
  } catch (e) {
    console.error('保存 API 测试数据失败:', e);
  }
}

// ==================== 变量操作 ====================

/**
 * 加载会话变量
 */
export function loadVariables(): SessionVariable[] {
  return loadStorage().variables;
}

/**
 * 保存会话变量
 */
export function saveVariables(variables: SessionVariable[]): void {
  const storage = loadStorage();
  storage.variables = variables;
  saveStorage(storage);
}

/**
 * 添加或更新变量
 */
export function upsertVariable(variable: SessionVariable): void {
  const storage = loadStorage();
  const index = storage.variables.findIndex(v => v.name === variable.name);

  if (index >= 0) {
    storage.variables[index] = variable;
  } else {
    storage.variables.push(variable);
  }

  saveStorage(storage);
}

/**
 * 删除变量
 */
export function deleteVariable(name: string): void {
  const storage = loadStorage();
  storage.variables = storage.variables.filter(v => v.name !== name);
  saveStorage(storage);
}

/**
 * 清空所有变量
 */
export function clearVariables(): void {
  const storage = loadStorage();
  storage.variables = [];
  saveStorage(storage);
}

// ==================== 历史记录操作 ====================

/**
 * 加载执行历史
 */
export function loadHistory(): TestHistory[] {
  return loadStorage().history;
}

/**
 * 保存历史记录
 */
export function saveHistory(history: TestHistory[]): void {
  const storage = loadStorage();
  storage.history = history.slice(0, storage.settings.maxHistoryItems);
  saveStorage(storage);
}

/**
 * 添加历史记录
 */
export function addToHistory(item: TestHistory): void {
  const storage = loadStorage();

  if (storage.settings.autoSaveHistory) {
    storage.history.unshift(item);

    // 限制数量
    if (storage.history.length > storage.settings.maxHistoryItems) {
      storage.history = storage.history.slice(0, storage.settings.maxHistoryItems);
    }

    saveStorage(storage);
  }
}

/**
 * 清空历史记录
 */
export function clearHistory(): void {
  const storage = loadStorage();
  storage.history = [];
  saveStorage(storage);
}

// ==================== 测试用例操作 ====================

/**
 * 加载所有测试用例
 */
export function loadTestCases(): TestCase[] {
  return loadStorage().testCases;
}

/**
 * 保存测试用例
 */
export function saveTestCase(testCase: TestCase): void {
  const storage = loadStorage();
  const index = storage.testCases.findIndex(t => t.id === testCase.id);

  if (index >= 0) {
    storage.testCases[index] = testCase;
  } else {
    storage.testCases.push(testCase);
  }

  saveStorage(storage);
}

/**
 * 删除测试用例
 */
export function deleteTestCase(id: string): void {
  const storage = loadStorage();
  storage.testCases = storage.testCases.filter(t => t.id !== id);
  saveStorage(storage);
}

// ==================== 测试场景操作 ====================

/**
 * 加载所有场景
 */
export function loadScenarios(): TestScenario[] {
  return loadStorage().scenarios;
}

/**
 * 保存场景
 */
export function saveScenario(scenario: TestScenario): void {
  const storage = loadStorage();
  const index = storage.scenarios.findIndex(s => s.id === scenario.id);

  if (index >= 0) {
    storage.scenarios[index] = scenario;
  } else {
    storage.scenarios.push(scenario);
  }

  saveStorage(storage);
}

/**
 * 删除场景
 */
export function deleteScenario(id: string): void {
  const storage = loadStorage();
  storage.scenarios = storage.scenarios.filter(s => s.id !== id);
  saveStorage(storage);
}

// ==================== 文件夹操作 ====================

/**
 * 加载所有文件夹
 */
export function loadFolders(): TestCaseFolder[] {
  return loadStorage().folders;
}

/**
 * 保存文件夹
 */
export function saveFolder(folder: TestCaseFolder): void {
  const storage = loadStorage();
  const index = storage.folders.findIndex(f => f.id === folder.id);

  if (index >= 0) {
    storage.folders[index] = folder;
  } else {
    storage.folders.push(folder);
  }

  saveStorage(storage);
}

/**
 * 删除文件夹
 */
export function deleteFolder(id: string): void {
  const storage = loadStorage();
  storage.folders = storage.folders.filter(f => f.id !== id);
  // 同时清除该文件夹下的用例关联
  storage.testCases = storage.testCases.map(t =>
    t.folderId === id ? { ...t, folderId: undefined } : t
  );
  saveStorage(storage);
}

// ==================== 设置操作 ====================

/**
 * 加载设置
 */
export function loadSettings(): ApiTestSettings {
  return loadStorage().settings;
}

/**
 * 保存设置
 */
export function saveSettings(settings: Partial<ApiTestSettings>): void {
  const storage = loadStorage();
  storage.settings = { ...storage.settings, ...settings };
  saveStorage(storage);
}

// ==================== 导入导出 ====================

/**
 * 导出数据为 JSON
 */
export function exportData(): string {
  const storage = loadStorage();

  return JSON.stringify({
    testCases: storage.testCases,
    folders: storage.folders,
    scenarios: storage.scenarios.filter(s => !s.isTemplate),
    variables: storage.variables,
    exportedAt: new Date().toISOString(),
    version: '1.0',
  }, null, 2);
}

/**
 * 从 JSON 导入数据
 */
export function importData(jsonString: string): { success: boolean; message: string } {
  try {
    const data = JSON.parse(jsonString);
    const storage = loadStorage();

    // 导入测试用例（避免 ID 冲突）
    const existingCaseIds = new Set(storage.testCases.map(t => t.id));
    for (const tc of data.testCases || []) {
      if (!existingCaseIds.has(tc.id)) {
        storage.testCases.push(tc);
      }
    }

    // 导入文件夹
    const existingFolderIds = new Set(storage.folders.map(f => f.id));
    for (const folder of data.folders || []) {
      if (!existingFolderIds.has(folder.id)) {
        storage.folders.push(folder);
      }
    }

    // 导入场景
    const existingScenarioIds = new Set(storage.scenarios.map(s => s.id));
    for (const scenario of data.scenarios || []) {
      if (!existingScenarioIds.has(scenario.id)) {
        storage.scenarios.push(scenario);
      }
    }

    // 导入变量（合并）
    const existingVarNames = new Set(storage.variables.map(v => v.name));
    for (const variable of data.variables || []) {
      if (!existingVarNames.has(variable.name)) {
        storage.variables.push(variable);
      }
    }

    saveStorage(storage);

    return {
      success: true,
      message: `导入成功：${data.testCases?.length || 0} 个用例，${data.scenarios?.length || 0} 个场景`,
    };
  } catch (e) {
    return {
      success: false,
      message: `导入失败：${e instanceof Error ? e.message : '无效的 JSON 格式'}`,
    };
  }
}

/**
 * 重置所有数据
 */
export function resetAllData(): void {
  localStorage.removeItem(STORAGE_KEY);
}
