package worker

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"log"
	"math/rand"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
	"github.com/yuni-ai/magic-book/internal/ai"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/storage"
	"gorm.io/gorm"
)

const (
	// BatchQueueKey 批任务队列 key
	BatchQueueKey = "task:queue:batch"
)

// BatchWorker 批任务执行器（顺序执行）
type BatchWorker struct {
	cfg       *config.Config
	rdb       *redis.Client
	database  *gorm.DB
	aiService *ai.Service
	store     storage.ObjectStore
	stopCh    chan struct{}
	wg        sync.WaitGroup
}

// NewBatchWorker 创建批任务执行器
func NewBatchWorker(cfg *config.Config, store storage.ObjectStore) *BatchWorker {
	return &BatchWorker{
		cfg:       cfg,
		rdb:       db.RDB,
		database:  db.DB,
		aiService: ai.GetService(),
		store:     store,
		stopCh:    make(chan struct{}),
	}
}

// Start 启动批任务 worker
func (w *BatchWorker) Start() {
	log.Printf("🧩 Batch Worker 启动（顺序执行）")
	w.wg.Add(1)
	go w.run()
}

// Stop 停止批任务 worker
func (w *BatchWorker) Stop() {
	log.Println("🧩 Batch Worker 正在停止...")
	close(w.stopCh)
	w.wg.Wait()
	log.Println("🧩 Batch Worker 已停止")
}

func (w *BatchWorker) run() {
	defer w.wg.Done()

	for {
		select {
		case <-w.stopCh:
			return
		default:
			ctx := context.Background()
			result, err := w.rdb.BLPop(ctx, 5*time.Second, BatchQueueKey).Result()
			if err != nil {
				if err == redis.Nil {
					continue
				}
				log.Printf("🧩 Batch Worker 获取批任务失败: %v", err)
				time.Sleep(time.Second)
				continue
			}
			if len(result) < 2 {
				continue
			}
			batchID, err := strconv.ParseUint(result[1], 10, 32)
			if err != nil {
				log.Printf("🧩 Batch Worker 解析批任务 ID 失败: %v", err)
				continue
			}

			log.Printf("🧩 Batch Worker 开始执行批任务 %d", batchID)
			if err := w.executeBatchTask(ctx, uint(batchID)); err != nil {
				log.Printf("🧩 Batch Worker 执行批任务 %d 失败: %v", batchID, err)
			} else {
				log.Printf("🧩 Batch Worker 完成批任务 %d", batchID)
			}
		}
	}
}

func (w *BatchWorker) executeBatchTask(ctx context.Context, batchID uint) error {
	if w.aiService == nil {
		return fmt.Errorf("AI 服务未初始化")
	}
	if w.store == nil {
		return fmt.Errorf("对象存储未初始化")
	}

	var task db.BatchTask
	if err := w.database.First(&task, batchID).Error; err != nil {
		return fmt.Errorf("批任务不存在: %w", err)
	}

	// 已取消则不处理
	if task.Status == db.BatchTaskStatusCancelled {
		return nil
	}

	// 标记为 running
	task.Status = db.BatchTaskStatusRunning
	task.ErrorMessage = ""
	if err := w.database.Save(&task).Error; err != nil {
		return fmt.Errorf("更新批任务状态失败: %w", err)
	}

	switch task.Type {
	case db.BatchTaskTypeCharacters:
		return w.runCharacterBatch(ctx, &task)
	case db.BatchTaskTypeBooks:
		return w.runBookBatch(ctx, &task)
	default:
		return w.failBatchTask(&task, "未知批任务类型: "+task.Type)
	}
}

// ================== 角色形象批任务 ==================

type characterBatchConfig struct {
	Theme         string `json:"theme"`
	CharacterType string `json:"character_type"`
	ArtStyle      string `json:"art_style"`
	Count         int    `json:"count"`
}

type suggestedCharactersResult struct {
	Characters []struct {
		Name        string `json:"name"`
		Description string `json:"description"`
	} `json:"characters"`
}

