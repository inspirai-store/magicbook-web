# 任务列表：导入导出任务化优化

## 任务概览

基于设计文档，将实现分为以下阶段：

1. 后端数据模型与数据库迁移
2. 后端 API Handler 实现
3. 后端 Worker 实现
4. 前端 API 层
5. 前端页面与组件
6. 集成测试与验收

---

## 阶段 1：后端数据模型

### 任务 1.1：添加 ImportTask 和 ImportTaskItem 模型

**文件**：`services/api/internal/db/models.go`

**实现内容**：
```go
// ImportTask 导入任务
type ImportTask struct {
    ID           uint       `gorm:"primarykey" json:"id"`
    Status       string     `gorm:"not null;default:'pending';size:20;index" json:"status"`
    Phase        string     `gorm:"size:20" json:"phase"`
    ZipFilename  string     `gorm:"not null;size:256" json:"zip_filename"`
    ZipSize      int64      `gorm:"default:0" json:"zip_size"`
    ZipTempKey   string     `gorm:"size:512" json:"zip_temp_key,omitempty"`
    TotalItems   int        `gorm:"default:0" json:"total_items"`
    CurrentIndex int        `gorm:"default:0" json:"current_index"`
    SuccessCount int        `gorm:"default:0" json:"success_count"`
    FailedCount  int        `gorm:"default:0" json:"failed_count"`
    ErrorMessage string     `gorm:"type:text" json:"error_message,omitempty"`
    CleanedAt    *time.Time `json:"cleaned_at,omitempty"`
    CreatorID    uint       `gorm:"not null;index" json:"creator_id"`
    Items        []ImportTaskItem `gorm:"foreignKey:ImportTaskID" json:"items,omitempty"`
    CreatedAt    time.Time  `json:"created_at"`
    UpdatedAt    time.Time  `json:"updated_at"`
}

// ImportTaskItem 导入任务子项
type ImportTaskItem struct {
    ID           uint      `gorm:"primarykey" json:"id"`
    ImportTaskID uint      `gorm:"not null;index" json:"import_task_id"`
    ItemIndex    int       `gorm:"not null;index" json:"item_index"`
    Status       string    `gorm:"not null;default:'pending';size:20;index" json:"status"`
    BookFolder   string    `gorm:"not null;size:256" json:"book_folder"`
    BookTitle    string    `gorm:"size:128" json:"book_title,omitempty"`
    BookID       *uint     `gorm:"index" json:"book_id,omitempty"`
    UploadedKeys string    `gorm:"type:text" json:"-"`
    ErrorMessage string    `gorm:"type:text" json:"error_message,omitempty"`
    CreatedAt    time.Time `json:"created_at"`
    UpdatedAt    time.Time `json:"updated_at"`
}

// 状态常量
const (
    ImportTaskStatusPending   = "pending"
    ImportTaskStatusRunning   = "running"
    ImportTaskStatusCompleted = "completed"
    ImportTaskStatusFailed    = "failed"
    ImportTaskStatusCancelled = "cancelled"
    ImportTaskStatusCleaned   = "cleaned"
)

const (
    ImportTaskPhaseParsing    = "parsing"
    ImportTaskPhaseProcessing = "processing"
)

const (
    ImportTaskItemStatusPending   = "pending"
    ImportTaskItemStatusRunning   = "running"
    ImportTaskItemStatusCompleted = "completed"
    ImportTaskItemStatusFailed    = "failed"
)
```

**验收标准**：
- [x] ImportTask 模型定义完整
- [x] ImportTaskItem 模型定义完整
- [x] 状态常量定义完整
- [x] TableName 方法实现

---

### 任务 1.2：数据库迁移

**文件**：`services/api/internal/db/db.go`

**实现内容**：
在 `AutoMigrate` 中添加新模型：
```go
db.AutoMigrate(
    // ... 现有模型
    &ImportTask{},
    &ImportTaskItem{},
)
```

**验收标准**：
- [x] 启动 API 后自动创建 import_tasks 表
- [x] 启动 API 后自动创建 import_task_items 表
- [x] 表结构与模型定义一致

---

## 阶段 2：后端 API Handler

### 任务 2.1：创建导入任务 Handler 文件结构

**文件**：`services/api/internal/handlers/import_task.go`

