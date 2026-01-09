/**
 * API 测试工具 - 变量系统
 * 核心功能：变量提取、替换、管理
 */

import { SessionVariable, VariableExtractor } from './types';

// ==================== 内置变量 ====================

/** 内置变量生成器 */
export const BUILT_IN_VARIABLES: Record<string, () => string> = {
  timestamp: () => Date.now().toString(),
  uuid: () => crypto.randomUUID(),
  date: () => new Date().toISOString().split('T')[0],
  datetime: () => new Date().toISOString(),
  random: () => Math.random().toString(36).substring(2, 10),
  randomInt: () => Math.floor(Math.random() * 10000).toString(),
  randomEmail: () => `test_${Date.now()}@example.com`,
};

/** 获取内置变量列表 */
export function getBuiltInVariableNames(): string[] {
  return Object.keys(BUILT_IN_VARIABLES);
}

// ==================== 变量替换 ====================

/** 变量模式正则 */
const VARIABLE_PATTERN = /\{\{(\w+(?:\.\w+)*)\}\}/g;

/**
 * 替换字符串中的变量
 * 支持格式：{{variableName}} 或 {{object.field}}
 */
export function replaceVariables(
  template: string,
  variables: SessionVariable[]
): string {
  if (!template) return template;

  const variableMap = new Map(variables.map(v => [v.name, v.value]));

  return template.replace(VARIABLE_PATTERN, (match, varPath) => {
    // 1. 检查内置变量
    if (BUILT_IN_VARIABLES[varPath]) {
      return BUILT_IN_VARIABLES[varPath]();
    }

    // 2. 检查简单变量名
    if (variableMap.has(varPath)) {
      return variableMap.get(varPath)!;
    }

    // 3. 检查嵌套路径 (如 user.id)
    const parts = varPath.split('.');
    const rootVar = variableMap.get(parts[0]);
    if (rootVar && parts.length > 1) {
      try {
        const obj = JSON.parse(rootVar);
        const value = extractFromJsonPath(obj, parts.slice(1).join('.'));
        if (value !== undefined) {
          return String(value);
        }
      } catch {
        // 非 JSON，返回原样
      }
    }

    // 4. 未找到变量，返回原样
    return match;
  });
}

/**
 * 替换对象中所有字符串值的变量
 */
export function replaceVariablesInObject(
  obj: unknown,
  variables: SessionVariable[]
): unknown {
  if (typeof obj === 'string') {
    return replaceVariables(obj, variables);
  }

  if (Array.isArray(obj)) {
    return obj.map(item => replaceVariablesInObject(item, variables));
  }

  if (obj && typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = replaceVariablesInObject(value, variables);
    }
    return result;
  }

  return obj;
}

// ==================== JSON 路径提取 ====================

/**
 * 从对象中按 JSON 路径提取值
 * 支持格式：data.token 或 data.user.id 或 items[0].name
 */
export function extractFromJsonPath(obj: unknown, path: string): unknown {
  if (!path || obj === null || obj === undefined) {
    return undefined;
  }

  // 处理数组索引：items[0] -> items.0
  const normalizedPath = path.replace(/\[(\d+)\]/g, '.$1');
  const parts = normalizedPath.split('.');

  let current: unknown = obj;

  for (const part of parts) {
    if (current === null || current === undefined) {
      return undefined;
    }

    if (typeof current !== 'object') {
      return undefined;
    }

    current = (current as Record<string, unknown>)[part];
  }

  return current;
}

/**
 * 生成 JSON 路径（用于点击提取）
 */
export function buildJsonPath(keys: (string | number)[]): string {
  return keys.map((key, index) => {
    if (typeof key === 'number') {
      return `[${key}]`;
    }
    return index === 0 ? key : `.${key}`;
  }).join('');
}

// ==================== 变量提取 ====================

/**
 * 从响应中提取变量
 */
export function extractVariablesFromResponse(
  extractors: VariableExtractor[],
  response: { status: number; headers: Record<string, string>; body: unknown }
): Record<string, string> {
  const extracted: Record<string, string> = {};

  for (const extractor of extractors) {
    let value: unknown;

    switch (extractor.source) {
      case 'body':
        if (extractor.jsonPath) {
          value = extractFromJsonPath(response.body, extractor.jsonPath);
        }
        break;

      case 'header':
        if (extractor.headerName) {
          // 头名称大小写不敏感
          const headerKey = Object.keys(response.headers).find(
            k => k.toLowerCase() === extractor.headerName!.toLowerCase()
          );
          if (headerKey) {
            value = response.headers[headerKey];
          }
        }
        break;

      case 'status':
        value = response.status;
        break;
    }

    if (value !== undefined && value !== null) {
      // 如果有正则，进一步匹配
      if (extractor.regex && typeof value === 'string') {
        try {
          const regex = new RegExp(extractor.regex);
          const match = value.match(regex);
          value = match ? (match[1] || match[0]) : value;
        } catch {
          // 正则无效，使用原值
        }
      }

      extracted[extractor.variableName] = String(value);
    }
  }

  return extracted;
}