func (w *BatchWorker) runCharacterBatch(ctx context.Context, task *db.BatchTask) error {
	var cfg characterBatchConfig
	if err := json.Unmarshal([]byte(task.RequestPayload), &cfg); err != nil {
		return w.failBatchTask(task, "解析批任务配置失败: "+err.Error())
	}
	if strings.TrimSpace(cfg.Theme) == "" {
		return w.failBatchTask(task, "theme 不能为空")
	}
	if cfg.Count <= 0 || cfg.Count > 50 {
		cfg.Count = 10
	}

	// 若还没有 items，则先用 AI 推荐角色并展开 items
	var itemCount int64
	w.database.Model(&db.BatchTaskItem{}).Where("batch_task_id = ?", task.ID).Count(&itemCount)
	if itemCount == 0 {
		charTypeDesc := "可爱的角色"
		if cfg.CharacterType != "" {
			charTypeDesc = cfg.CharacterType
		}

		prompt := fmt.Sprintf(`根据以下儿童绘本主题，推荐 %d 个适合的故事角色。

故事主题：%s
角色类型偏好：%s
画风偏好：%s

请返回 JSON 格式：
{
  "characters": [
    {
      "name": "角色名称（简短有趣）",
      "description": "角色详细描述（外貌、性格、特征，用于生成角色参考图）"
    }
  ]
}

注意：
1. 角色名称要可爱、容易记忆
2. 描述要详细，包含外貌特征（颜色、形状、穿着等）
3. 角色应该适合儿童故事，形象正面友善`, cfg.Count, cfg.Theme, charTypeDesc, cfg.ArtStyle)

		textResp, err := w.aiService.GenerateText(ctx, &ai.TextRequest{
			Prompt:       prompt,
			ResponseJSON: true,
		})
		if err != nil {
			return w.failBatchTask(task, "AI 推荐角色失败: "+err.Error())
		}

		var result suggestedCharactersResult
		if err := parseJSONFromAI(textResp.Content, &result); err != nil {
			return w.failBatchTask(task, "解析角色推荐结果失败")
		}
		if len(result.Characters) == 0 {
			return w.failBatchTask(task, "AI 推荐角色为空")
		}

		items := make([]db.BatchTaskItem, 0, len(result.Characters))
		for i, c := range result.Characters {
			payload, _ := json.Marshal(map[string]interface{}{
				"name":        c.Name,
				"description": c.Description,
				"art_style":   cfg.ArtStyle,
			})
			items = append(items, db.BatchTaskItem{
				BatchTaskID:  task.ID,
				ItemIndex:    i,
				Status:       db.BatchTaskItemStatusPending,
				InputPayload: string(payload),
			})
		}

		if err := w.database.Create(&items).Error; err != nil {
			return w.failBatchTask(task, "创建批任务子项失败: "+err.Error())
		}

		task.TotalItems = len(items)
		task.CurrentIndex = 0
		task.SuccessCount = 0
		task.FailedCount = 0
		w.database.Save(task)
	}

	// 顺序执行每个 item
	var items []db.BatchTaskItem
	if err := w.database.Where("batch_task_id = ?", task.ID).Order("item_index ASC").Find(&items).Error; err != nil {
		return w.failBatchTask(task, "加载批任务子项失败: "+err.Error())
	}
	task.TotalItems = len(items)
	w.database.Save(task)

	for _, item := range items {
		if w.isBatchCancelled(task.ID) {
			return nil
		}
		if item.Status == db.BatchTaskItemStatusCompleted {
			task.CurrentIndex = item.ItemIndex + 1
			w.database.Save(task)
			continue
		}
		// 失败的也跳过（可后续扩展重试）
		if item.Status == db.BatchTaskItemStatusFailed {
			task.CurrentIndex = item.ItemIndex + 1
			w.database.Save(task)
			continue
		}
		// 用户主动跳过的子项
		if item.Status == db.BatchTaskItemStatusSkipped {
			task.CurrentIndex = item.ItemIndex + 1
			w.database.Save(task)
			continue
		}

		item.Status = db.BatchTaskItemStatusRunning
		item.ErrorMessage = ""
		w.database.Save(&item)

		var input struct {
			Name        string `json:"name"`
			Description string `json:"description"`
			ArtStyle    string `json:"art_style"`
		}
		_ = json.Unmarshal([]byte(item.InputPayload), &input)
		if strings.TrimSpace(input.Name) == "" || strings.TrimSpace(input.Description) == "" {
			item.Status = db.BatchTaskItemStatusFailed
			item.ErrorMessage = "角色 name/description 不能为空"
			w.database.Save(&item)
			task.FailedCount++
			task.CurrentIndex = item.ItemIndex + 1
			w.database.Save(task)
			continue
		}

		// 生成参考图
		resp, err := w.aiService.GenerateCharacterImage(ctx, &ai.CharacterImageRequest{
			Name:        input.Name,
			Description: input.Description,
			ArtStyle:    input.ArtStyle,
		})
		if err != nil || resp == nil || resp.ImageBase64 == "" {
			item.Status = db.BatchTaskItemStatusFailed
			if err != nil {
				item.ErrorMessage = "生成角色图片失败: " + err.Error()
			} else {
				item.ErrorMessage = "生成角色图片为空"
			}
			w.database.Save(&item)
			task.FailedCount++
			task.CurrentIndex = item.ItemIndex + 1
			w.database.Save(task)
			continue
		}

		// 保存到对象存储
		imageData, err := base64.StdEncoding.DecodeString(resp.ImageBase64)
		if err != nil {
			item.Status = db.BatchTaskItemStatusFailed
			item.ErrorMessage = "Base64 解码失败"
			w.database.Save(&item)
			task.FailedCount++
			task.CurrentIndex = item.ItemIndex + 1
			w.database.Save(task)
			continue
		}

		imageKey := fmt.Sprintf("characters/%s.png", uuid.New().String())
		if err := w.store.PutObject(ctx, w.cfg.MinIOBucket, imageKey, imageData, resp.MimeType); err != nil {
			item.Status = db.BatchTaskItemStatusFailed
			item.ErrorMessage = "对象存储保存失败: " + err.Error()
			w.database.Save(&item)
			task.FailedCount++
			task.CurrentIndex = item.ItemIndex + 1
			w.database.Save(task)
			continue
		}
		imageURL := w.store.GetPublicURL(w.cfg.MinIOBucket, imageKey)

		// 保存到角色库
		profile := db.CharacterProfile{
			Name:        input.Name,
			Description: input.Description,
			ImageURL:    imageURL,
			ImageKey:    imageKey,
			Traits:      resp.Traits,
			ArtStyle:    input.ArtStyle,
			CreatorID:   task.CreatorID,
			IsPublic:    false,
		}
		if err := w.database.Create(&profile).Error; err != nil {
			item.Status = db.BatchTaskItemStatusFailed
			item.ErrorMessage = "保存角色失败: " + err.Error()
			w.database.Save(&item)
			task.FailedCount++
			task.CurrentIndex = item.ItemIndex + 1
			w.database.Save(task)
			continue
		}

		item.Status = db.BatchTaskItemStatusCompleted
		item.CharacterProfileID = &profile.ID
		w.database.Save(&item)

		task.SuccessCount++
		task.CurrentIndex = item.ItemIndex + 1
		w.database.Save(task)
	}

	return w.finishBatchTask(task)
}