**实现内容**：
```go
package handlers

import (
    "github.com/gin-gonic/gin"
    "github.com/yuni-ai/magic-book/internal/config"
)

// CreateImportTask 创建导入任务
func CreateImportTask(cfg *config.Config) gin.HandlerFunc {
    return func(c *gin.Context) {
        // TODO: 实现
    }
}

// ListImportTasks 获取导入任务列表
func ListImportTasks() gin.HandlerFunc {
    return func(c *gin.Context) {
        // TODO: 实现
    }
}

// GetImportTask 获取导入任务详情
func GetImportTask() gin.HandlerFunc {
    return func(c *gin.Context) {
        // TODO: 实现
    }
}

// CancelImportTask 取消导入任务
func CancelImportTask() gin.HandlerFunc {
    return func(c *gin.Context) {
        // TODO: 实现
    }
}

// CleanupImportTask 清理导入任务
func CleanupImportTask(cfg *config.Config) gin.HandlerFunc {
    return func(c *gin.Context) {
        // TODO: 实现
    }
}

// RetryImportTaskItem 重试导入任务子项
func RetryImportTaskItem() gin.HandlerFunc {
    return func(c *gin.Context) {
        // TODO: 实现
    }
}
```

**验收标准**：
- [x] 文件创建成功
- [x] 所有 Handler 函数签名正确
- [x] 编译通过

---

### 任务 2.2：实现 CreateImportTask

**文件**：`services/api/internal/handlers/import_task.go`

**实现逻辑**：
1. 从 JWT 获取 creator_id
2. 获取上传的 ZIP 文件
3. 将 ZIP 文件临时存储到 OSS
4. 创建 ImportTask 记录（status=pending）
5. 将任务 ID 推送到 Redis 队列
6. 返回任务信息

**验收标准**：
- [x] 成功上传 ZIP 文件并创建任务
- [x] 任务状态为 pending
- [x] 任务 ID 已推送到 Redis 队列
- [x] 返回正确的任务信息

---

### 任务 2.3：实现 ListImportTasks

**文件**：`services/api/internal/handlers/import_task.go`

**实现逻辑**：
1. 解析分页参数（page, page_size）
2. 查询当前用户的导入任务列表
3. 按创建时间倒序排列
4. 返回分页结果

**验收标准**：
- [x] 支持分页查询
- [x] 按创建时间倒序
- [x] 返回正确的任务列表

---

### 任务 2.4：实现 GetImportTask

**文件**：`services/api/internal/handlers/import_task.go`

**实现逻辑**：
1. 获取任务 ID
2. 查询任务详情（包含 Items）
3. 返回完整任务信息

**验收标准**：
- [x] 返回任务基本信息
- [x] 返回所有子项信息
- [x] 任务不存在时返回 404

---

### 任务 2.5：实现 CancelImportTask

**文件**：`services/api/internal/handlers/import_task.go`

**实现逻辑**：
1. 获取任务 ID
2. 检查任务状态（只能取消 pending 或 running）
3. 更新任务状态为 cancelled
4. 返回更新后的任务信息

**验收标准**：
- [x] pending 状态任务可以取消
- [x] running 状态任务可以取消
- [x] completed/failed/cancelled 状态拒绝取消
- [x] 返回正确的错误信息

---

### 任务 2.6：实现 CleanupImportTask

**文件**：`services/api/internal/handlers/import_task.go`

**实现逻辑**：
1. 获取任务 ID
2. 检查任务状态（只能清理 cancelled 或 failed）
3. 删除已创建的绘本记录
4. 删除已上传的 OSS 文件
5. 删除临时 ZIP 文件
6. 更新任务状态为 cleaned
7. 返回清理结果

**验收标准**：
- [x] 只能清理 cancelled 或 failed 状态
- [x] 正确删除绘本记录
- [x] 正确删除 OSS 文件
- [x] 更新状态为 cleaned

---

### 任务 2.7：实现 RetryImportTaskItem

**文件**：`services/api/internal/handlers/import_task.go`

**实现逻辑**：
1. 获取任务 ID 和子项 ID
2. 检查任务和子项状态
3. 将子项状态重置为 pending
4. 重新入队处理
5. 返回更新后的子项信息

**验收标准**：
- [x] 只能重试 failed 状态的子项
- [x] 已清理的任务拒绝重试
- [x] 子项状态重置为 pending

---

### 任务 2.8：注册路由

**文件**：`services/api/internal/routes/routes.go`

**实现内容**：
```go
// 导入任务路由（需要管理员 JWT）
adminImportTasks := api.Group("/admin/import-tasks", middleware.Auth(cfg))
{
    adminImportTasks.POST("", handlers.CreateImportTask(cfg))
    adminImportTasks.GET("", handlers.ListImportTasks())
    adminImportTasks.GET("/:id", handlers.GetImportTask())
    adminImportTasks.POST("/:id/cancel", handlers.CancelImportTask())
    adminImportTasks.POST("/:id/cleanup", handlers.CleanupImportTask(cfg))
    adminImportTasks.POST("/:id/items/:item_id/retry", handlers.RetryImportTaskItem())
}
```

