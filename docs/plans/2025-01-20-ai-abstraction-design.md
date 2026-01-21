# AI 能力抽象层设计文档

> 创建日期: 2025-01-20

## 一、需求概述

### 目标
1. 抽象后端 AI 能力，支持多提供商接入
2. 首期接入阿里千问（文本+图像+语音）
3. 提示词模板管理后台，支持实时编辑、条件逻辑、自定义变量
4. 模板版本管理，支持回滚

### 设计原则
- 扩展现有 Provider 架构，新增 TemplateService 层
- 按「提供商+场景」组织模板，支持优先级降级
- 使用 Go text/template 引擎，扩展自定义函数

## 二、整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                      Admin 管理后台                          │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ 提供商配置   │  │ 场景配置    │  │ 提示词模板管理       │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      Go API 后端                            │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │              TemplateService (新增)                  │   │
│  │  - 模板渲染（支持条件逻辑、自定义变量）                │   │
│  │  - 版本管理（保存历史、回滚）                         │   │
│  │  - 变量校验                                          │   │
│  └─────────────────────────────────────────────────────┘   │
│                              │                              │
│                              ▼                              │
│  ┌─────────────────────────────────────────────────────┐   │
│  │              AI Service (现有，扩展)                  │   │
│  │  - 场景路由（text/image/audio）                      │   │
│  │  - Provider 调度                                     │   │
│  └─────────────────────────────────────────────────────┘   │
│                              │                              │
│         ┌────────────────────┼────────────────────┐        │
│         ▼                    ▼                    ▼        │
│  ┌─────────────┐     ┌─────────────┐     ┌─────────────┐  │
│  │   Gemini    │     │    Qwen     │     │   OpenAI    │  │
│  │  Provider   │     │  Provider   │     │  Provider   │  │
│  │   (现有)    │     │   (新增)    │     │   (现有)    │  │
│  └─────────────┘     └─────────────┘     └─────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## 三、数据库设计

### 3.1 提示词模板表 (prompt_templates)

```sql
CREATE TABLE prompt_templates (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,

    -- 定位字段
    provider_name VARCHAR(32) NOT NULL,      -- gemini, qwen, openai, 或 'default'
    scene VARCHAR(32) NOT NULL,              -- text, image, audio
    function_key VARCHAR(64) NOT NULL,       -- story_generation, image_prompt, tts 等

    -- 模板内容
    name VARCHAR(128) NOT NULL,
    template TEXT NOT NULL,

    -- 自定义变量定义
    variables JSON,

    -- 状态
    is_active BOOLEAN DEFAULT true,
    version INT DEFAULT 1,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uk_provider_scene_func (provider_name, scene, function_key)
);
```

### 3.2 模板历史版本表 (prompt_template_versions)

```sql
CREATE TABLE prompt_template_versions (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    template_id BIGINT NOT NULL,
    version INT NOT NULL,
    template TEXT NOT NULL,
    variables JSON,
    changed_by VARCHAR(64),
    change_note VARCHAR(256),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_template_version (template_id, version DESC)
);
```

### 3.3 变量定义 JSON 结构

```json
[
  {
    "key": "mood",
    "label": "情绪氛围",
    "type": "select",
    "options": ["happy", "calm", "exciting"],
    "required": false,
    "default": "happy"
  },
  {
    "key": "custom_note",
    "label": "自定义备注",
    "type": "text",
    "required": false
  }
]
```

## 四、模板引擎设计

### 4.1 模板语法示例

```
请为 {{.age}} 岁的儿童创作一个 {{.pageCount}} 页的中英双语绘本故事。

【故事设定】
- 核心主题：{{.theme}}
{{if .storyType}}- 故事类型：{{mapValue .storyType "storyTypeMap"}}{{end}}
{{if .emotionTone}}- 情感基调：{{mapValue .emotionTone "emotionToneMap"}}{{end}}

【角色与场景】
{{if gt .age 6}}
- 可以包含稍复杂的情节和词汇
{{else}}
- 使用简单词汇，情节直白易懂
{{end}}

{{if .customMood}}
- 整体氛围：{{.customMood}}
{{end}}
```

### 4.2 内置模板函数

| 函数 | 用途 | 示例 |
|------|------|------|
| `mapValue` | 映射值转换 | `{{mapValue .storyType "storyTypeMap"}}` |
| `gt`/`lt`/`eq` | 比较运算 | `{{if gt .age 6}}...{{end}}` |
| `default` | 默认值 | `{{default .voice "female"}}` |
| `join` | 数组拼接 | `{{join .interests "、"}}` |
| `contains` | 包含判断 | `{{if contains .interests "动物"}}...{{end}}` |

### 4.3 模板查找优先级

1. `provider_name = "qwen"` + `scene = "text"` + `function_key = "story_generation"`
2. `provider_name = "default"` + `scene = "text"` + `function_key = "story_generation"`
3. 代码中的硬编码兜底模板

## 五、QwenProvider 设计

### 5.1 阿里云灵积 API

| 能力 | 服务 | API 端点 | 模型 |
|------|------|----------|------|
| 文本生成 | 通义千问 | `/services/aigc/text-generation/generation` | qwen-turbo, qwen-plus, qwen-max |
| 图像生成 | 通义万相 | `/services/aigc/text2image/image-synthesis` | wanx-v1, wanx-v2 |
| 语音合成 | CosyVoice | `/services/aigc/speech-synthesis/synthesis` | cosyvoice-v1 |

### 5.2 接口实现

