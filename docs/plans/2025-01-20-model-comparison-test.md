# 模型对比测试功能设计文档

> 创建日期: 2025-01-20

## 一、需求概述

### 目标
1. 支持多模型并排对比测试（不限数量）
2. 支持三种场景：文本生成、图像生成、语音合成
3. 手动评判：预设标签 + 自由备注
4. 测试结果持久化存储，可查看历史、可删除
5. 测试输入支持手动输入 + 保存为测试用例复用

### 使用场景
- 模型选型：接入新模型前对比效果
- 质量监控：定期抽检已上线模型
- 提示词调优：固定模型对比不同提示词效果

### 后续扩展
- 自动评判：专门配置评判模型进行自动打分

## 二、整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                      Admin 管理后台                          │
│  ┌─────────────────────┐  ┌─────────────────────────────┐  │
│  │   ModelTestBenchPage │  │  ModelTestHistoryPage       │  │
│  │   (测试工作台)        │  │  (历史与用例管理)            │  │
│  └─────────────────────┘  └─────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      Go API 后端                            │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │              ModelTestHandler                        │   │
│  │  - 并行调用多模型                                     │   │
│  │  - 会话管理                                          │   │
│  │  - 测试用例管理                                       │   │
│  └─────────────────────────────────────────────────────┘   │
│                              │                              │
│         ┌────────────────────┼────────────────────┐        │
│         ▼                    ▼                    ▼        │
│  ┌─────────────┐     ┌─────────────┐     ┌─────────────┐  │
│  │   Gemini    │     │    Qwen     │     │   OpenAI    │  │
│  │  Provider   │     │  Provider   │     │  Provider   │  │
│  └─────────────┘     └─────────────┘     └─────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## 三、数据库设计

### 3.1 测试会话表 (model_test_sessions)

```sql
CREATE TABLE model_test_sessions (
    id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    scene VARCHAR(32) NOT NULL,              -- text/image/audio
    input_type VARCHAR(32) NOT NULL,         -- manual/test_case
    input_content TEXT NOT NULL,             -- 测试输入内容
    test_case_id BIGINT UNSIGNED,            -- 关联测试用例（可空）
    created_at DATETIME(3),
    deleted_at DATETIME(3),

    INDEX idx_scene (scene),
    INDEX idx_created_at (created_at),
    INDEX idx_deleted_at (deleted_at)
);
```

### 3.2 测试结果表 (model_test_results)

```sql
CREATE TABLE model_test_results (
    id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    session_id BIGINT UNSIGNED NOT NULL,     -- 关联测试会话
    provider_id BIGINT UNSIGNED NOT NULL,    -- AI 提供商
    model_id VARCHAR(128) NOT NULL,          -- 模型 ID
    output_content TEXT,                     -- 输出内容（文本/URL）
    output_type VARCHAR(32),                 -- text/image_url/audio_url
    latency_ms INT,                          -- 响应耗时（毫秒）
    status VARCHAR(32) DEFAULT 'success',    -- success/timeout/error
    error_message VARCHAR(512),              -- 错误信息
    label VARCHAR(32),                       -- excellent/good/acceptable/poor
    note TEXT,                               -- 备注
    created_at DATETIME(3),

    INDEX idx_session_id (session_id),
    INDEX idx_provider_model (provider_id, model_id)
);
```

### 3.3 测试用例表 (model_test_cases)

```sql
CREATE TABLE model_test_cases (
    id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(128) NOT NULL,              -- 用例名称
    scene VARCHAR(32) NOT NULL,              -- text/image/audio
    content TEXT NOT NULL,                   -- 测试内容
    created_at DATETIME(3),
    updated_at DATETIME(3),
    deleted_at DATETIME(3),

    INDEX idx_scene (scene),
    INDEX idx_deleted_at (deleted_at)
);
```

### 3.4 标签枚举值