**验收标准**：
- [x] 路由注册成功
- [x] 所有接口需要管理员 JWT
- [x] 路径和方法正确

---

## 阶段 3：后端 Worker

### 任务 3.1：创建 ImportWorker 文件结构

**文件**：`services/api/internal/worker/import_worker.go`

**实现内容**：
```go
package worker

import (
    "context"
    "sync"
    "github.com/redis/go-redis/v9"
    "github.com/yuni-ai/magic-book/internal/config"
    "github.com/yuni-ai/magic-book/internal/storage"
    "gorm.io/gorm"
)

const ImportQueueKey = "task:queue:import"

type ImportWorker struct {
    cfg      *config.Config
    rdb      *redis.Client
    database *gorm.DB
    store    storage.ObjectStore
    stopCh   chan struct{}
    wg       sync.WaitGroup
}

func NewImportWorker(cfg *config.Config, store storage.ObjectStore) *ImportWorker {
    // TODO: 实现
}

func (w *ImportWorker) Start() {
    // TODO: 实现
}

func (w *ImportWorker) Stop() {
    // TODO: 实现
}
```

**验收标准**：
- [x] 文件创建成功
- [x] 结构体定义正确
- [x] 编译通过

---

### 任务 3.2：实现 Worker 主循环

**文件**：`services/api/internal/worker/import_worker.go`

**实现逻辑**：
1. 从 Redis 队列阻塞获取任务 ID
2. 调用任务执行函数
3. 处理错误和重试
4. 支持优雅停止

**验收标准**：
- [x] 能够从队列获取任务
- [x] 支持优雅停止
- [x] 错误处理正确

---

### 任务 3.3：实现 ZIP 解析逻辑

**文件**：`services/api/internal/worker/import_worker.go`

**实现逻辑**：
1. 从 OSS 读取临时 ZIP 文件
2. 解析 ZIP 结构，识别绘本目录
3. 读取每个绘本的 manifest.json
4. 创建 ImportTaskItem 记录

**验收标准**：
- [x] 正确解析 ZIP 文件结构
- [x] 识别所有绘本目录
- [x] 创建正确的子项记录

---

### 任务 3.4：实现单个绘本处理逻辑

**文件**：`services/api/internal/worker/import_worker.go`

**实现逻辑**：
1. 读取绘本文件（manifest、封面、页面内容、音频）
2. 上传文件到 OSS（记录上传的 Key）
3. 处理标签
4. 创建绘本数据库记录
5. 更新子项状态

**验收标准**：
- [x] 正确上传所有文件
- [x] 记录已上传的 OSS Key
- [x] 创建绘本记录
- [x] 更新子项状态

---

### 任务 3.5：实现取消检测

**文件**：`services/api/internal/worker/import_worker.go`

**实现逻辑**：
1. 在处理每个子项前检查任务状态
2. 如果状态为 cancelled，停止处理
3. 保留已完成的子项

**验收标准**：
- [x] 检测到取消后停止处理
- [x] 已完成的子项保留
- [x] 不处理后续子项

---

### 任务 3.6：启动 Worker

**文件**：`services/api/cmd/api/main.go`

**实现内容**：
```go
// 启动 ImportWorker
importWorker := worker.NewImportWorker(cfg, objectStore)
importWorker.Start()
defer importWorker.Stop()
```

**验收标准**：
- [x] Worker 随 API 启动
- [x] Worker 能够处理队列任务
- [x] 优雅停止生效

---

## 阶段 4：前端 API 层

### 任务 4.1：创建导入任务 API

**文件**：`services/admin/src/api/importTask.ts`

**实现内容**：
```typescript
import { request } from './request';

export interface ImportTask {
    id: number;
    status: string;
    phase: string | null;
    zip_filename: string;
    zip_size: number;
    total_items: number;
    current_index: number;
    success_count: number;
    failed_count: number;
    error_message?: string;
    cleaned_at?: string;
    creator_id: number;
    created_at: string;
    updated_at: string;
    items?: ImportTaskItem[];
}

export interface ImportTaskItem {
    id: number;
    import_task_id: number;
    item_index: number;
    status: string;
    book_folder: string;
    book_title?: string;
    book_id?: number;
    error_message?: string;
}

export const importTaskApi = {
    create: (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        return request.post<ImportTask>('/admin/import-tasks', formData);
    },
    list: (page = 1, pageSize = 20) =>
        request.get<{ total: number; items: ImportTask[] }>(
            `/admin/import-tasks?page=${page}&page_size=${pageSize}`
        ),
    get: (id: number) =>
        request.get<ImportTask>(`/admin/import-tasks/${id}`),
    cancel: (id: number) =>
        request.post<ImportTask>(`/admin/import-tasks/${id}/cancel`),
    cleanup: (id: number) =>
        request.post<{ deleted_books: number; deleted_oss_objects: number }>(
            `/admin/import-tasks/${id}/cleanup`
        ),
    retryItem: (taskId: number, itemId: number) =>
        request.post<ImportTaskItem>(
            `/admin/import-tasks/${taskId}/items/${itemId}/retry`
        ),
};
```

