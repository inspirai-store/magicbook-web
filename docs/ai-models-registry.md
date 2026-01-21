# AI 模型注册表

> 最后更新：2026-01-20
>
> 本文档记录各 AI 提供商的最新可用模型，用于静态更新到数据库。

## 模型命名规范

### 重名处理策略

由于不同提供商的模型存储在同一数据库中，通过 `provider_id` 外键区分，**模型 ID 本身不会跨提供商冲突**。

同一提供商内部可能存在的命名相似情况：
- **别名模型**：如 `qwen-plus` 指向 `qwen-plus-latest`，两者功能相同
- **版本快照**：如 `qwen-plus-2025-12-01` 是特定日期的固定版本
- **建议**：只注册稳定版或最新版，避免注册过多快照版本

### 数据库唯一约束

已添加唯一索引 `idx_provider_model_scene (provider_id, model_id, scene)`，确保同一提供商下不会有重复的 (model_id, scene) 组合。

---

## Google Gemini

> API 文档：https://ai.google.dev/gemini-api/docs/models

### 文本模型 (scene: text)

| model_id | display_name | 描述 | 状态 |
|----------|-------------|------|------|
| `gemini-3-pro-preview` | Gemini 3 Pro Preview | 最智能的多模态理解模型，支持深度推理 | Preview |
| `gemini-3-flash-preview` | Gemini 3 Flash Preview | 平衡速度与智能的模型 | Preview |
| `gemini-2.5-pro` | Gemini 2.5 Pro | 高级推理模型，支持 100 万 token 上下文 | Stable |
| `gemini-2.5-flash` | Gemini 2.5 Flash | 性价比最高的通用模型 | Stable |

### 图片生成模型 (scene: image)

| model_id | display_name | 描述 | 状态 |
|----------|-------------|------|------|
| `gemini-3-pro-image-preview` | Nano Banana Pro | 专业级图片生成，支持 4K 输出、复杂文字渲染 | Preview |
| `gemini-2.5-flash-image` | Nano Banana | 快速图片生成，适合高并发场景 | Stable |

> **注意**：Nano Banana 是 Google 对图片生成模型的品牌名称
> - Nano Banana = gemini-2.5-flash-image
> - Nano Banana Pro = gemini-3-pro-image-preview

### 音频/TTS 模型 (scene: audio)

| model_id | display_name | 描述 | 状态 |
|----------|-------------|------|------|
| `gemini-2.5-pro-preview-tts` | Gemini 2.5 Pro TTS | 高质量文本转语音 | Preview |
| `gemini-2.5-flash-preview-tts` | Gemini 2.5 Flash TTS | 快速文本转语音 | Preview |

---

## OpenAI

> API 文档：https://platform.openai.com/docs/models

### 文本模型 (scene: text)

| model_id | display_name | 描述 | 状态 |
|----------|-------------|------|------|
| `gpt-5.2` | GPT-5.2 | 最新旗舰模型，支持 xhigh 推理级别 | Stable |
| `gpt-5.2-pro` | GPT-5.2 Pro | 扩展推理模型，适合复杂任务 | Stable |
| `gpt-5.2-codex` | GPT-5.2 Codex | 代码优化模型，适合智能体编程 | Stable |

### 图片生成模型 (scene: image)

| model_id | display_name | 描述 | 状态 |
|----------|-------------|------|------|
| `gpt-image-1` | GPT Image 1 | 多模态图片生成，支持 1536x1024 | Stable |
| `gpt-image-1.5` | GPT Image 1.5 | 增强版图片生成 | Stable |

> **注意**：`dall-e-2` 和 `dall-e-3` 将于 2026-05-12 废弃，建议使用 `gpt-image-1` 系列

### 音频/TTS 模型 (scene: audio)

| model_id | display_name | 描述 | 状态 |
|----------|-------------|------|------|
| `gpt-4o-mini-tts` | GPT-4o Mini TTS | 最新 TTS 模型，支持情感控制 | Stable |
| `tts-1-hd` | TTS HD | 高清语音合成 | Stable |

> **注意**：`tts-1` 是低成本选项，`gpt-4o-mini-tts` 是推荐选项

---

## 阿里千问 (Qwen)

> API 文档：https://help.aliyun.com/zh/model-studio/models
>
> Base URL: `https://dashscope.aliyuncs.com/api/v1`

### 文本模型 (scene: text)

| model_id | display_name | 描述 | 状态 |
|----------|-------------|------|------|
| `qwen3-max` | Qwen3 Max | 最强旗舰模型，智能体编程能力领先 | Stable |
| `qwen-plus-latest` | Qwen Plus | 均衡型模型，支持思考模式切换 | Stable |

> **别名说明**：
> - `qwen-plus` 等价于 `qwen-plus-latest`
> - `qwen3-max` 比 `qwen3-max-preview` 能力更强

### 图片生成模型 (scene: image)

| model_id | display_name | 描述 | 状态 |
|----------|-------------|------|------|
| `qwen-image-plus-2026-01-09` | 通义千问图像 Plus | qwen-image-max 的蒸馏加速版 | Stable |
| `qwen-image-edit` | 通义千问图像编辑 | 支持图生图、局部修改 | Stable |

### 音频/TTS 模型 (scene: audio)

| model_id | display_name | 描述 | 状态 |
|----------|-------------|------|------|
| `qwen3-tts-vc-realtime-2026-01-15` | Qwen3 TTS 声音复刻 | 实时语音合成，支持声音复刻 | Stable |
| `qwen3-tts-flash-realtime` | Qwen3 TTS Flash | 快速实时语音合成 | Stable |