| 值 | 显示名 | 说明 |
|------|--------|------|
| `excellent` | 优秀 | 效果很好，可以作为首选 |
| `good` | 良好 | 效果不错，可以使用 |
| `acceptable` | 可用 | 勉强可用，有改进空间 |
| `poor` | 不可用 | 效果差，不建议使用 |

## 四、API 接口设计

### 4.1 测试执行

```
POST /api/admin/model-test/run
```

请求：
```json
{
  "scene": "text",
  "input_content": "请写一个适合5岁儿童的关于友谊的小故事",
  "models": [
    { "provider_id": 1, "model_id": "gemini-2.0-flash" },
    { "provider_id": 5, "model_id": "qwen-max" }
  ]
}
```

响应：
```json
{
  "session_id": 1,
  "results": [
    {
      "id": 1,
      "provider_id": 1,
      "model_id": "gemini-2.0-flash",
      "output_content": "从前有一只小兔子...",
      "output_type": "text",
      "latency_ms": 1200,
      "status": "success"
    },
    {
      "id": 2,
      "provider_id": 5,
      "model_id": "qwen-max",
      "output_content": "在森林里住着...",
      "output_type": "text",
      "latency_ms": 800,
      "status": "success"
    }
  ]
}
```

### 4.2 评判保存

```
PUT /api/admin/model-test/results/:id/evaluate
```

请求：
```json
{
  "label": "excellent",
  "note": "故事情节完整，语言适合儿童"
}
```

### 4.3 测试会话管理

```
GET    /api/admin/model-test/sessions              # 列表（支持 scene、日期筛选）
GET    /api/admin/model-test/sessions/:id          # 详情
DELETE /api/admin/model-test/sessions/:id          # 删除
```

### 4.4 测试用例管理

```
GET    /api/admin/model-test/cases                 # 列表
POST   /api/admin/model-test/cases                 # 创建
PUT    /api/admin/model-test/cases/:id             # 更新
DELETE /api/admin/model-test/cases/:id             # 删除
POST   /api/admin/model-test/cases/from-session/:session_id  # 从会话创建
```

## 五、前端页面设计

### 5.1 测试工作台 (ModelTestBenchPage)

```
┌─────────────────────────────────────────────────────────────┐
│  模型对比测试                                                │
├─────────────────────────────────────────────────────────────┤
│  场景: [文本生成 ▼]                                          │
│                                                             │
│  选择模型: ☑ qwen-max  ☑ qwen-plus  ☑ gemini-2.0-flash ... │
│           [全选同场景] [清空]                                │
│                                                             │
│  测试输入:                                                   │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ [手动输入] [从用例选择]                              │   │
│  │ 请写一个适合5岁儿童的关于友谊的小故事...             │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  [开始测试]  [保存为用例]        布局: [2列 ▼]              │
├─────────────────────────────────────────────────────────────┤
│  测试结果（2×N 网格，垂直滚动）                              │
│  ┌─────────────────────┐  ┌─────────────────────┐          │
│  │ qwen-max      1.2s  │  │ qwen-plus     0.8s  │          │
│  ├─────────────────────┤  ├─────────────────────┤          │
│  │ 从前有一只小兔子... │  │ 在森林里住着...     │          │
│  ├─────────────────────┤  ├─────────────────────┤          │
│  │ [优秀▼] 备注:______ │  │ [良好▼] 备注:______ │          │
│  └─────────────────────┘  └─────────────────────┘          │
│  ┌─────────────────────┐  ┌─────────────────────┐          │
│  │ gemini-2.0    1.5s  │  │ gpt-4o        1.1s  │          │
│  ├─────────────────────┤  ├─────────────────────┤          │
│  │ 小明和小红是好...   │  │ 有一天阳光明媚...   │          │
│  ├─────────────────────┤  ├─────────────────────┤          │
│  │ [可用▼] 备注:______ │  │ [优秀▼] 备注:______ │          │
│  └─────────────────────┘  └─────────────────────┘          │
│                        ↓ 滚动查看更多                        │
├─────────────────────────────────────────────────────────────┤
│  [保存评判结果]                                              │
└─────────────────────────────────────────────────────────────┘
```