// ==================== 变量管理 ====================

/**
 * 创建新的会话变量
 */
export function createVariable(
  name: string,
  value: string,
  source: SessionVariable['source'] = 'manual',
  options?: {
    extractedFrom?: string;
    jsonPath?: string;
  }
): SessionVariable {
  const now = new Date().toISOString();
  return {
    name,
    value,
    source,
    extractedFrom: options?.extractedFrom,
    jsonPath: options?.jsonPath,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * 更新变量值
 */
export function updateVariable(
  variable: SessionVariable,
  newValue: string
): SessionVariable {
  return {
    ...variable,
    value: newValue,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * 合并提取的变量到现有变量列表（Record 格式）
 */
export function mergeExtractedVariables(
  existing: SessionVariable[],
  extracted: Record<string, string>,
  extractedFrom: string
): SessionVariable[] {
  const result = [...existing];
  const now = new Date().toISOString();

  for (const [name, value] of Object.entries(extracted)) {
    const existingIndex = result.findIndex(v => v.name === name);

    if (existingIndex >= 0) {
      // 更新现有变量
      result[existingIndex] = {
        ...result[existingIndex],
        value,
        source: 'extracted',
        extractedFrom,
        updatedAt: now,
      };
    } else {
      // 添加新变量
      result.push({
        name,
        value,
        source: 'extracted',
        extractedFrom,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  return result;
}

/**
 * 合并变量数组（SessionVariable[] 格式）
 * 新变量会覆盖同名的旧变量
 */
export function mergeVariables(
  existing: SessionVariable[],
  newVars: SessionVariable[]
): SessionVariable[] {
  const result = [...existing];
  const now = new Date().toISOString();

  for (const newVar of newVars) {
    const existingIndex = result.findIndex(v => v.name === newVar.name);

    if (existingIndex >= 0) {
      // 更新现有变量
      result[existingIndex] = {
        ...newVar,
        updatedAt: now,
      };
    } else {
      // 添加新变量
      result.push({
        ...newVar,
        createdAt: newVar.createdAt || now,
        updatedAt: now,
      });
    }
  }

  return result;
}

// ==================== 变量验证 ====================

/** 变量名正则 */
const VARIABLE_NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/**
 * 验证变量名是否有效
 */
export function isValidVariableName(name: string): boolean {
  if (!name || name.length > 50) {
    return false;
  }

  // 不能与内置变量重名
  if (BUILT_IN_VARIABLES[name]) {
    return false;
  }

  return VARIABLE_NAME_PATTERN.test(name);
}

/**
 * 获取变量名验证错误信息
 */
export function getVariableNameError(name: string): string | null {
  if (!name) {
    return '变量名不能为空';
  }

  if (name.length > 50) {
    return '变量名不能超过 50 个字符';
  }

  if (BUILT_IN_VARIABLES[name]) {
    return `"${name}" 是内置变量，请使用其他名称`;
  }

  if (!VARIABLE_NAME_PATTERN.test(name)) {
    return '变量名只能包含字母、数字和下划线，且不能以数字开头';
  }

  return null;
}

// ==================== 变量查找 ====================

/**
 * 查找模板中使用的所有变量名
 */
export function findUsedVariables(template: string): string[] {
  if (!template) return [];

  const matches = template.matchAll(VARIABLE_PATTERN);
  const variables = new Set<string>();

  for (const match of matches) {
    variables.add(match[1].split('.')[0]); // 只取根变量名
  }

  return Array.from(variables);
}

/**
 * 检查模板中是否有未定义的变量
 */
export function findUndefinedVariables(
  template: string,
  variables: SessionVariable[]
): string[] {
  const used = findUsedVariables(template);
  const defined = new Set([
    ...variables.map(v => v.name),
    ...Object.keys(BUILT_IN_VARIABLES),
  ]);

  return used.filter(name => !defined.has(name));
}

// ==================== 自动补全 ====================

/**
 * 获取变量自动补全建议
 */
export function getVariableSuggestions(
  input: string,
  variables: SessionVariable[],
  includeBuiltIn: boolean = true
): string[] {
  const prefix = input.toLowerCase();
  const suggestions: string[] = [];

  // 用户变量
  for (const v of variables) {
    if (v.name.toLowerCase().startsWith(prefix)) {
      suggestions.push(v.name);
    }
  }

  // 内置变量
  if (includeBuiltIn) {
    for (const name of Object.keys(BUILT_IN_VARIABLES)) {
      if (name.toLowerCase().startsWith(prefix)) {
        suggestions.push(name);
      }
    }
  }

  return suggestions.sort();
}
