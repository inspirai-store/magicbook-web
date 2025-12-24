# 设计文档：角色参考图生成与绘本一致性增强

## 概述

本设计文档描述了实现角色参考图生成、元数据记录和内容微调功能所需的技术变更。

---

## 1. 数据模型变更

### 1.1 新增 `CharacterProfile` 模型

**文件**: `go/internal/db/models.go`

```go
// CharacterProfile 角色形象库
type CharacterProfile struct {
    ID          uint           `gorm:"primarykey" json:"id"`
    Name        string         `gorm:"not null;size:64" json:"name"`        // 角色名称
    Description string         `gorm:"type:text" json:"description"`        // 角色描述
    ImageURL    string         `gorm:"size:512" json:"image_url"`           // 参考图 URL（对象存储）
    ImageKey    string         `gorm:"size:256" json:"image_key"`           // 对象存储 Key
    Traits      string         `gorm:"type:text" json:"traits"`             // 特征描述 JSON
    CreatorID   uint           `gorm:"not null;index" json:"creator_id"`    // 创建者
    BookID      *uint          `json:"book_id"`                             // 来源绘本 ID（可选）
    IsPublic    bool           `gorm:"default:false" json:"is_public"`      // 是否公开
    CreatedAt   time.Time      `json:"created_at"`
    UpdatedAt   time.Time      `json:"updated_at"`
    DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}
```

### 1.2 扩展 `Page` 类型增加生成元数据

**文件**: `core/src/types.ts`

```typescript
// 生成元数据
export interface GenerationMetadata {
  // 使用的模型
  text_model?: string;
  image_model?: string;
  audio_model?: string;
  
  // 提示词
  story_prompt?: string;        // 故事生成提示词（整体）
  image_prompt?: string;        // 图片提示词
  audio_prompt_cn?: string;     // 中文配音提示词
  audio_prompt_en?: string;     // 英文配音提示词
  
  // 角色参考图
  character_refs?: {
    character_id: number;
    character_name: string;
    image_url: string;
  }[];
  
  // 生成配置
  config?: {
    art_style?: string;
    aspect_ratio?: string;
    image_size?: string;
    voice_cn?: string;
    voice_en?: string;
  };
  
  // 时间戳
  generated_at?: string;
}

export interface Page {
  textCn: string;
  textEn: string;
  imagePrompt: string;
  imageUrl?: string;
  audioDataCn?: string;
  audioDataEn?: string;
  // 新增：生成元数据
  metadata?: GenerationMetadata;
}
```

### 1.3 扩展 `GenerationTask` 增加角色信息

**文件**: `go/internal/db/models.go`

```go
// GenerationTask 扩展字段
type GenerationTask struct {
    // ... 现有字段 ...
    
    // 新增：角色参考图 IDs（逗号分隔）
    CharacterIDs string `gorm:"size:256" json:"character_ids"`
    
    // 新增：是否已生成角色参考图
    CharactersGenerated bool `json:"characters_generated"`
}
```

---

## 2. AI Provider 接口扩展

### 2.1 新增参考图生成接口

**文件**: `go/internal/ai/provider.go`

```go
// ImageRequestWithRef 带参考图的图像生成请求
type ImageRequestWithRef struct {
    ImageRequest
    ReferenceImages []ReferenceImage `json:"reference_images"` // 参考图列表
}

// ReferenceImage 参考图
type ReferenceImage struct {
    Data     []byte `json:"data"`      // 图片二进制数据
    MimeType string `json:"mime_type"` // MIME 类型
    Role     string `json:"role"`      // 角色名称（可选）
}

// CharacterRequest 角色参考图生成请求
type CharacterRequest struct {
    Name        string `json:"name"`        // 角色名称
    Description string `json:"description"` // 角色描述
    ArtStyle    string `json:"art_style"`   // 画风
    Model       string `json:"model"`       // 模型名称
}

// CharacterResponse 角色参考图生成响应
type CharacterResponse struct {
    ImageBase64 string `json:"image_base64"`
    MimeType    string `json:"mime_type"`
    Traits      string `json:"traits"` // AI 提取的特征描述
}
```

### 2.2 扩展 Provider 接口

