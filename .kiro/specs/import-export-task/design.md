# 设计文档：导入导出任务化优化

## 概述

本文档描述将绘本导入功能从同步执行改造为异步任务模式的技术设计方案。

## 架构设计

### 整体架构

```
┌─────────────────────────────────────────────────────────────────┐
│                        Admin Frontend                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐   │
│  │ ImportButton │  │ TaskProgress │  │ ImportTaskList       │   │
│  │              │──▶│ (轮询更新)   │  │ (历史记录/清理/重试) │   │
│  └──────────────┘  └──────────────┘  └──────────────────────┘   │
└────────────────────────────┬────────────────────────────────────┘
                             │ HTTP API
┌────────────────────────────▼────────────────────────────────────┐
│                         API Server                               │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                  Import Task Handler                      │   │
│  │  • POST /import-tasks     创建导入任务                    │   │
│  │  • GET  /import-tasks     获取任务列表                    │   │
│  │  • GET  /import-tasks/:id 获取任务详情                    │   │
│  │  • POST /import-tasks/:id/cancel 取消任务                 │   │
│  │  • POST /import-tasks/:id/cleanup 清理任务                │   │
│  │  • POST /import-tasks/:id/items/:item_id/retry 重试子项   │   │
│  └──────────────────────────────────────────────────────────┘   │
└────────────────────────────┬────────────────────────────────────┘
                             │ Redis Queue
┌────────────────────────────▼────────────────────────────────────┐
│                      Import Worker                               │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                     处理流程                              │   │
│  │  1. 从 Redis 队列获取任务 ID                              │   │
│  │  2. 解析 ZIP 文件 → 更新阶段为 "parsing"                  │   │
│  │  3. 创建子任务项（每个绘本一个）                          │   │
│  │  4. 顺序处理每个子任务：                                   │   │
│  │     - 上传文件到 OSS → "uploading"                        │   │
│  │     - 创建数据库记录 → "creating"                         │   │
│  │  5. 完成或失败 → 更新最终状态                             │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### 状态流转

```
                    ┌──────────────────────────────────────────┐
                    │                                          │
                    ▼                                          │
┌─────────┐     ┌─────────┐     ┌───────────┐     ┌──────────┐│
│ pending │────▶│ running │────▶│ completed │     │ cancelled││
└─────────┘     └─────────┘     └───────────┘     └──────────┘│
                    │                                   ▲      │
                    │           ┌────────┐              │      │
                    └──────────▶│ failed │──────────────┘      │
                                └────────┘              (用户取消)
                                    │
                                    ▼
                               ┌─────────┐
                               │ cleaned │
                               └─────────┘