**布局选项：** 1列 / 2列 / 3列，默认 2 列

### 5.2 历史记录页面 (ModelTestHistoryPage)

```
┌─────────────────────────────────────────────────────────────┐
│  模型测试记录                                                │
├─────────────────────────────────────────────────────────────┤
│  [测试历史]  [测试用例]                                      │
├─────────────────────────────────────────────────────────────┤
│  筛选: 场景[全部▼]  日期[最近7天▼]  [搜索...]               │
├─────────────────────────────────────────────────────────────┤
│  ┌─────────────────────────────────────────────────────┐   │
│  │ #12  文本生成  2025-01-20 15:30                     │   │
│  │ 输入: 请写一个适合5岁儿童的关于友谊的小故事...       │   │
│  │ 模型: qwen-max(优秀), qwen-plus(良好), gemini(可用)  │   │
│  │                              [查看详情] [删除]       │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

## 六、后端并行调用设计

### 6.1 并行调用策略

```go
func (h *ModelTestHandler) RunTest(c *gin.Context) {
    // 使用 goroutine 并行调用所有模型
    results := make(chan TestResult, len(req.Models))
    ctx, cancel := context.WithTimeout(c.Request.Context(), 60*time.Second)
    defer cancel()

    for _, model := range req.Models {
        go func(m ModelSpec) {
            start := time.Now()
            output, err := h.callModel(ctx, req.Scene, req.InputContent, m)
            results <- TestResult{
                Model:   m,
                Output:  output,
                Error:   err,
                Latency: time.Since(start),
            }
        }(model)
    }

    // 收集所有结果
    collected := make([]TestResult, 0, len(req.Models))
    for i := 0; i < len(req.Models); i++ {
        collected = append(collected, <-results)
    }

    // 保存到数据库并返回
}
```

### 6.2 错误处理

| 场景 | 处理方式 |
|------|---------|
| 单个模型超时 | 该模型结果 status="timeout"，其他正常返回 |
| 单个模型报错 | 该模型结果 status="error" + error_message，其他正常返回 |
| 全部超时 | 返回错误，提示检查网络或 API Key |
| API Key 无效 | 该模型结果 status="error"，error_message="认证失败" |

## 七、文件变更清单

```
services/api/internal/
├── db/
│   └── models.go                  # 新增 ModelTestSession, ModelTestResult, ModelTestCase
├── handlers/
│   └── model_test.go              # 新增
└── routes/
    └── routes.go                  # 新增路由

services/admin/
├── pages/
│   ├── ModelTestBenchPage.tsx     # 新增
│   └── ModelTestHistoryPage.tsx   # 新增
├── src/api/
│   └── modelTestApi.ts            # 新增
├── components/
│   └── Sidebar.tsx                # 修改：新增菜单
└── App.tsx                        # 修改：新增路由
```

## 八、实现计划

### Phase 1：基础框架
- [ ] 数据库表创建（3 张表）
- [ ] 后端 CRUD API（会话、结果、用例）
- [ ] 前端页面骨架 + 路由 + 侧边栏

### Phase 2：测试工作台核心功能
- [ ] 模型多选组件
- [ ] 并行调用后端实现
- [ ] 结果网格展示（支持 1/2/3 列切换）
- [ ] 文本/图片/音频预览组件

### Phase 3：评判与持久化
- [ ] 标签下拉 + 备注输入
- [ ] 保存评判结果
- [ ] 保存为测试用例

### Phase 4：历史记录页面
- [ ] 历史列表 + 筛选
- [ ] 详情弹窗
- [ ] 测试用例管理
- [ ] 从用例跳转测试

### 后续扩展（不在本次范围）
- [ ] 自动评判模型配置
- [ ] 评判 AI 调用集成
- [ ] 测试报告导出