```go
type QwenProvider struct {
    apiKey      string
    baseURL     string              // https://dashscope.aliyuncs.com/api/v1
    httpClient  *http.Client
    tunnel      *TunnelClient
}

func (p *QwenProvider) Name() string { return "qwen" }
func (p *QwenProvider) SupportedScenes() []string {
    return []string{SceneText, SceneImage, SceneAudio}
}
```

### 5.3 差异处理

| 差异点 | 处理方式 |
|--------|----------|
| 图像生成是异步的 | 封装轮询逻辑，对外暴露同步接口 |
| 响应格式不同 | 在 Provider 内部统一转换为标准 Response |
| 认证方式 | Provider 内部处理 `Authorization: Bearer` |

## 六、API 接口设计

### 6.1 新增路由

```
GET    /api/admin/ai/templates              # 模板列表
POST   /api/admin/ai/templates              # 创建模板
GET    /api/admin/ai/templates/:id          # 获取模板
PUT    /api/admin/ai/templates/:id          # 更新模板
DELETE /api/admin/ai/templates/:id          # 删除模板
POST   /api/admin/ai/templates/render       # 预览渲染
GET    /api/admin/ai/templates/:id/versions # 版本历史
POST   /api/admin/ai/templates/:id/rollback # 回滚版本
```

### 6.2 请求/响应示例

#### 创建/更新模板

```json
// POST /api/admin/ai/templates
{
  "provider_name": "qwen",
  "scene": "text",
  "function_key": "story_generation",
  "name": "故事生成模板",
  "template": "请为 {{.age}} 岁的儿童创作...",
  "variables": [
    {
      "key": "mood",
      "label": "情绪氛围",
      "type": "select",
      "options": ["happy", "calm", "exciting"]
    }
  ],
  "change_note": "优化了年龄判断逻辑"
}
```

#### 模板预览

```json
// POST /api/admin/ai/templates/render
{
  "template": "请为 {{.age}} 岁的儿童创作{{if gt .age 6}}复杂{{else}}简单{{end}}故事",
  "variables": {"age": 5, "theme": "友谊"}
}

// Response
{
  "rendered": "请为 5 岁的儿童创作简单故事",
  "errors": null
}
```

## 七、缓存策略

```go
// 缓存 key
templateCacheKey := fmt.Sprintf("prompt_tpl:%s:%s:%s", provider, scene, functionKey)

// TTL: 5 分钟
// 更新模板时主动清除缓存
```

## 八、实现计划

> ✅ 已于 2025-01-20 完成全部实现

### Phase 1：基础框架 ✅
- [x] 数据库表创建 (`prompt_templates`, `prompt_template_versions`)
- [x] TemplateService 实现 (渲染、CRUD、版本管理、缓存)
- [x] 迁移现有模板到数据库
- [x] 单元测试

### Phase 2：QwenProvider 接入 ✅
- [x] QwenProvider 实现 (文本/图像/语音)
- [x] 异步任务处理 (图像生成轮询)
- [x] 数据库初始化 (种子数据)
- [x] 连接测试

### Phase 3：管理后台界面 ✅
- [x] 模板列表页
- [x] 模板编辑器 (代码高亮)
- [x] 版本历史
- [x] 实时预览渲染

### Phase 4：测试与优化 ✅
- [x] 构建验证
- [x] 文档更新

## 九、文件变更清单

```
services/api/internal/ai/
├── provider.go          # 修改
├── service.go           # 修改
├── qwen.go              # 新增
└── template_service.go  # 新增

services/api/internal/db/
├── models.go            # 修改
└── seed.go              # 修改

services/api/internal/handlers/
├── ai_settings.go       # 修改
└── prompt_templates.go  # 新增

services/api/internal/routes/
└── routes.go            # 修改

services/admin/src/
├── api/promptTemplatesApi.ts      # 新增
├── pages/PromptTemplatesPage/     # 新增
└── routes.tsx                     # 修改
```

## 十、使用指南

### 10.1 访问提示词模板管理

1. 登录管理后台 (`http://localhost:3001`)
2. 左侧菜单点击「提示词模板」
3. 查看、创建、编辑、删除模板

### 10.2 模板语法

使用 Go `text/template` 语法：

```go
// 变量插值
{{.age}}
{{.theme}}

// 条件判断
{{if gt .age 6}}复杂故事{{else}}简单故事{{end}}

// 内置函数
{{mapValue "mood" .mood}}          // 情绪映射
{{default "默认值" .optionalVar}}   // 默认值
{{join .tags ", "}}                 // 数组连接
{{contains .theme "adventure"}}     // 包含判断

// 循环
{{range .characters}}
- {{.name}}: {{.description}}
{{end}}
```

### 10.3 内置映射表

系统提供预定义映射表，通过 `mapValue` 函数使用：

| 映射名 | 用途 | 示例 |
|--------|------|------|
| `mood` | 情绪映射 | happy → 温馨快乐 |
| `art_style` | 艺术风格 | watercolor → 水彩画风格 |
| `age_group` | 年龄段描述 | 3-5 → 幼儿园阶段 |

### 10.4 启用 Qwen Provider

1. 进入「AI 设置」页面
2. 找到「阿里千问」提供商
3. 填入 DashScope API Key
4. 启用提供商
5. 选择对应场景的默认模型

### 10.5 模板优先级

模板查找顺序：
1. `provider + scene + function_key` 精确匹配
2. `default + scene + function_key` 通用模板
3. 系统硬编码默认值

### 10.6 版本管理

- 每次保存模板自动创建版本记录
- 保留最近 10 个版本
- 支持一键回滚到任意历史版本
- 回滚会创建新版本，不会丢失当前版本