```go
type Provider interface {
    // ... 现有方法 ...
    
    // GenerateCharacterImage 生成角色参考图
    GenerateCharacterImage(ctx context.Context, req *CharacterRequest) (*CharacterResponse, error)
    
    // GenerateImageWithRef 使用参考图生成图像
    GenerateImageWithRef(ctx context.Context, req *ImageRequestWithRef) (*ImageResponse, error)
    
    // SupportsReferenceMode 是否支持原生参考图模式
    SupportsReferenceMode() bool
}
```

---

## 3. Gemini Provider 参考图模式实现

### 3.1 检测支持参考图的模型

**文件**: `go/internal/ai/gemini.go`

```go
// 支持参考图模式的模型列表
var referenceImageModels = map[string]bool{
    "gemini-3-pro-image-preview": true,
}

// SupportsReferenceMode 检查当前模型是否支持参考图模式
func (p *GeminiProvider) SupportsReferenceMode() bool {
    // 根据配置的默认图像模型判断
    return referenceImageModels[p.defaultImageModel]
}
```

### 3.2 参考图生成实现

```go
// GenerateImageWithRef 使用参考图生成图像（Gemini 实现）
func (p *GeminiProvider) GenerateImageWithRef(ctx context.Context, req *ImageRequestWithRef) (*ImageResponse, error) {
    model := req.Model
    if model == "" {
        model = "gemini-3-pro-image-preview"
    }
    
    // 构建 multipart 请求
    parts := []map[string]any{
        {"text": req.Prompt},
    }
    
    // 添加参考图
    for _, ref := range req.ReferenceImages {
        parts = append(parts, map[string]any{
            "inlineData": map[string]any{
                "mimeType": ref.MimeType,
                "data":     base64.StdEncoding.EncodeToString(ref.Data),
            },
        })
    }
    
    payload := map[string]any{
        "contents": []map[string]any{
            {"parts": parts},
        },
        "generationConfig": map[string]any{
            "responseModalities": []string{"TEXT", "IMAGE"},
            "imageConfig": map[string]any{
                "aspectRatio": req.AspectRatio,
                "imageSize":   "2K",
            },
        },
    }
    
    // 发送请求并解析响应
    // ...
}
```

---

## 4. Task Worker 生成流程变更

### 4.1 新增角色提取步骤

**文件**: `go/internal/worker/task_worker.go`

生成流程变更为：

1. **故事生成** (story) → 
2. **角色提取与参考图生成** (character) → 
3. **插图生成** (image，使用角色参考图) → 
4. **配音生成** (audio)

```go
// TaskStep 任务步骤常量 - 新增 character
const (
    TaskStepStory     = "story"
    TaskStepCharacter = "character" // 新增
    TaskStepImage     = "image"
    TaskStepAudio     = "audio"
)

// PartialResult 扩展
type PartialResult struct {
    Title      string                   `json:"title"`
    Pages      []map[string]interface{} `json:"pages"`
    Characters []CharacterInfo          `json:"characters"` // 新增：角色信息
    Metadata   GenerationMetadata       `json:"metadata"`   // 新增：全局元数据
}

// CharacterInfo 角色信息
type CharacterInfo struct {
    Name        string `json:"name"`
    Description string `json:"description"`
    ImageURL    string `json:"image_url"`
    ImageKey    string `json:"image_key"`
    ProfileID   uint   `json:"profile_id"` // 保存到角色库后的 ID
}
```

### 4.2 角色提取与生成逻辑

```go
// extractCharacters 从故事中提取角色
func (w *TaskWorker) extractCharacters(ctx context.Context, story *ai.StoryResponse) ([]CharacterInfo, error) {
    // 使用 AI 分析故事文本，提取主要角色
    prompt := fmt.Sprintf(`分析以下故事，提取主要角色信息（最多 3 个）。
    
故事内容：
%s

