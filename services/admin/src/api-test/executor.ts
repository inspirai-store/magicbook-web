/**
 * API 测试工具 - 请求执行器
 */

import { getApiBaseUrl } from '../config';
import {
  RequestConfig,
  TestResult,
  SessionVariable,
  TestScenario,
  ScenarioResult,
  Assertion,
  AssertionResult,
} from './types';
import { replaceVariables, extractVariablesFromResponse } from './variables';

// ==================== 请求执行 ====================

/**
 * 执行单个 API 请求
 */
export async function executeRequest(
  config: RequestConfig,
  variables: SessionVariable[],
  options?: {
    timeout?: number;
    adminToken?: string;
    cUserToken?: string;
    customApiUrl?: string;        // 自定义 API 地址（优先级最高）
  }
): Promise<TestResult> {
  const startTime = new Date().toISOString();
  const startMs = performance.now();
  const timeout = options?.timeout || 30000;

  try {
    // 1. 替换路径中的变量
    let path = replaceVariables(config.path, variables);

    // 2. 处理路径参数 (如 :id)
    // 如果路径中还有 :param 格式，说明缺少必要参数
    if (path.includes(':')) {
      throw new Error(`路径参数未填写完整: ${path}`);
    }

    // 3. 构建完整 URL（优先使用自定义 URL）
    const baseUrl = options?.customApiUrl?.trim() || getApiBaseUrl();
    const queryParams = new URLSearchParams();

    for (const p of config.queryParams) {
      if (p.enabled && p.value) {
        const value = replaceVariables(p.value, variables);
        queryParams.append(p.key, value);
      }
    }

    const queryString = queryParams.toString();
    const fullUrl = `${baseUrl}${path}${queryString ? '?' + queryString : ''}`;

    // 4. 构建请求头
    const headers: Record<string, string> = {};

    // 自动添加认证头
    if (config.auth === 'admin' && options?.adminToken) {
      headers['Authorization'] = `Bearer ${options.adminToken}`;
    } else if (config.auth === 'c-user' && options?.cUserToken) {
      headers['Authorization'] = `Bearer ${options.cUserToken}`;
    }

    // 添加用户自定义头
    for (const h of config.headers) {
      if (h.enabled && h.key) {
        headers[h.key] = replaceVariables(h.value, variables);
      }
    }

    // 5. 处理请求体
    let body: string | undefined;
    if (config.body && ['POST', 'PUT', 'PATCH'].includes(config.method)) {
      body = replaceVariables(config.body, variables);
      if (!headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }
    }

    // 6. 发起请求
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    const response = await fetch(fullUrl, {
      method: config.method,
      headers,
      body,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    // 7. 处理响应
    const endMs = performance.now();
    const responseBody = await response.text();
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((v, k) => (responseHeaders[k] = v));

    return {
      id: crypto.randomUUID(),
      request: {
        method: config.method,
        url: fullUrl,
        headers,
        body,
      },
      response: {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
        body: responseBody,
        size: new Blob([responseBody]).size,
      },
      startTime,
      endTime: new Date().toISOString(),
      duration: Math.round(endMs - startMs),
      success: response.ok,
    };
  } catch (error: unknown) {
    const endMs = performance.now();
    const errorMessage = error instanceof Error ? error.message : '请求失败';

    // 检查是否是超时
    const isTimeout = errorMessage.includes('abort');

    return {
      id: crypto.randomUUID(),
      request: {
        method: config.method,
        url: config.path,
        headers: {},
      },
      response: null,
      startTime,
      endTime: new Date().toISOString(),
      duration: Math.round(endMs - startMs),
      success: false,
      error: isTimeout ? `请求超时 (${timeout}ms)` : errorMessage,
    };
  }
}

// ==================== 场景执行 ====================

/**
 * 执行测试场景
 */
export async function executeScenario(
  scenario: TestScenario,
  variables: SessionVariable[],
  options?: {
    adminToken?: string;
    cUserToken?: string;
    customApiUrl?: string;
    onStepStart?: (stepIndex: number) => void;
    onStepComplete?: (stepIndex: number, result: TestResult) => void;
    onVariableExtracted?: (name: string, value: string) => void;
  }
): Promise<ScenarioResult> {
  const startTime = new Date().toISOString();
  const startMs = performance.now();

  // 合并全局变量
  let currentVariables = [...variables];
  if (scenario.globalVariables) {
    for (const [name, value] of Object.entries(scenario.globalVariables)) {
      const existingIndex = currentVariables.findIndex(v => v.name === name);
      const now = new Date().toISOString();
      if (existingIndex >= 0) {
        currentVariables[existingIndex] = {
          ...currentVariables[existingIndex],
          value,
          updatedAt: now,
        };
      } else {
        currentVariables.push({
          name,
          value,
          source: 'manual',
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  }

  const stepResults: TestResult[] = [];
  let passedSteps = 0;
  let failedSteps = 0;
  let skippedSteps = 0;

  // 用于存储 C 端 token（从登录响应中提取）
  let cUserToken = options?.cUserToken;

  for (let i = 0; i < scenario.steps.length; i++) {
    const step = scenario.steps[i];

    // 跳过步骤
    if (step.skip) {
      skippedSteps++;
      continue;
    }

    options?.onStepStart?.(i);

    // 延迟执行
    if (step.delay && step.delay > 0) {
      await new Promise(resolve => setTimeout(resolve, step.delay));
    }

    // 执行请求
    const config: RequestConfig = {
      method: step.method,
      path: step.path,
      headers: step.headers,
      queryParams: step.queryParams,
      body: step.body,
      auth: step.auth,
    };

    const result = await executeRequest(config, currentVariables, {
      adminToken: options?.adminToken,
      cUserToken,
      customApiUrl: options?.customApiUrl,
    });

    result.scenarioId = scenario.id;
    result.stepIndex = i;

    // 提取变量
    if (result.response && step.extractors.length > 0) {
      try {
        const bodyJson = JSON.parse(result.response.body);
        const extracted = extractVariablesFromResponse(step.extractors, {
          status: result.response.status,
          headers: result.response.headers,
          body: bodyJson,
        });

        // 更新变量
        for (const [name, value] of Object.entries(extracted)) {
          const now = new Date().toISOString();
          const existingIndex = currentVariables.findIndex(v => v.name === name);

          if (existingIndex >= 0) {
            currentVariables[existingIndex] = {
              ...currentVariables[existingIndex],
              value,
              source: 'extracted',
              extractedFrom: step.path,
              updatedAt: now,
            };
          } else {
            currentVariables.push({
              name,
              value,
              source: 'extracted',
              extractedFrom: step.path,
              createdAt: now,
              updatedAt: now,
            });
          }

          options?.onVariableExtracted?.(name, value);

          // 特殊处理：如果提取的是 token，更新 cUserToken
          if (name === 'c_token' || name === 'token') {
            cUserToken = value;
          }
        }

        result.extractedVariables = extracted;
      } catch {
        // JSON 解析失败，跳过变量提取
      }
    }

    // 执行断言
    if (step.assertions && step.assertions.length > 0) {
      result.assertionResults = evaluateAssertions(step.assertions, result, currentVariables);
      const allPassed = result.assertionResults.every(r => r.passed);
      if (!allPassed) {
        result.success = false;
      }
    }

    stepResults.push(result);

    if (result.success) {
      passedSteps++;
    } else {
      failedSteps++;
    }

    options?.onStepComplete?.(i, result);
  }

  const endMs = performance.now();

  return {
    id: crypto.randomUUID(),
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    stepResults,
    startTime,
    endTime: new Date().toISOString(),
    totalDuration: Math.round(endMs - startMs),
    passedSteps,
    failedSteps,
    skippedSteps,
    success: failedSteps === 0,
    variables: Object.fromEntries(currentVariables.map(v => [v.name, v.value])),
  };
}

// ==================== 断言评估 ====================

/**
 * 评估断言
 */
function evaluateAssertions(
  assertions: Assertion[],
  result: TestResult,
  variables: SessionVariable[]
): AssertionResult[] {
  return assertions.map(assertion => {
    let actual: unknown;
    let passed = false;
    let message = '';

    try {
      // 获取实际值
      switch (assertion.type) {
        case 'status':
          actual = result.response?.status;
          break;

        case 'responseTime':
          actual = result.duration;
          break;

        case 'header':
          if (result.response) {
            const headerKey = Object.keys(result.response.headers).find(
              k => k.toLowerCase() === assertion.target.toLowerCase()
            );
            if (headerKey) {
              actual = result.response.headers[headerKey];
            }
          }
          break;

        case 'body':
          if (result.response) {
            try {
              const bodyJson = JSON.parse(result.response.body);
              actual = getNestedValue(bodyJson, assertion.target);
            } catch {
              actual = result.response.body;
            }
          }
          break;
      }

      // 替换期望值中的变量
      let expected = assertion.expected;
      if (typeof expected === 'string') {
        expected = replaceVariables(expected, variables);
      }

      // 评估
      switch (assertion.operator) {
        case 'equals':
          passed = String(actual) === String(expected);
          break;

        case 'contains':
          passed = String(actual).includes(String(expected));
          break;

        case 'matches':
          if (typeof expected === 'string') {
            const regex = new RegExp(expected);
            passed = regex.test(String(actual));
          }
          break;

        case 'gt':
          passed = Number(actual) > Number(expected);
          break;

        case 'lt':
          passed = Number(actual) < Number(expected);
          break;

        case 'exists':
          passed = actual !== undefined && actual !== null;
          break;
      }

      if (!passed) {
        message = `期望 ${assertion.operator} ${JSON.stringify(expected)}，实际值为 ${JSON.stringify(actual)}`;
      }
    } catch (error) {
      passed = false;
      message = error instanceof Error ? error.message : '断言评估失败';
    }

    return { assertion, passed, actual, message };
  });
}

/**
 * 获取嵌套对象的值
 */
function getNestedValue(obj: unknown, path: string): unknown {
  if (!path) return obj;

  const parts = path.split('.');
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

// ==================== 辅助函数 ====================

/**
 * 格式化字节大小
 */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';

  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

/**
 * 格式化持续时间
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`;
  }
  return `${(ms / 1000).toFixed(2)}s`;
}

/**
 * 尝试解析 JSON
 */
export function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * 格式化 JSON
 */
export function formatJson(data: unknown, indent: number = 2): string {
  try {
    return JSON.stringify(data, null, indent);
  } catch {
    return String(data);
  }
}
