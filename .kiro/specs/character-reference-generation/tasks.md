# 任务清单：角色参考图生成与绘本一致性增强

## Phase 1: 数据模型 + 角色库基础功能

### 任务 1.1: 新增 CharacterProfile 数据模型
- [ ] 在 `go/internal/db/models.go` 新增 `CharacterProfile` 结构体
- [ ] 定义字段：ID, Name, Description, ImageURL, ImageKey, Traits, CreatorID, BookID, IsPublic, CreatedAt, UpdatedAt, DeletedAt
- [ ] 在 `go/internal/db/db.go` 的 `AutoMigrate` 添加 `CharacterProfile`
- [ ] 扩展 `GenerationTask` 添加 `CharacterIDs` 和 `CharactersGenerated` 字段

### 任务 1.2: 角色库 CRUD API
- [ ] 创建 `go/internal/handlers/characters.go`
- [ ] 实现 `ListCharacters` - 获取角色列表（支持分页和筛选）
- [ ] 实现 `CreateCharacter` - 创建角色（支持上传图片）
- [ ] 实现 `GetCharacter` - 获取角色详情
- [ ] 实现 `UpdateCharacter` - 更新角色信息
- [ ] 实现 `DeleteCharacter` - 删除角色
- [ ] 在 `go/internal/routes/routes.go` 注册路由 `/api/admin/characters`

### 任务 1.3: 前端角色类型和 API
- [ ] 在 `core/src/types.ts` 新增 `CharacterProfile` 类型
- [ ] 在 `core/src/types.ts` 新增 `CharacterListResponse` 类型
- [ ] 创建 `core/src/api/charactersApi.ts` - 角色库 API 客户端
- [ ] 实现 `listCharacters`, `createCharacter`, `getCharacter`, `updateCharacter`, `deleteCharacter`
- [ ] 在 `core/src/index.ts` 导出新模块

### 任务 1.4: 前端角色库管理页面（可选，后续实现）
- [ ] 创建 `admin/pages/CharactersPage.tsx` - 角色库列表页
- [ ] 在 `admin/components/Sidebar.tsx` 添加"角色库"菜单项
- [ ] 在 `admin/App.tsx` 添加路由

---

## Phase 2: 生成流程改造

### 任务 2.1: 扩展 AI Provider 接口
- [ ] 在 `go/internal/ai/provider.go` 新增 `ReferenceImage` 结构体
- [ ] 在 `go/internal/ai/provider.go` 新增 `ImageRequestWithRef` 结构体
- [ ] 在 `go/internal/ai/provider.go` 新增 `CharacterRequest` 和 `CharacterResponse` 结构体
- [ ] 扩展 `Provider` 接口添加 `GenerateCharacterImage`, `GenerateImageWithRef`, `SupportsReferenceMode` 方法

### 任务 2.2: Gemini Provider 参考图模式实现
- [ ] 在 `go/internal/ai/gemini.go` 添加 `referenceImageModels` 模型列表
- [ ] 实现 `SupportsReferenceMode` 方法 - 检查模型是否支持参考图
- [ ] 实现 `GenerateCharacterImage` 方法 - 生成角色参考图
- [ ] 实现 `GenerateImageWithRef` 方法 - 使用参考图生成插图
- [ ] 按照 `docs/go-image-gen.md` 的格式构建 multipart 请求

### 任务 2.3: AI Service 层适配
- [ ] 在 `go/internal/ai/service.go` 添加 `GenerateCharacterImage` 方法
- [ ] 在 `go/internal/ai/service.go` 添加 `GenerateImageWithRef` 方法
- [ ] 在 `go/internal/ai/service.go` 添加 `SupportsReferenceMode` 方法

### 任务 2.4: Task Worker 角色提取步骤
- [ ] 在 `go/internal/db/models.go` 新增 `TaskStepCharacter = "character"` 常量
- [ ] 在 `go/internal/worker/task_worker.go` 新增 `CharacterInfo` 结构体
- [ ] 扩展 `PartialResult` 添加 `Characters` 字段
- [ ] 实现 `extractCharacters` 方法 - 使用 AI 从故事中提取角色信息
- [ ] 实现 `generateCharacterImages` 方法 - 为每个角色生成参考图
- [ ] 实现 `saveCharacterToLibrary` 方法 - 保存角色到库（可选）

### 任务 2.5: Task Worker 参考图生成流程
- [ ] 修改 `doGeneration` 方法，在故事生成后添加角色提取步骤
- [ ] 实现 `generatePageImage` 方法 - 带参考图的插图生成
- [ ] 实现 `enhancePromptWithCharacters` 方法 - 降级方案，将角色描述嵌入提示词
- [ ] 支持从请求中读取已选择的历史角色 ID

---

## Phase 3: 元数据记录