请返回 JSON 格式：
{
  "characters": [
    {
      "name": "角色名称",
      "description": "外貌、性格、特征的详细描述"
    }
  ]
}`, storyText)
    
    // 调用文本生成提取角色
    // ...
}

// generateCharacterImages 生成角色参考图
func (w *TaskWorker) generateCharacterImages(ctx context.Context, characters []CharacterInfo, artStyle string) error {
    for i, char := range characters {
        req := &ai.CharacterRequest{
            Name:        char.Name,
            Description: char.Description,
            ArtStyle:    artStyle,
        }
        
        resp, err := w.aiService.GenerateCharacterImage(ctx, req)
        if err != nil {
            return err
        }
        
        // 保存到对象存储
        imageKey := fmt.Sprintf("characters/%s.png", uuid.New().String())
        // ...
        
        characters[i].ImageURL = imageURL
        characters[i].ImageKey = imageKey
    }
    return nil
}
```

### 4.3 带参考图的插图生成

```go
// generatePageImage 生成单页插图（使用角色参考图）
func (w *TaskWorker) generatePageImage(ctx context.Context, page map[string]interface{}, characters []CharacterInfo, artStyle string) (*ai.ImageResponse, error) {
    prompt := page["imagePrompt"].(string)
    
    // 加载角色参考图
    var refs []ai.ReferenceImage
    for _, char := range characters {
        imageData, err := w.store.GetObject(ctx, w.cfg.MinIOBucket, char.ImageKey)
        if err != nil {
            continue
        }
        refs = append(refs, ai.ReferenceImage{
            Data:     imageData,
            MimeType: "image/png",
            Role:     char.Name,
        })
    }
    
    // 检查模型是否支持原生参考图模式
    if w.aiService.SupportsReferenceMode() && len(refs) > 0 {
        // 使用原生参考图模式
        req := &ai.ImageRequestWithRef{
            ImageRequest: ai.ImageRequest{
                Prompt: prompt,
                Style:  artStyle,
            },
            ReferenceImages: refs,
        }
        return w.aiService.GenerateImageWithRef(ctx, req)
    }
    
    // 降级：将角色描述嵌入提示词
    enhancedPrompt := w.enhancePromptWithCharacters(prompt, characters)
    req := &ai.ImageRequest{
        Prompt: enhancedPrompt,
        Style:  artStyle,
    }
    return w.aiService.GenerateImage(ctx, req)
}
```

---

## 5. 元数据记录

### 5.1 每页记录生成信息

```go
// recordPageMetadata 记录页面生成元数据
func (w *TaskWorker) recordPageMetadata(page map[string]interface{}, step string, model string, prompt string, characters []CharacterInfo) {
    metadata := page["metadata"]
    if metadata == nil {
        metadata = make(map[string]interface{})
    }
    m := metadata.(map[string]interface{})
    
    switch step {
    case "story":
        m["story_prompt"] = prompt
        m["text_model"] = model
    case "image":
        m["image_prompt"] = prompt
        m["image_model"] = model
        // 记录使用的角色参考图
        charRefs := make([]map[string]interface{}, 0)
        for _, c := range characters {
            charRefs = append(charRefs, map[string]interface{}{
                "character_id":   c.ProfileID,
                "character_name": c.Name,
                "image_url":      c.ImageURL,
            })
        }
        m["character_refs"] = charRefs
    case "audio_cn":
        m["audio_prompt_cn"] = prompt
        m["audio_model"] = model
    case "audio_en":
        m["audio_prompt_en"] = prompt
        m["audio_model"] = model
    }
    
    m["generated_at"] = time.Now().Format(time.RFC3339)
    page["metadata"] = m
}
```

---

## 6. API 接口设计

### 6.1 角色库管理

| 路由 | 方法 | 说明 |
|------|------|------|
| `/api/admin/characters` | GET | 获取角色库列表 |
| `/api/admin/characters` | POST | 创建角色 |
| `/api/admin/characters/:id` | GET | 获取角色详情 |
| `/api/admin/characters/:id` | PUT | 更新角色 |
| `/api/admin/characters/:id` | DELETE | 删除角色 |

### 6.2 单页重新生成

| 路由 | 方法 | 说明 |
|------|------|------|
| `/api/admin/books/:id/pages/:pageNum/regenerate` | POST | 重新生成指定页内容 |

**请求体**：
```json
{
  "type": "image",           // 重新生成类型：text, image, audio_cn, audio_en
  "prompt": "修改后的提示词",  // 可选，不传则使用原提示词
  "character_ids": [1, 2]     // 可选，指定使用的角色参考图
}
```