```

### 阶段定义

| 阶段 | 英文标识 | 说明 |
|------|----------|------|
| 等待中 | `pending` | 任务已创建，等待 Worker 处理 |
| 解析文件 | `parsing` | 正在解析 ZIP 文件结构 |
| 处理绘本 | `processing` | 正在处理绘本（上传+创建） |
| 已完成 | `completed` | 所有绘本处理完成 |
| 已失败 | `failed` | 任务执行失败 |
| 已取消 | `cancelled` | 用户取消任务 |
| 已清理 | `cleaned` | 已清理上传的文件和数据 |

## 数据库设计

### ImportTask 表

```sql
CREATE TABLE import_tasks (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    status          VARCHAR(20) NOT NULL DEFAULT 'pending',   -- 任务状态
    phase           VARCHAR(20) DEFAULT NULL,                 -- 当前阶段：parsing, processing

    -- 文件信息
    zip_filename    VARCHAR(256) NOT NULL,                    -- ZIP 文件名
    zip_size        BIGINT UNSIGNED DEFAULT 0,                -- ZIP 文件大小（字节）
    zip_temp_key    VARCHAR(512) DEFAULT NULL,                -- ZIP 临时存储 Key（可选）

    -- 进度信息
    total_items     INT UNSIGNED DEFAULT 0,                   -- 总绘本数量
    current_index   INT UNSIGNED DEFAULT 0,                   -- 当前处理索引
    success_count   INT UNSIGNED DEFAULT 0,                   -- 成功数量
    failed_count    INT UNSIGNED DEFAULT 0,                   -- 失败数量

    -- 错误信息
    error_message   TEXT DEFAULT NULL,                        -- 错误信息

    -- 清理信息
    cleaned_at      DATETIME DEFAULT NULL,                    -- 清理时间

    -- 创建者
    creator_id      BIGINT UNSIGNED NOT NULL,                 -- 创建者（管理员 ID）

    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_status (status),
    INDEX idx_creator (creator_id),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### ImportTaskItem 表

```sql
CREATE TABLE import_task_items (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    import_task_id  BIGINT UNSIGNED NOT NULL,                 -- 关联 import_tasks.id
    item_index      INT UNSIGNED NOT NULL,                    -- 在任务中的序号（0-based）
    status          VARCHAR(20) NOT NULL DEFAULT 'pending',   -- pending, running, completed, failed

    -- 绘本信息
    book_folder     VARCHAR(256) NOT NULL,                    -- ZIP 中的文件夹路径
    book_title      VARCHAR(128) DEFAULT NULL,                -- 绘本标题（从 manifest 解析）

    -- 结果引用
    book_id         BIGINT UNSIGNED DEFAULT NULL,             -- 创建的绘本 ID

    -- OSS 资源追踪（用于清理）
    uploaded_keys   TEXT DEFAULT NULL,                        -- 已上传的 OSS Key 列表（JSON 数组）

    -- 错误信息
    error_message   TEXT DEFAULT NULL,                        -- 错误信息

    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_task (import_task_id),
    INDEX idx_status (status),

    FOREIGN KEY (import_task_id) REFERENCES import_tasks(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### GORM 模型定义

```go
// ImportTask 导入任务
type ImportTask struct {
    ID           uint       `gorm:"primarykey" json:"id"`
    Status       string     `gorm:"not null;default:'pending';size:20;index" json:"status"`
    Phase        string     `gorm:"size:20" json:"phase"`

    // 文件信息
    ZipFilename  string     `gorm:"not null;size:256" json:"zip_filename"`
    ZipSize      int64      `gorm:"default:0" json:"zip_size"`
    ZipTempKey   string     `gorm:"size:512" json:"zip_temp_key,omitempty"`

    // 进度信息
    TotalItems   int        `gorm:"default:0" json:"total_items"`
    CurrentIndex int        `gorm:"default:0" json:"current_index"`
    SuccessCount int        `gorm:"default:0" json:"success_count"`
    FailedCount  int        `gorm:"default:0" json:"failed_count"`

    // 错误信息
    ErrorMessage string     `gorm:"type:text" json:"error_message,omitempty"`

    // 清理信息
    CleanedAt    *time.Time `json:"cleaned_at,omitempty"`

    // 创建者
    CreatorID    uint       `gorm:"not null;index" json:"creator_id"`

    // 关联
    Items        []ImportTaskItem `gorm:"foreignKey:ImportTaskID" json:"items,omitempty"`

    CreatedAt    time.Time  `json:"created_at"`
    UpdatedAt    time.Time  `json:"updated_at"`
}

// ImportTaskItem 导入任务子项
type ImportTaskItem struct {
    ID           uint       `gorm:"primarykey" json:"id"`
    ImportTaskID uint       `gorm:"not null;index" json:"import_task_id"`
    ItemIndex    int        `gorm:"not null;index" json:"item_index"`
    Status       string     `gorm:"not null;default:'pending';size:20;index" json:"status"`

    // 绘本信息
    BookFolder   string     `gorm:"not null;size:256" json:"book_folder"`
    BookTitle    string     `gorm:"size:128" json:"book_title,omitempty"`

    // 结果引用
    BookID       *uint      `gorm:"index" json:"book_id,omitempty"`

    // OSS 资源追踪
    UploadedKeys string     `gorm:"type:text" json:"-"` // JSON 数组，不返回前端

    // 错误信息
    ErrorMessage string     `gorm:"type:text" json:"error_message,omitempty"`

    CreatedAt    time.Time  `json:"created_at"`
    UpdatedAt    time.Time  `json:"updated_at"`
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

// 阶段常量
const (
    ImportTaskPhaseParsing    = "parsing"
    ImportTaskPhaseProcessing = "processing"
)

// 子项状态常量
const (
    ImportTaskItemStatusPending   = "pending"
    ImportTaskItemStatusRunning   = "running"
    ImportTaskItemStatusCompleted = "completed"
    ImportTaskItemStatusFailed    = "failed"
)
```

## API 设计

### 1. 创建导入任务

```
POST /api/admin/import-tasks
Content-Type: multipart/form-data
Authorization: Bearer <admin_jwt>

file: <zip_file>
```

**响应：**
```json
{
    "id": 1,
    "status": "pending",
    "zip_filename": "books_export.zip",
    "zip_size": 1048576,
    "created_at": "2024-01-15T10:30:00Z"
}
```

### 2. 获取任务列表

```
GET /api/admin/import-tasks?page=1&page_size=20
Authorization: Bearer <admin_jwt>
```

**响应：**
```json
{
    "total": 15,
    "items": [
        {
            "id": 1,
            "status": "completed",
            "phase": null,
            "zip_filename": "books_export.zip",
            "zip_size": 1048576,
            "total_items": 5,
            "success_count": 4,
            "failed_count": 1,
            "created_at": "2024-01-15T10:30:00Z",
            "updated_at": "2024-01-15T10:35:00Z"
        }
    ]
}
```

### 3. 获取任务详情

```
GET /api/admin/import-tasks/:id
Authorization: Bearer <admin_jwt>
```

**响应：**
```json
{
    "id": 1,
    "status": "running",
    "phase": "processing",
    "zip_filename": "books_export.zip",
    "zip_size": 1048576,
    "total_items": 5,
    "current_index": 2,
    "success_count": 2,
    "failed_count": 0,
    "creator_id": 1,
    "created_at": "2024-01-15T10:30:00Z",
    "updated_at": "2024-01-15T10:32:00Z",
    "items": [
        {
            "id": 1,
            "item_index": 0,
            "status": "completed",
            "book_folder": "小猪佩奇的冒险",
            "book_title": "小猪佩奇的冒险",
            "book_id": 101
        },
        {
            "id": 2,
            "item_index": 1,
            "status": "completed",
            "book_folder": "熊出没",
            "book_title": "熊出没之森林保卫战",
            "book_id": 102
        },
        {
            "id": 3,
            "item_index": 2,
            "status": "running",
            "book_folder": "汪汪队立大功",
            "book_title": "汪汪队立大功"
        },
        {
            "id": 4,
            "item_index": 3,
            "status": "pending",
            "book_folder": "超级飞侠"
        },
        {
            "id": 5,
            "item_index": 4,
            "status": "pending",
            "book_folder": "海底小纵队"
        }
    ]
}
```

### 4. 取消任务

```
POST /api/admin/import-tasks/:id/cancel
Authorization: Bearer <admin_jwt>
```

**响应：**
```json
{
    "message": "任务已取消",
    "id": 1,
    "status": "cancelled"
}
```

### 5. 清理任务

```
POST /api/admin/import-tasks/:id/cleanup
Authorization: Bearer <admin_jwt>
```

**响应：**
```json
{
    "message": "清理完成",
    "id": 1,
    "status": "cleaned",
    "deleted_books": 2,
    "deleted_oss_objects": 15,
    "cleaned_at": "2024-01-15T11:00:00Z"
}
```

### 6. 重试失败子项

```
POST /api/admin/import-tasks/:id/items/:item_id/retry
Authorization: Bearer <admin_jwt>
```

**响应：**
```json
{
    "message": "子项已重新加入队列",
    "item_id": 3,
    "status": "pending"
}
```

## Worker 设计

### ImportWorker 实现

```go
// ImportWorker 导入任务执行器
type ImportWorker struct {
    cfg      *config.Config
    rdb      *redis.Client
    database *gorm.DB
    store    storage.ObjectStore
    stopCh   chan struct{}
    wg       sync.WaitGroup
}

const ImportQueueKey = "task:queue:import"

// Start 启动导入任务 worker
func (w *ImportWorker) Start() {
    log.Printf("📦 Import Worker 启动")
    w.wg.Add(1)
    go w.run()
}

func (w *ImportWorker) run() {
    defer w.wg.Done()

    for {
        select {
        case <-w.stopCh:
            return
        default:
            ctx := context.Background()
            result, err := w.rdb.BLPop(ctx, 5*time.Second, ImportQueueKey).Result()
            if err != nil {
                if err == redis.Nil {
                    continue
                }
                log.Printf("📦 Import Worker 获取任务失败: %v", err)
                time.Sleep(time.Second)
                continue
            }

            taskID, _ := strconv.ParseUint(result[1], 10, 32)
            if err := w.executeImportTask(ctx, uint(taskID)); err != nil {
                log.Printf("📦 Import Worker 执行任务 %d 失败: %v", taskID, err)
            }
        }
    }
}

func (w *ImportWorker) executeImportTask(ctx context.Context, taskID uint) error {
    var task db.ImportTask
    if err := w.database.First(&task, taskID).Error; err != nil {
        return err
    }

    // 检查是否已取消
    if task.Status == db.ImportTaskStatusCancelled {
        return nil
    }

    // 标记为 running
    task.Status = db.ImportTaskStatusRunning
    task.Phase = db.ImportTaskPhaseParsing
    w.database.Save(&task)

    // 1. 解析 ZIP 文件（从临时存储获取）
    // 2. 创建子任务项
    // 3. 顺序处理每个子项
    // 4. 更新最终状态

    return w.processImport(ctx, &task)
}
```

### 处理流程伪代码

```go
func (w *ImportWorker) processImport(ctx context.Context, task *db.ImportTask) error {
    // 阶段 1：解析 ZIP
    task.Phase = db.ImportTaskPhaseParsing
    w.database.Save(task)

    zipData, err := w.store.GetObject(ctx, w.cfg.MinIOBucket, task.ZipTempKey)
    if err != nil {
        return w.failTask(task, "读取 ZIP 文件失败")
    }

    bookFolders, err := parseZipForBooks(zipData)
    if err != nil {
        return w.failTask(task, "解析 ZIP 失败")
    }

    // 创建子任务项
    items := make([]db.ImportTaskItem, len(bookFolders))
    for i, folder := range bookFolders {
        items[i] = db.ImportTaskItem{
            ImportTaskID: task.ID,
            ItemIndex:    i,
            Status:       db.ImportTaskItemStatusPending,
            BookFolder:   folder.Path,
            BookTitle:    folder.Title,
        }
    }
    w.database.Create(&items)

    task.TotalItems = len(items)
    task.Phase = db.ImportTaskPhaseProcessing
    w.database.Save(task)

    // 阶段 2：处理每个绘本
    for i, item := range items {
        // 检查取消
        if w.isTaskCancelled(task.ID) {
            return nil
        }

        task.CurrentIndex = i
        w.database.Save(task)

        item.Status = db.ImportTaskItemStatusRunning
        w.database.Save(&item)

        // 处理单个绘本
        bookID, uploadedKeys, err := w.processSingleBook(ctx, task, &item, zipData)

        item.UploadedKeys = toJSON(uploadedKeys)
        if err != nil {
            item.Status = db.ImportTaskItemStatusFailed
            item.ErrorMessage = err.Error()
            task.FailedCount++
        } else {
            item.Status = db.ImportTaskItemStatusCompleted
            item.BookID = &bookID
            task.SuccessCount++
        }
        w.database.Save(&item)
        w.database.Save(task)
    }

    // 完成
    return w.finishTask(task)
}
```

## 前端设计

### 组件结构

```
src/pages/ImportTasksPage/
├── index.tsx                 # 页面主组件
├── ImportButton.tsx          # 导入按钮（触发文件选择）
├── ImportTaskList.tsx        # 任务列表
├── ImportTaskProgress.tsx    # 任务进度（轮询更新）
├── ImportTaskDetail.tsx      # 任务详情弹窗
└── hooks/
    ├── useImportTasks.ts     # 任务列表 hook
    └── useImportTaskDetail.ts # 任务详情 hook（含轮询）
```

### 进度展示设计

```tsx
// ImportTaskProgress.tsx
interface ImportTaskProgressProps {
    task: ImportTask;
}

function ImportTaskProgress({ task }: ImportTaskProgressProps) {
    const percent = task.total_items > 0
        ? Math.round((task.current_index / task.total_items) * 100)
        : 0;

    return (
        <div className="import-progress">
            <div className="phase-indicator">
                {task.phase === 'parsing' && '📂 解析文件中...'}
                {task.phase === 'processing' && '📦 处理绘本中...'}
            </div>

            <Progress percent={percent} />

            <div className="stats">
                <span>总计: {task.total_items}</span>
                <span className="success">成功: {task.success_count}</span>
                <span className="failed">失败: {task.failed_count}</span>
            </div>

            {task.status === 'running' && (
                <Button danger onClick={onCancel}>取消</Button>
            )}
        </div>
    );
}
```

### 轮询策略

```typescript
// useImportTaskDetail.ts
function useImportTaskDetail(taskId: number) {
    const [task, setTask] = useState<ImportTask | null>(null);

    useEffect(() => {
        if (!taskId) return;

        const fetchTask = async () => {
            const data = await api.getImportTask(taskId);
            setTask(data);
        };

        fetchTask();

        // 任务进行中时每 2 秒轮询
        const shouldPoll = task?.status === 'pending' || task?.status === 'running';
        if (shouldPoll) {
            const interval = setInterval(fetchTask, 2000);
            return () => clearInterval(interval);
        }
    }, [taskId, task?.status]);

    return task;
}
```

## 清理逻辑设计

### 清理流程

```go
func (h *ImportTaskHandler) Cleanup(c *gin.Context) {
    taskID := c.Param("id")

    var task db.ImportTask
    if err := db.DB.Preload("Items").First(&task, taskID).Error; err != nil {
        c.JSON(404, gin.H{"error": "任务不存在"})
        return
    }

    // 只能清理 cancelled 或 failed 状态的任务
    if task.Status != db.ImportTaskStatusCancelled &&
       task.Status != db.ImportTaskStatusFailed {
        c.JSON(400, gin.H{"error": "只能清理已取消或已失败的任务"})
        return
    }

    deletedBooks := 0
    deletedObjects := 0

    for _, item := range task.Items {
        // 删除已创建的绘本
        if item.BookID != nil {
            if err := db.DB.Delete(&db.Book{}, *item.BookID).Error; err == nil {
                deletedBooks++
            }
        }

        // 删除已上传的 OSS 对象
        var keys []string
        json.Unmarshal([]byte(item.UploadedKeys), &keys)
        for _, key := range keys {
            if err := objectStore.RemoveObject(ctx, cfg.MinIOBucket, key); err == nil {
                deletedObjects++
            }
        }
    }

    // 删除临时 ZIP 文件
    if task.ZipTempKey != "" {
        objectStore.RemoveObject(ctx, cfg.MinIOBucket, task.ZipTempKey)
    }

    // 更新任务状态
    now := time.Now()
    task.Status = db.ImportTaskStatusCleaned
    task.CleanedAt = &now
    db.DB.Save(&task)

    c.JSON(200, gin.H{
        "message":             "清理完成",
        "id":                  task.ID,
        "status":              task.Status,
        "deleted_books":       deletedBooks,
        "deleted_oss_objects": deletedObjects,
        "cleaned_at":          task.CleanedAt,
    })
}
```

## 文件变更清单

### 后端文件

| 文件 | 操作 | 说明 |
|------|------|------|
| `internal/db/models.go` | 修改 | 添加 ImportTask、ImportTaskItem 模型 |
| `internal/db/db.go` | 修改 | AutoMigrate 新表 |
| `internal/handlers/import_task.go` | 新增 | 导入任务 Handler |
| `internal/worker/import_worker.go` | 新增 | 导入任务 Worker |
| `internal/routes/routes.go` | 修改 | 添加导入任务路由 |
| `cmd/api/main.go` | 修改 | 启动 ImportWorker |

### 前端文件

| 文件 | 操作 | 说明 |
|------|------|------|
| `src/api/importTask.ts` | 新增 | 导入任务 API |
| `src/pages/ImportTasksPage/index.tsx` | 新增 | 任务列表页面 |
| `src/pages/ImportTasksPage/ImportButton.tsx` | 新增 | 导入按钮组件 |
| `src/pages/ImportTasksPage/ImportTaskList.tsx` | 新增 | 任务列表组件 |
| `src/pages/ImportTasksPage/ImportTaskProgress.tsx` | 新增 | 进度展示组件 |
| `src/pages/ImportTasksPage/ImportTaskDetail.tsx` | 新增 | 任务详情弹窗 |
| `src/router/index.tsx` | 修改 | 添加路由 |

## 兼容性考虑

1. **保留原有导入接口**：原有的 `POST /admin/books/import` 接口保持不变，作为同步导入的备选方案
2. **渐进式迁移**：前端可以先使用新的任务化接口，后端两个接口并存
3. **数据库向后兼容**：新增表，不修改现有表结构

## 风险与缓解

| 风险 | 缓解措施 |
|------|----------|
| ZIP 文件过大导致内存溢出 | 使用流式处理，限制单次上传大小（如 500MB） |
| Worker 异常退出导致任务卡住 | 启动时检查 running 状态任务，重新入队 |
| OSS 文件删除失败 | 记录删除失败的 Key，支持手动重试清理 |
| 前端轮询频率过高 | 任务完成后停止轮询，使用节流 |