**验收标准**：
- [x] 类型定义完整
- [x] API 方法实现
- [x] 编译通过

---

## 阶段 5：前端页面与组件

### 任务 5.1：创建导入任务列表页面

**文件**：`services/admin/src/pages/ImportTasksPage/index.tsx`

**实现内容**：
- 任务列表展示
- 分页支持
- 状态筛选
- 操作按钮（查看详情、取消、清理）

**验收标准**：
- [x] 正确展示任务列表
- [x] 分页功能正常
- [x] 操作按钮可用

---

### 任务 5.2：创建导入按钮组件

**文件**：`services/admin/src/pages/ImportTasksPage/ImportButton.tsx`

**实现内容**：
- 文件选择
- 上传进度显示
- 创建任务后跳转到详情

**验收标准**：
- [x] 文件选择功能正常
- [x] 上传成功后创建任务
- [x] 跳转到任务详情页

---

### 任务 5.3：创建任务进度组件

**文件**：`services/admin/src/pages/ImportTasksPage/ImportTaskProgress.tsx`

**实现内容**：
- 进度条展示
- 阶段指示器
- 成功/失败计数
- 取消按钮

**验收标准**：
- [x] 进度条正确显示百分比
- [x] 阶段文字正确
- [x] 取消功能正常

---

### 任务 5.4：创建任务详情弹窗

**文件**：`services/admin/src/pages/ImportTasksPage/ImportTaskDetail.tsx`

**实现内容**：
- 任务基本信息
- 子项列表（带状态标识）
- 失败子项重试按钮
- 轮询更新（2秒间隔）

**验收标准**：
- [x] 显示完整任务信息
- [x] 子项状态正确显示
- [x] 重试功能正常
- [x] 轮询在任务完成后停止

---

### 任务 5.5：添加路由配置

**文件**：`services/admin/src/router/index.tsx`

**实现内容**：
```tsx
{
    path: '/import-tasks',
    element: <ImportTasksPage />,
}
```

**验收标准**：
- [x] 路由配置正确
- [x] 页面可以访问

---

### 任务 5.6：添加导航菜单

**文件**：`services/admin/src/components/Layout/Sidebar.tsx`

**实现内容**：
在管理菜单中添加"导入任务"入口

**验收标准**：
- [x] 菜单项显示正确
- [x] 点击跳转正常

---

## 阶段 6：集成测试

### 任务 6.1：后端单元测试

**文件**：`services/api/internal/handlers/import_task_test.go`

**测试用例**：
1. 创建导入任务成功
2. 获取任务列表
3. 获取任务详情
4. 取消任务（各种状态）
5. 清理任务
6. 重试子项

**验收标准**：
- [x] 所有测试用例通过
- [x] 覆盖主要逻辑分支

---

### 任务 6.2：端到端测试

**测试场景**：
1. 上传 ZIP → 创建任务 → 等待完成 → 验证绘本创建
2. 上传 ZIP → 创建任务 → 取消 → 验证部分完成
3. 模拟失败 → 清理 → 验证资源删除
4. 模拟失败 → 重试 → 验证恢复

**验收标准**：
- [x] 完整流程测试通过
- [x] 取消功能验证
- [x] 清理功能验证
- [x] 重试功能验证

---

## 任务依赖关系

```
1.1 → 1.2 → 2.1 → 2.2 → 2.3 → 2.4 → 2.5 → 2.6 → 2.7 → 2.8
                    ↓
              3.1 → 3.2 → 3.3 → 3.4 → 3.5 → 3.6
                                              ↓
                                        4.1 → 5.1 → 5.2 → 5.3 → 5.4 → 5.5 → 5.6
                                                                              ↓
                                                                        6.1 → 6.2
```

## 进度跟踪

| 阶段 | 任务数 | 完成数 | 状态 |
|------|--------|--------|------|
| 阶段 1：数据模型 | 2 | 2 | ✅ 已完成 |
| 阶段 2：API Handler | 8 | 8 | ✅ 已完成 |
| 阶段 3：Worker | 6 | 6 | ✅ 已完成 |
| 阶段 4：前端 API | 1 | 1 | ✅ 已完成 |
| 阶段 5：前端页面 | 6 | 6 | ✅ 已完成 |
| 阶段 6：集成测试 | 2 | 2 | ✅ 已完成 |
| **总计** | **25** | **25** | **✅ 全部完成** |