// ================== 绘本批任务 ==================

type bookBatchConfig struct {
	Count        int                    `json:"count"`
	ThemePrompt  string                 `json:"theme_prompt"`  // 主题生成提示词（为空则尝试用 themes）
	Themes       []string               `json:"themes"`        // 可直接指定主题列表
	CharacterIDs []uint                 `json:"character_ids"` // 选择的固定角色 ID 列表
	BaseRequest  map[string]interface{} `json:"base_request"`  // CreateTaskRequest 的基础字段（固定参数）
}

type themesResult struct {
	Themes []string `json:"themes"`
}

func (w *BatchWorker) runBookBatch(ctx context.Context, task *db.BatchTask) error {
	var cfg bookBatchConfig
	if err := json.Unmarshal([]byte(task.RequestPayload), &cfg); err != nil {
		return w.failBatchTask(task, "解析批任务配置失败: "+err.Error())
	}
	if cfg.Count <= 0 || cfg.Count > 50 {
		cfg.Count = 5
	}
	if cfg.BaseRequest == nil {
		cfg.BaseRequest = map[string]interface{}{}
	}

	// 若还没有 items，则先生成主题列表并展开 items
	var itemCount int64
	w.database.Model(&db.BatchTaskItem{}).Where("batch_task_id = ?", task.ID).Count(&itemCount)
	if itemCount == 0 {
		// 如果指定了固定角色，获取角色详情用于提示词
		var charInfos []string
		if len(cfg.CharacterIDs) > 0 {
			var profiles []db.CharacterProfile
			if err := w.database.Where("id IN ?", cfg.CharacterIDs).Find(&profiles).Error; err == nil {
				for _, p := range profiles {
					charInfos = append(charInfos, fmt.Sprintf("- %s: %s", p.Name, p.Description))
				}
			}
		}

		themes := cfg.Themes
		if len(themes) == 0 {
			prompt := strings.TrimSpace(cfg.ThemePrompt)
			if prompt == "" {
				prompt = "请随机生成适合儿童绘本的主题列表"
			}

			charPromptPart := ""
			if len(charInfos) > 0 {
				charPromptPart = fmt.Sprintf("\n\n本次生成必须围绕以下角色展开（AI 生成主题时要确保这些角色是故事的主角）：\n%s", strings.Join(charInfos, "\n"))
			}

			textPrompt := fmt.Sprintf(`请根据以下要求，生成 %d 个不同的儿童绘本主题。

要求：%s%s

返回 JSON 格式：
{
  "themes": ["主题1", "主题2"]
}

注意：
1. 主题要有画面感、适合儿童
2. 主题之间尽量不同
3. 每个主题尽量简短（10-20 字）`, cfg.Count, prompt, charPromptPart)

			textResp, err := w.aiService.GenerateText(ctx, &ai.TextRequest{
				Prompt:       textPrompt,
				ResponseJSON: true,
			})
			if err != nil {
				return w.failBatchTask(task, "AI 生成主题失败: "+err.Error())
			}

			var tr themesResult
			if err := parseJSONFromAI(textResp.Content, &tr); err != nil {
				return w.failBatchTask(task, "解析主题列表失败")
			}
			themes = tr.Themes
		}

		if len(themes) == 0 {
			return w.failBatchTask(task, "主题列表为空")
		}
		if len(themes) > cfg.Count {
			themes = themes[:cfg.Count]
		}

		items := make([]db.BatchTaskItem, 0, len(themes))
		for i, theme := range themes {
			req := map[string]interface{}{}
			// 拷贝基础字段
			for k, v := range cfg.BaseRequest {
				req[k] = v
			}
			req["theme"] = theme

			// 如果有固定角色列表，为该绘本随机选择 1-3 个角色
			if len(cfg.CharacterIDs) > 0 {
				// 随机选择数量 1-3，但不超过总数
				pickCount := rand.Intn(3) + 1
				if pickCount > len(cfg.CharacterIDs) {
					pickCount = len(cfg.CharacterIDs)
				}

				// 打乱并取前 N 个
				shuffled := make([]uint, len(cfg.CharacterIDs))
				copy(shuffled, cfg.CharacterIDs)
				rand.Shuffle(len(shuffled), func(i, j int) {
					shuffled[i], shuffled[j] = shuffled[j], shuffled[i]
				})
				req["character_ids"] = shuffled[:pickCount]
			}

			payload, _ := json.Marshal(req)
			items = append(items, db.BatchTaskItem{
				BatchTaskID:  task.ID,
				ItemIndex:    i,
				Status:       db.BatchTaskItemStatusPending,
				InputPayload: string(payload),
			})
		}

		if err := w.database.Create(&items).Error; err != nil {
			return w.failBatchTask(task, "创建批任务子项失败: "+err.Error())
		}

		task.TotalItems = len(items)
		task.CurrentIndex = 0
		task.SuccessCount = 0
		task.FailedCount = 0
		w.database.Save(task)
	}

	var items []db.BatchTaskItem
	if err := w.database.Where("batch_task_id = ?", task.ID).Order("item_index ASC").Find(&items).Error; err != nil {
		return w.failBatchTask(task, "加载批任务子项失败: "+err.Error())
	}
	task.TotalItems = len(items)
	w.database.Save(task)

	for _, item := range items {
		if w.isBatchCancelled(task.ID) {
			return nil
		}
		if item.Status == db.BatchTaskItemStatusCompleted {
			task.CurrentIndex = item.ItemIndex + 1
			w.database.Save(task)
			continue
		}
		if item.Status == db.BatchTaskItemStatusFailed {
			task.CurrentIndex = item.ItemIndex + 1
			w.database.Save(task)
			continue
		}
		// 用户主动跳过的子项
		if item.Status == db.BatchTaskItemStatusSkipped {
			task.CurrentIndex = item.ItemIndex + 1
			w.database.Save(task)
			continue
		}

		item.Status = db.BatchTaskItemStatusRunning
		item.ErrorMessage = ""
		w.database.Save(&item)

		var genTaskID uint
		if item.GenerationTaskID != nil {
			// 如果已有生成任务，尝试恢复它
			genTaskID = *item.GenerationTaskID
			var gt db.GenerationTask
			if err := w.database.First(&gt, genTaskID).Error; err == nil {
				if gt.Status == db.TaskStatusFailed || gt.Status == db.TaskStatusCancelled {
					gt.Status = db.TaskStatusPending
					gt.ErrorMessage = ""
					w.database.Save(&gt)
					// 重新入队
					_ = w.rdb.RPush(ctx, "task:queue:generation", genTaskID).Err()
				}
			}
		} else {
			// 创建新的 GenerationTask（复用 TaskWorker 队列）
			genTask := db.GenerationTask{
				Status:         db.TaskStatusPending,
				TotalPages:     8, // 默认 8 页，具体会在 worker 中根据 story pages 更新
				RequestPayload: item.InputPayload,
				CreatorID:      task.CreatorID,
			}
			if err := w.database.Create(&genTask).Error; err != nil {
				item.Status = db.BatchTaskItemStatusFailed
				item.ErrorMessage = "创建生成任务失败: " + err.Error()
				w.database.Save(&item)
				task.FailedCount++
				task.CurrentIndex = item.ItemIndex + 1
				w.database.Save(task)
				continue
			}
			genTaskID = genTask.ID
			item.GenerationTaskID = &genTaskID
			w.database.Save(&item)

			// 入队
			if err := w.rdb.RPush(ctx, "task:queue:generation", genTaskID).Err(); err != nil {
				item.Status = db.BatchTaskItemStatusFailed
				item.ErrorMessage = "生成任务入队失败: " + err.Error()
				w.database.Save(&item)
				task.FailedCount++
				task.CurrentIndex = item.ItemIndex + 1
				w.database.Save(task)
				continue
			}
		}

		// 等待任务完成（顺序执行：poll DB）
		bookID, status, errMsg := w.waitGenerationTaskDone(genTaskID, 60*time.Minute)
		if status == db.TaskStatusCompleted && bookID != nil {
			item.Status = db.BatchTaskItemStatusCompleted
			item.BookID = bookID
			w.database.Save(&item)
			task.SuccessCount++
		} else {
			item.Status = db.BatchTaskItemStatusFailed
			if errMsg != "" {
				item.ErrorMessage = errMsg
			} else {
				item.ErrorMessage = "生成任务未完成"
			}
			w.database.Save(&item)
			task.FailedCount++
		}

		task.CurrentIndex = item.ItemIndex + 1
		w.database.Save(task)
	}

	return w.finishBatchTask(task)
}

