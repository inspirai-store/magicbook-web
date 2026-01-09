/**
 * API 测试工具 - 类型定义
 */

// ==================== 基础类型 ====================

/** HTTP 方法 */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

/** 认证类型 */
export type AuthType = 'none' | 'admin' | 'c-user';

/** 参数位置 */
export type ParamLocation = 'path' | 'query' | 'header' | 'body';

/** 参数类型 */
export type ParamType = 'string' | 'number' | 'boolean' | 'object' | 'array';

// ==================== 端点定义 ====================

/** API 端点参数 */
export interface EndpointParam {
  name: string;
  location: ParamLocation;
  type: ParamType;
  required: boolean;
  description?: string;
  defaultValue?: unknown;
  example?: unknown;
}

/** API 端点定义 */
export interface EndpointDefinition {
  id: string;                    // 唯一标识：如 "admin-books-list"
  name: string;                  // 显示名称：如 "获取绘本列表"
  method: HttpMethod;
  path: string;                  // 路径模板：如 "/api/admin/books/:id"
  category: string;              // 分类 ID：如 "admin-books"
  auth: AuthType;
  params: EndpointParam[];
  description?: string;
  requestExample?: object;       // 请求示例
  responseExample?: object;      // 响应示例
}

/** 端点分类 */
export interface EndpointCategory {
  id: string;
  name: string;
  icon: string;                  // lucide-react 图标名称
  color: string;                 // Tailwind 颜色类
  endpoints: EndpointDefinition[];
}

// ==================== 请求构建 ====================

/** 请求头 */
export interface RequestHeader {
  key: string;
  value: string;
  enabled: boolean;
}

/** 查询参数 */
export interface QueryParam {
  key: string;
  value: string;
  enabled: boolean;
}

/** 请求配置 */
export interface RequestConfig {
  method: HttpMethod;
  path: string;
  headers: RequestHeader[];
  queryParams: QueryParam[];
  body?: string;                 // JSON 字符串
  auth: AuthType;
}

// ==================== 变量系统 ====================

/** 会话变量 */
export interface SessionVariable {
  name: string;
  value: string;
  source: 'manual' | 'extracted' | 'builtin';
  extractedFrom?: string;        // 提取来源（请求路径）
  jsonPath?: string;             // JSON 路径
  createdAt: string;
  updatedAt: string;
}

/** 变量提取器配置 */
export interface VariableExtractor {
  variableName: string;          // 变量名：如 "token"
  source: 'body' | 'header' | 'status';
  jsonPath?: string;             // JSON 路径：如 "data.token"
  headerName?: string;           // 头名称
  regex?: string;                // 正则表达式（可选）
}

// ==================== 测试用例 ====================

/** 测试用例 - 单个 API 请求定义 */
export interface TestCase {
  id: string;                    // UUID
  name: string;
  description?: string;
  endpointId?: string;           // 关联的端点 ID
  method: HttpMethod;
  path: string;
  headers: RequestHeader[];
  queryParams: QueryParam[];
  body?: string;
  auth: AuthType;
  extractors: VariableExtractor[];  // 变量提取配置
  createdAt: string;
  updatedAt: string;
  folderId?: string;
}

/** 测试用例文件夹 */
export interface TestCaseFolder {
  id: string;
  name: string;
  parentId?: string;
  createdAt: string;
}

// ==================== 测试场景 ====================

/** 断言配置 */
export interface Assertion {
  type: 'status' | 'body' | 'header' | 'responseTime';
  operator: 'equals' | 'contains' | 'matches' | 'gt' | 'lt' | 'exists';
  target: string;                // JSON 路径或头名称
  expected: unknown;
}

/** 场景步骤 */
export interface ScenarioStep {
  id: string;
  testCaseId?: string;           // 如果引用已有用例
  name: string;
  method: HttpMethod;
  path: string;
  headers: RequestHeader[];
  queryParams: QueryParam[];
  body?: string;
  auth: AuthType;
  extractors: VariableExtractor[];
  assertions?: Assertion[];
  delay?: number;                // 延迟执行（毫秒）
  skip?: boolean;
}

/** 测试场景 */
export interface TestScenario {
  id: string;
  name: string;
  description?: string;
  steps: ScenarioStep[];
  globalVariables?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
  isTemplate?: boolean;          // 是否为预定义模板
}

// ==================== 执行结果 ====================

/** 请求信息 */
export interface RequestInfo {
  method: HttpMethod;
  url: string;
  headers: Record<string, string>;
  body?: string;
}

/** 响应信息 */
export interface ResponseInfo {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: string;
  size: number;                  // 响应大小（字节）
}

/** 断言结果 */
export interface AssertionResult {
  assertion: Assertion;
  passed: boolean;
  actual?: unknown;
  message?: string;
}

/** 单个请求执行结果 */
export interface TestResult {
  id: string;
  testCaseId?: string;
  scenarioId?: string;
  stepIndex?: number;
  request: RequestInfo;
  response: ResponseInfo | null;
  startTime: string;
  endTime: string;
  duration: number;              // 毫秒
  success: boolean;
  error?: string;
  extractedVariables?: Record<string, string>;
  assertionResults?: AssertionResult[];
}

/** 场景执行结果 */
export interface ScenarioResult {
  id: string;
  scenarioId: string;
  scenarioName: string;
  stepResults: TestResult[];
  startTime: string;
  endTime: string;
  totalDuration: number;
  passedSteps: number;
  failedSteps: number;
  skippedSteps: number;
  success: boolean;
  variables: Record<string, string>;
}

// ==================== 存储结构 ====================

/** 设置 */
export interface ApiTestSettings {
  defaultTimeout: number;        // 默认超时（毫秒）
  autoSaveHistory: boolean;
  maxHistoryItems: number;
  jsonViewerCollapsed: boolean;
  customApiUrl?: string;         // 自定义 API 地址（留空则使用运行时自动推断）
}

/** localStorage 存储结构 */
export interface ApiTestStorage {
  testCases: TestCase[];
  folders: TestCaseFolder[];
  scenarios: TestScenario[];
  history: TestHistory[];        // 最近记录（包含请求和响应）
  variables: SessionVariable[];  // 会话变量
  settings: ApiTestSettings;
}

// ==================== 组件 Props ====================

/** 端点浏览器 Props */
export interface EndpointBrowserProps {
  onSelect: (endpoint: EndpointDefinition) => void;
  selectedId?: string;
}

/** 请求构建器 Props */
export interface RequestBuilderProps {
  endpoint: EndpointDefinition | null;
  variables: SessionVariable[];
  onExecute: (config: RequestConfig) => Promise<void>;
  executing: boolean;
}

/** 响应查看器 Props */
export interface ResponseViewerProps {
  result: TestResult | null;
  onExtractVariable: (name: string, value: string, jsonPath: string) => void;
}

/** 变量面板 Props */
export interface VariablePanelProps {
  variables: SessionVariable[];
  onAdd: (name: string, value: string) => void;
  onEdit: (name: string, value: string) => void;
  onDelete: (name: string) => void;
  onClear: () => void;
}

/** 执行历史 Props */
export interface ExecutionHistoryProps {
  history: TestResult[];
  onSelect: (result: TestResult) => void;
  onClear: () => void;
}

/** 测试历史记录项 */
export interface TestHistory {
  id: string;
  timestamp: string;
  request: RequestConfig;
  result: TestResult;
}