**响应**：
```json
{
  "success": true,
  "page": {
    "textCn": "...",
    "imageUrl": "...",
    "metadata": { ... }
  }
}
```

---

## 7. 前端组件设计

### 7.1 预览页面元数据显示

**文件**: `admin/components/PageMetadataPanel.tsx`

```tsx
interface PageMetadataPanelProps {
  page: Page;
  onEditPrompt: (type: 'text' | 'image' | 'audio_cn' | 'audio_en', newPrompt: string) => void;
  onRegenerate: (type: 'text' | 'image' | 'audio_cn' | 'audio_en') => void;
}

export function PageMetadataPanel({ page, onEditPrompt, onRegenerate }: PageMetadataPanelProps) {
  // 显示并编辑提示词
  // 显示使用的模型
  // 显示使用的角色参考图
  // 提供重新生成按钮
}
```

### 7.2 角色选择器

**文件**: `admin/components/CharacterPicker.tsx`

```tsx
interface CharacterPickerProps {
  selectedIds: number[];
  onSelect: (ids: number[]) => void;
}

export function CharacterPicker({ selectedIds, onSelect }: CharacterPickerProps) {
  // 显示角色库中的角色
  // 支持多选
  // 显示角色预览图
}
```

### 7.3 创建绘本时选择历史角色

**文件**: `admin/pages/CreateBookPage.tsx` 修改

新增步骤：在生成前可选择使用历史角色

```tsx
const [useExistingCharacters, setUseExistingCharacters] = useState(false);
const [selectedCharacterIds, setSelectedCharacterIds] = useState<number[]>([]);

// 创建任务时传入选中的角色 ID
const handleCreateBackgroundTask = async () => {
  const payload: CreateTaskRequest = {
    // ... 现有字段 ...
    character_ids: useExistingCharacters ? selectedCharacterIds : undefined,
  };
  // ...
};
```

---

## 8. 文件变更清单

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `go/internal/db/models.go` | 修改 | 新增 CharacterProfile 模型，扩展 GenerationTask |
| `go/internal/db/db.go` | 修改 | AutoMigrate 添加新模型 |
| `go/internal/ai/provider.go` | 修改 | 新增参考图相关请求/响应类型 |
| `go/internal/ai/gemini.go` | 修改 | 实现参考图生成方法 |
| `go/internal/worker/task_worker.go` | 修改 | 新增角色提取、参考图生成、元数据记录 |
| `go/internal/handlers/characters.go` | 新增 | 角色库 CRUD API |
| `go/internal/handlers/books.go` | 修改 | 新增单页重新生成 API |
| `go/internal/routes/routes.go` | 修改 | 注册新路由 |
| `core/src/types.ts` | 修改 | 新增 GenerationMetadata、CharacterProfile 类型 |
| `core/src/api/charactersApi.ts` | 新增 | 角色库 API 客户端 |
| `core/src/api/booksApi.ts` | 修改 | 新增单页重新生成 API |
| `admin/components/PageMetadataPanel.tsx` | 新增 | 页面元数据显示/编辑组件 |
| `admin/components/CharacterPicker.tsx` | 新增 | 角色选择器组件 |
| `admin/pages/CreateBookPage.tsx` | 修改 | 支持选择历史角色 |
| `admin/pages/EditBookPage.tsx` | 修改 | 预览时显示元数据并支持微调 |

---

## 9. 实现顺序建议

1. **Phase 1**: 数据模型 + 角色库基础功能
   - 新增 CharacterProfile 模型和迁移
   - 角色库 CRUD API
   - 前端角色库管理页面

2. **Phase 2**: 生成流程改造
   - 扩展 AI Provider 接口
   - 实现 Gemini 参考图生成
   - 修改 Task Worker 流程

3. **Phase 3**: 元数据记录
   - 扩展 Page 类型
   - 在生成过程中记录元数据
   - 更新对象存储结构

4. **Phase 4**: 预览微调功能
   - PageMetadataPanel 组件
   - 单页重新生成 API
   - 前端微调交互

---

设计看起来还好吗？如果没问题，我们可以继续创建任务清单。