> **TTS 功能说明**：
> - 声音复刻（vc）：基于参考音频复刻音色，需 10-20 秒音频样本
> - 声音设计（vd）：通过文本描述生成音色
> - 支持流式输入输出，可调节语速、语调、音量

---

## 数据库更新 SQL

```sql
-- 清理旧数据（可选）
-- DELETE FROM ai_models WHERE provider_id IN (SELECT id FROM ai_providers WHERE name IN ('gemini', 'openai', 'qwen'));

-- Google Gemini 模型
INSERT INTO ai_models (provider_id, model_id, display_name, description, scene, is_available, is_synced, created_at, updated_at)
SELECT p.id, m.model_id, m.display_name, m.description, m.scene, 1, 1, NOW(), NOW()
FROM ai_providers p
CROSS JOIN (
    -- 文本模型
    SELECT 'gemini-3-pro-preview' as model_id, 'Gemini 3 Pro Preview' as display_name, '最智能的多模态理解模型，支持深度推理' as description, 'text' as scene
    UNION ALL SELECT 'gemini-3-flash-preview', 'Gemini 3 Flash Preview', '平衡速度与智能的模型', 'text'
    UNION ALL SELECT 'gemini-2.5-pro', 'Gemini 2.5 Pro', '高级推理模型，支持100万token上下文', 'text'
    UNION ALL SELECT 'gemini-2.5-flash', 'Gemini 2.5 Flash', '性价比最高的通用模型', 'text'
    -- 图片模型
    UNION ALL SELECT 'gemini-3-pro-image-preview', 'Nano Banana Pro', '专业级图片生成，支持4K输出', 'image'
    UNION ALL SELECT 'gemini-2.5-flash-image', 'Nano Banana', '快速图片生成，适合高并发场景', 'image'
    -- 音频模型
    UNION ALL SELECT 'gemini-2.5-pro-preview-tts', 'Gemini 2.5 Pro TTS', '高质量文本转语音', 'audio'
    UNION ALL SELECT 'gemini-2.5-flash-preview-tts', 'Gemini 2.5 Flash TTS', '快速文本转语音', 'audio'
) m
WHERE p.name = 'gemini'
ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), description = VALUES(description), updated_at = NOW();

-- OpenAI 模型
INSERT INTO ai_models (provider_id, model_id, display_name, description, scene, is_available, is_synced, created_at, updated_at)
SELECT p.id, m.model_id, m.display_name, m.description, m.scene, 1, 1, NOW(), NOW()
FROM ai_providers p
CROSS JOIN (
    -- 文本模型
    SELECT 'gpt-5.2' as model_id, 'GPT-5.2' as display_name, '最新旗舰模型，支持xhigh推理级别' as description, 'text' as scene
    UNION ALL SELECT 'gpt-5.2-pro', 'GPT-5.2 Pro', '扩展推理模型，适合复杂任务', 'text'
    UNION ALL SELECT 'gpt-5.2-codex', 'GPT-5.2 Codex', '代码优化模型，适合智能体编程', 'text'
    -- 图片模型
    UNION ALL SELECT 'gpt-image-1', 'GPT Image 1', '多模态图片生成，支持1536x1024', 'image'
    UNION ALL SELECT 'gpt-image-1.5', 'GPT Image 1.5', '增强版图片生成', 'image'
    -- 音频模型
    UNION ALL SELECT 'gpt-4o-mini-tts', 'GPT-4o Mini TTS', '最新TTS模型，支持情感控制', 'audio'
    UNION ALL SELECT 'tts-1-hd', 'TTS HD', '高清语音合成', 'audio'
) m
WHERE p.name = 'openai'
ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), description = VALUES(description), updated_at = NOW();

-- 阿里千问模型
INSERT INTO ai_models (provider_id, model_id, display_name, description, scene, is_available, is_synced, created_at, updated_at)
SELECT p.id, m.model_id, m.display_name, m.description, m.scene, 1, 1, NOW(), NOW()
FROM ai_providers p
CROSS JOIN (
    -- 文本模型
    SELECT 'qwen3-max' as model_id, 'Qwen3 Max' as display_name, '最强旗舰模型，智能体编程能力领先' as description, 'text' as scene
    UNION ALL SELECT 'qwen-plus-latest', 'Qwen Plus', '均衡型模型，支持思考模式切换', 'text'
    -- 图片模型
    UNION ALL SELECT 'qwen-image-plus-2026-01-09', '通义千问图像 Plus', 'qwen-image-max的蒸馏加速版', 'image'
    UNION ALL SELECT 'qwen-image-edit', '通义千问图像编辑', '支持图生图、局部修改', 'image'
    -- 音频模型
    UNION ALL SELECT 'qwen3-tts-vc-realtime-2026-01-15', 'Qwen3 TTS 声音复刻', '实时语音合成，支持声音复刻', 'audio'
    UNION ALL SELECT 'qwen3-tts-flash-realtime', 'Qwen3 TTS Flash', '快速实时语音合成', 'audio'
) m
WHERE p.name = 'qwen'
ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), description = VALUES(description), updated_at = NOW();
```

---

## 更新日志

| 日期 | 变更内容 |
|------|---------|
| 2026-01-20 | 初始版本：添加 Gemini 3/2.5、OpenAI GPT-5.2、Qwen3 系列模型 |

---

## 参考链接

- [Google Gemini Models](https://ai.google.dev/gemini-api/docs/models)
- [Nano Banana Image Generation](https://ai.google.dev/gemini-api/docs/image-generation)
- [OpenAI Models](https://platform.openai.com/docs/models/)
- [OpenAI Image Generation](https://platform.openai.com/docs/guides/image-generation)
- [阿里云百炼模型列表](https://help.aliyun.com/zh/model-studio/models)
- [通义千问 TTS](https://help.aliyun.com/zh/model-studio/qwen-tts)