### 任务 3.1: 扩展 Page 类型
- [ ] 在 `core/src/types.ts` 新增 `GenerationMetadata` 接口
- [ ] 定义字段：text_model, image_model, audio_model, story_prompt, image_prompt, audio_prompt_cn, audio_prompt_en, character_refs, config, generated_at
- [ ] 扩展 `Page` 接口添加 `metadata?: GenerationMetadata` 字段

### 任务 3.2: Worker 记录元数据
- [ ] 在 `go/internal/worker/task_worker.go` 实现 `recordPageMetadata` 方法
- [ ] 在故事生成步骤记录 story_prompt 和 text_model
- [ ] 在图片生成步骤记录 image_prompt, image_model, character_refs
- [ ] 在配音生成步骤记录 audio_prompt_cn, audio_prompt_en, audio_model
- [ ] 记录生成时间戳 generated_at

### 任务 3.3: 对象存储元数据持久化
- [ ] 修改 `uploadContent` 方法，将 metadata 包含在 page JSON 中
- [ ] 确保从对象存储读取时能正确解析 metadata

---

## Phase 4: 预览微调功能

### 任务 4.1: 单页重新生成 API
- [ ] 在 `go/internal/handlers/books.go` 新增 `RegeneratePageContent` 处理函数
- [ ] 支持重新生成类型：text, image, audio_cn, audio_en
- [ ] 支持自定义提示词（可选）
- [ ] 支持指定角色参考图 IDs（可选）
- [ ] 重新生成后更新对象存储中的内容
- [ ] 在 `go/internal/routes/routes.go` 注册路由 `POST /api/admin/books/:id/pages/:pageNum/regenerate`

### 任务 4.2: 前端重新生成 API
- [ ] 在 `core/src/api/booksApi.ts` 新增 `regeneratePageContent` 方法
- [ ] 在 `core/src/types.ts` 新增 `RegeneratePageRequest` 和 `RegeneratePageResponse` 类型

### 任务 4.3: PageMetadataPanel 组件
- [ ] 创建 `admin/components/PageMetadataPanel.tsx`
- [ ] 显示当前页使用的提示词（可编辑）
- [ ] 显示使用的模型信息
- [ ] 显示使用的角色参考图（带预览）
- [ ] 提供"重新生成"按钮（文本/图片/中文配音/英文配音）
- [ ] 重新生成时显示 loading 状态

### 任务 4.4: CharacterPicker 组件
- [ ] 创建 `admin/components/CharacterPicker.tsx`
- [ ] 从 API 加载角色库列表
- [ ] 支持多选角色
- [ ] 显示角色预览图和名称
- [ ] 支持搜索过滤

### 任务 4.5: 创建绘本页面支持选择历史角色
- [ ] 修改 `admin/pages/CreateBookPage.tsx`
- [ ] 新增"使用历史角色"开关
- [ ] 条件显示 CharacterPicker 组件
- [ ] 创建任务时传入选中的 character_ids
- [ ] 在 `core/src/types.ts` 扩展 `CreateTaskRequest` 添加 `character_ids` 字段

### 任务 4.6: 编辑/预览页面支持微调
- [ ] 修改 `admin/pages/EditBookPage.tsx` 或预览组件
- [ ] 集成 PageMetadataPanel 组件
- [ ] 支持展开/收起元数据面板
- [ ] 重新生成成功后刷新页面内容

---

## 依赖关系

```
Phase 1 (数据模型 + 角色库)
    ├── 任务 1.1 → 任务 1.2
    ├── 任务 1.2 → 任务 1.3
    └── 任务 1.3 → 任务 1.4

Phase 2 (生成流程改造) ← 依赖 Phase 1
    ├── 任务 2.1 → 任务 2.2
    ├── 任务 2.2 → 任务 2.3
    ├── 任务 2.3 → 任务 2.4
    └── 任务 2.4 → 任务 2.5

Phase 3 (元数据记录) ← 依赖 Phase 2
    ├── 任务 3.1 (独立)
    ├── 任务 3.2 ← 依赖 任务 3.1
    └── 任务 3.3 ← 依赖 任务 3.2

Phase 4 (预览微调) ← 依赖 Phase 3
    ├── 任务 4.1 → 任务 4.2
    ├── 任务 4.2 → 任务 4.3
    ├── 任务 4.3 → 任务 4.6
    ├── 任务 4.4 → 任务 4.5
    └── 任务 4.5, 4.6 (并行)
```

---

## 估算工时

| Phase | 任务数 | 预估工时 |
|-------|--------|----------|
| Phase 1 | 4 | 4-6 小时 |
| Phase 2 | 5 | 8-12 小时 |
| Phase 3 | 3 | 2-4 小时 |
| Phase 4 | 6 | 6-10 小时 |
| **总计** | **18** | **20-32 小时** |

---

任务清单创建完成。是否开始实现？如果是，我将从 Phase 1 的任务 1.1 开始。