func (w *BatchWorker) waitGenerationTaskDone(taskID uint, timeout time.Duration) (*uint, string, string) {
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		var t db.GenerationTask
		if err := w.database.First(&t, taskID).Error; err != nil {
			return nil, db.TaskStatusFailed, "读取生成任务失败: " + err.Error()
		}
		switch t.Status {
		case db.TaskStatusCompleted:
			return t.BookID, t.Status, ""
		case db.TaskStatusFailed:
			return nil, t.Status, t.ErrorMessage
		case db.TaskStatusCancelled:
			return nil, t.Status, "生成任务被取消"
		default:
			time.Sleep(2 * time.Second)
		}
	}
	return nil, db.TaskStatusFailed, "等待生成任务超时"
}

// ================== 通用辅助 ==================

func (w *BatchWorker) failBatchTask(task *db.BatchTask, errMsg string) error {
	task.Status = db.BatchTaskStatusFailed
	task.ErrorMessage = errMsg
	_ = w.database.Save(task).Error
	return fmt.Errorf(errMsg)
}

func (w *BatchWorker) finishBatchTask(task *db.BatchTask) error {
	// 全失败 => failed；否则 => completed
	if task.TotalItems > 0 && task.SuccessCount == 0 && task.FailedCount > 0 {
		task.Status = db.BatchTaskStatusFailed
		task.ErrorMessage = "全部子项失败"
	} else {
		task.Status = db.BatchTaskStatusCompleted
	}
	return w.database.Save(task).Error
}

func (w *BatchWorker) isBatchCancelled(batchID uint) bool {
	var task db.BatchTask
	if err := w.database.First(&task, batchID).Error; err != nil {
		return false
	}
	return task.Status == db.BatchTaskStatusCancelled
}

// parseJSONFromAI 解析 JSON 响应（兼容 markdown code block）
func parseJSONFromAI(content string, out interface{}) error {
	if err := json.Unmarshal([]byte(content), out); err == nil {
		return nil
	}
	content = strings.TrimSpace(content)
	if strings.HasPrefix(content, "```json") {
		content = strings.TrimPrefix(content, "```json")
	}
	if strings.HasPrefix(content, "```") {
		content = strings.TrimPrefix(content, "```")
	}
	if strings.HasSuffix(content, "```") {
		content = strings.TrimSuffix(content, "```")
	}
	content = strings.TrimSpace(content)
	return json.Unmarshal([]byte(content), out)
}


