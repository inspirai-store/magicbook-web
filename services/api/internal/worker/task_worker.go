package worker

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"log"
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
	"github.com/yuni-ai/magic-book/internal/utils"
	"gorm.io/gorm"
)

// TaskWorker 任务执行器
type TaskWorker struct {
	cfg         *config.Config
	rdb         *redis.Client
	database    *gorm.DB
	aiService   *ai.Service
	store       storage.ObjectStore
	stopCh      chan struct{}
	wg          sync.WaitGroup
	workerCount int
}

// NewTaskWorker 创建任务执行器
func NewTaskWorker(cfg *config.Config, store storage.ObjectStore) *TaskWorker {
	return &TaskWorker{
		cfg:         cfg,
		rdb:         db.RDB,
		database:    db.DB,
		aiService:   ai.GetService(),
		store:       store,
		stopCh:      make(chan struct{}),
		workerCount: 1, // 初期 1 个 worker
	}
}

// Start 启动 worker
func (w *TaskWorker) Start() {
	log.Printf("📋 Task Worker 启动，worker 数量: %d", w.workerCount)
	for i := 0; i < w.workerCount; i++ {
		w.wg.Add(1)
		go w.run(i)
	}
}

// Stop 停止 worker
func (w *TaskWorker) Stop() {
	log.Println("📋 Task Worker 正在停止...")
	close(w.stopCh)
	w.wg.Wait()
	log.Println("📋 Task Worker 已停止")
}

// run worker 主循环
func (w *TaskWorker) run(id int) {
	defer w.wg.Done()
	log.Printf("📋 Worker %d 已启动", id)

	for {
		select {
		case <-w.stopCh:
			log.Printf("📋 Worker %d 收到停止信号", id)
			return
		default:
			// 从队列获取任务（阻塞等待，超时 5 秒）
			ctx := context.Background()
			result, err := w.rdb.BLPop(ctx, 5*time.Second, "task:queue:generation").Result()
			if err != nil {
				if err == redis.Nil {
					// 超时，继续循环
					continue
				}
				log.Printf("📋 Worker %d 获取任务失败: %v", id, err)
				time.Sleep(time.Second)
				continue
			}

			// 解析任务 ID
			if len(result) < 2 {
				continue
			}
			taskID, err := strconv.ParseUint(result[1], 10, 32)
			if err != nil {
				log.Printf("📋 Worker %d 解析任务 ID 失败: %v", id, err)
				continue
			}

			// 执行任务
			log.Printf("📋 Worker %d 开始执行任务 %d", id, taskID)
			if err := w.executeTask(ctx, uint(taskID)); err != nil {
				log.Printf("📋 Worker %d 执行任务 %d 失败: %v", id, taskID, err)
			} else {
				log.Printf("📋 Worker %d 完成任务 %d", id, taskID)
			}
		}
	}
}

// executeTask 执行单个任务
func (w *TaskWorker) executeTask(ctx context.Context, taskID uint) error {
	// 查询任务
	var task db.GenerationTask
	if err := w.database.First(&task, taskID).Error; err != nil {
		return fmt.Errorf("任务不存在: %w", err)
	}

	// 检查任务状态（可能已被取消）
	if task.Status == db.TaskStatusCancelled {
		return nil
	}

	// 更新状态为运行中
	task.Status = db.TaskStatusRunning
	if err := w.database.Save(&task).Error; err != nil {
		return fmt.Errorf("更新任务状态失败: %w", err)
	}

	// 解析请求参数
	var req TaskRequest
	if err := json.Unmarshal([]byte(task.RequestPayload), &req); err != nil {
		return w.failTask(&task, "解析请求参数失败: "+err.Error())
	}

	// 恢复部分结果（断点续传）
	var partial PartialResult
	if task.PartialResult != "" {
		if err := json.Unmarshal([]byte(task.PartialResult), &partial); err != nil {
			log.Printf("警告: 解析部分结果失败: %v", err)
		}
	}

	// 执行生成步骤
	if err := w.doGeneration(ctx, &task, &req, &partial); err != nil {
		return w.failTask(&task, err.Error())
	}

	return nil
}

// TaskRequest 任务请求参数
type TaskRequest struct {
	Age           string  `json:"age"`
	Theme         string  `json:"theme"`
	Interests     string  `json:"interests"`
	ArtStyle      string  `json:"art_style"`
	PageCount     string  `json:"page_count"`
	StoryType     string  `json:"story_type"`
	EmotionTone   string  `json:"emotion_tone"`
	EduTheme      string  `json:"edu_theme"`
	CharacterType string  `json:"character_type"`
	SceneSetting  string  `json:"scene_setting"`
	CharacterIDs  []uint  `json:"character_ids"` // 使用历史角色 ID（可选）
}

// CharacterInfo 角色信息（用于断点续传）
type CharacterInfo struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	ImageURL    string `json:"image_url"`
	ImageKey    string `json:"image_key"`
	ProfileID   uint   `json:"profile_id"` // 保存到角色库后的 ID
}

// PartialResult 部分结果（用于断点续传）
type PartialResult struct {
	Title       string                   `json:"title"`
	Summary     string                   `json:"summary"`     // 故事梗概
	CoverPrompt string                   `json:"coverPrompt"` // 封面提示词
	CoverUrl    string                   `json:"coverUrl"`    // 封面图 Data URL
	Pages       []map[string]interface{} `json:"pages"`
	Characters  []CharacterInfo          `json:"characters"` // 角色信息
}

// doGeneration 执行生成逻辑
func (w *TaskWorker) doGeneration(ctx context.Context, task *db.GenerationTask, req *TaskRequest, partial *PartialResult) error {
	// 检查是否已被取消
	if w.isTaskCancelled(task.ID) {
		return nil
	}

	// ========== 步骤 1: 生成故事文本 ==========
	// 如果已有部分结果，跳过故事生成
	if len(partial.Pages) == 0 || partial.Title == "" {
		task.CurrentStep = db.TaskStepStory
		task.CurrentPage = 0
		w.database.Save(task)

		storyReq := &ai.StoryRequest{
			Age:           req.Age,
			Theme:         req.Theme,
			Interests:     req.Interests,
			ArtStyle:      req.ArtStyle,
			PageCount:     req.PageCount,
			StoryType:     req.StoryType,
			EmotionTone:   req.EmotionTone,
			EduTheme:      req.EduTheme,
			CharacterType: req.CharacterType,
			SceneSetting:  req.SceneSetting,
		}

		story, err := w.aiService.GenerateStory(ctx, storyReq)
		if err != nil {
			return fmt.Errorf("生成故事失败: %w", err)
		}

		if story == nil || len(story.Pages) == 0 {
			return fmt.Errorf("生成的故事内容为空")
		}

		// 初始化部分结果（包含元数据）
		partial.Title = story.Title
		partial.Summary = story.Summary         // 故事梗概
		partial.CoverPrompt = story.CoverPrompt // 封面提示词
		partial.Pages = make([]map[string]interface{}, len(story.Pages))
		for i, page := range story.Pages {
			partial.Pages[i] = map[string]interface{}{
				"textCn":      page.TextCn,
				"textEn":      page.TextEn,
				"imagePrompt": page.ImagePrompt,
			}
			// 记录故事生成元数据
			w.recordPageMetadata(partial.Pages[i], "story", "gemini-2.0-flash", "", nil, map[string]interface{}{
				"art_style": req.ArtStyle,
			})
		}

		// 更新总页数和保存部分结果
		task.TotalPages = len(story.Pages)
		w.savePartialResult(task, partial)
	}

	// ========== 步骤 1.5: 生成封面图片 ==========
	if partial.CoverUrl == "" && partial.CoverPrompt != "" {
		log.Printf("🎨 正在生成绘本封面: %s", partial.CoverPrompt)
		coverReq := &ai.ImageRequest{
			Prompt: partial.CoverPrompt,
			Style:  req.ArtStyle,
		}
		coverResp, err := w.aiService.GenerateImage(ctx, coverReq)
		if err != nil {
			log.Printf("警告: 生成封面失败: %v", err)
		} else {
			partial.CoverUrl = fmt.Sprintf("data:%s;base64,%s", coverResp.MimeType, coverResp.ImageBase64)
			w.savePartialResult(task, partial)
			log.Printf("✅ 封面已生成")
		}
	}

	totalPages := len(partial.Pages)

	// ========== 步骤 2: 提取角色并生成参考图 ==========
	if !task.CharactersGenerated && len(partial.Characters) == 0 {
		task.CurrentStep = db.TaskStepCharacter
		task.CurrentPage = 0
		w.database.Save(task)

		// 检查是否使用历史角色
		if len(req.CharacterIDs) > 0 {
			// 从数据库加载历史角色
			characters, err := w.loadHistoryCharacters(ctx, req.CharacterIDs)
			if err != nil {
				log.Printf("警告: 加载历史角色失败: %v，将提取新角色", err)
			} else {
				partial.Characters = characters
				task.CharactersGenerated = true
				w.savePartialResult(task, partial)
			}
		}

		// 如果没有使用历史角色，则提取并生成新角色
		if len(partial.Characters) == 0 {
			// 提取故事中的角色
			characters, err := w.extractCharacters(ctx, partial)
			if err != nil {
				log.Printf("警告: 提取角色失败: %v，将跳过角色参考图生成", err)
			} else if len(characters) > 0 {
				// 为每个角色生成参考图
				if err := w.generateCharacterImages(ctx, characters, req.ArtStyle); err != nil {
					log.Printf("警告: 生成角色参考图失败: %v", err)
				} else {
					partial.Characters = characters
				}
			}
			task.CharactersGenerated = true
			w.savePartialResult(task, partial)
		}
	}

	// ========== 步骤 3: 生成插图 ==========
	startPage := 0
	if task.CurrentStep == db.TaskStepImage {
		startPage = task.CurrentPage
	} else if task.CurrentStep == db.TaskStepAudio {
		// 图片已完成，跳过
		startPage = totalPages
	} else if task.CurrentStep == db.TaskStepCharacter {
		// 角色步骤刚完成，从头开始图片生成
		startPage = 0
	}

	task.CurrentStep = db.TaskStepImage
	for i := startPage; i < totalPages; i++ {
		if w.isTaskCancelled(task.ID) {
			return nil
		}

		task.CurrentPage = i
		w.database.Save(task)

		page := partial.Pages[i]
		prompt := page["imagePrompt"].(string)

		// 生成图片（使用角色参考图）
		imageResp, err := w.generatePageImage(ctx, prompt, partial.Characters, req.ArtStyle)
		if err != nil {
			return fmt.Errorf("生成第 %d 页图片失败: %w", i+1, err)
		}

		if imageResp.ImageBase64 == "" {
			return fmt.Errorf("第 %d 页图片生成为空", i+1)
		}

		// 保存图片数据
		page["imageUrl"] = fmt.Sprintf("data:%s;base64,%s", imageResp.MimeType, imageResp.ImageBase64)
		
		// 记录图片生成元数据
		w.recordPageMetadata(page, "image", "gemini-2.0-flash-exp-image-generation", prompt, partial.Characters, map[string]interface{}{
			"art_style": req.ArtStyle,
		})
		
		partial.Pages[i] = page
		w.savePartialResult(task, partial)
	}

	// ========== 步骤 3: 生成配音 ==========
	startPage = 0
	if task.CurrentStep == db.TaskStepAudio {
		startPage = task.CurrentPage
	}

	task.CurrentStep = db.TaskStepAudio
	for i := startPage; i < totalPages; i++ {
		if w.isTaskCancelled(task.ID) {
			return nil
		}

		task.CurrentPage = i
		w.database.Save(task)

		page := partial.Pages[i]
		textCn := page["textCn"].(string)
		textEn := page["textEn"].(string)

		// 生成中文配音
		audioCnReq := &ai.AudioRequest{
			Text:  textCn,
			Voice: "Kore",
		}
		audioCnResp, err := w.aiService.GenerateAudio(ctx, audioCnReq)
		if err != nil {
			return fmt.Errorf("生成第 %d 页中文配音失败: %w", i+1, err)
		}
		if audioCnResp.AudioBase64 == "" {
			return fmt.Errorf("第 %d 页中文配音生成为空", i+1)
		}
		page["audioDataCn"] = fmt.Sprintf("data:%s;base64,%s", audioCnResp.MimeType, audioCnResp.AudioBase64)
		
		// 记录中文配音元数据
		w.recordPageMetadata(page, "audio_cn", "gemini-2.5-flash-preview-tts", textCn, nil, map[string]interface{}{
			"voice_cn": "Kore",
		})

		// 生成英文配音
		audioEnReq := &ai.AudioRequest{
			Text:  textEn,
			Voice: "Puck",
		}
		audioEnResp, err := w.aiService.GenerateAudio(ctx, audioEnReq)
		if err != nil {
			return fmt.Errorf("生成第 %d 页英文配音失败: %w", i+1, err)
		}
		if audioEnResp.AudioBase64 == "" {
			return fmt.Errorf("第 %d 页英文配音生成为空", i+1)
		}
		page["audioDataEn"] = fmt.Sprintf("data:%s;base64,%s", audioEnResp.MimeType, audioEnResp.AudioBase64)
		
		// 记录英文配音元数据
		w.recordPageMetadata(page, "audio_en", "gemini-2.5-flash-preview-tts", textEn, nil, map[string]interface{}{
			"voice_en": "Puck",
		})

		partial.Pages[i] = page
		w.savePartialResult(task, partial)
	}

	// ========== 步骤 4: 上传到对象存储并创建书籍 ==========
	if w.isTaskCancelled(task.ID) {
		return nil
	}

	// 上传内容到 MinIO
	contentKey, coverURL, err := w.uploadContent(ctx, partial)
	if err != nil {
		return fmt.Errorf("上传内容失败: %w", err)
	}

	// 创建书籍记录
	book := db.Book{
		Title:       partial.Title,
		Description: partial.Summary,
		CoverURL:    coverURL,
		Theme:       req.Theme,
		ArtStyle:    req.ArtStyle,
		PageCount:   len(partial.Pages),
		ContentKey:  contentKey,
		Status:      "draft",
		CreatorID:   task.CreatorID,
	}
	if err := w.database.Create(&book).Error; err != nil {
		return fmt.Errorf("创建书籍记录失败: %w", err)
	}

	// 更新任务状态为完成
	task.Status = db.TaskStatusCompleted
	task.BookID = &book.ID
	task.CurrentStep = ""
	task.CurrentPage = len(partial.Pages)
	if err := w.database.Save(task).Error; err != nil {
		return fmt.Errorf("更新任务状态失败: %w", err)
	}

	log.Printf("📚 任务 %d 完成，创建书籍 ID: %d", task.ID, book.ID)
	return nil
}

// uploadContent 上传内容到对象存储
func (w *TaskWorker) uploadContent(ctx context.Context, partial *PartialResult) (string, string, error) {
	if w.store == nil {
		return "", "", fmt.Errorf("对象存储未初始化")
	}

	// 生成内容目录
	tempID := uuid.New().String()
	contentKeyPrefix := fmt.Sprintf("books/temp-%s/", tempID)

	var uploads []storage.ObjectUpload
	var coverURL string

	// 1. 上传封面图（如果存在）
	if partial.CoverUrl != "" && strings.HasPrefix(partial.CoverUrl, "data:") {
		coverData, mimeType, err := decodeBase64Data(partial.CoverUrl)
		if err == nil {
			// 压缩封面图到 200KB 以下
			compressedData, compressedMime, compressErr := utils.CompressImageWithDefaults(coverData, mimeType)
			if compressErr != nil {
				log.Printf("⚠️ 封面图压缩失败，使用原始图片: %v", compressErr)
			} else {
				coverData = compressedData
				mimeType = compressedMime
				log.Printf("✅ 封面图压缩完成: %d KB", len(coverData)/1024)
			}

			ext := getFileExtension(mimeType)
			coverKey := fmt.Sprintf("%scover.%s", contentKeyPrefix, ext)
			uploads = append(uploads, storage.ObjectUpload{
				Key:         coverKey,
				Data:        coverData,
				ContentType: mimeType,
			})
			coverURL = w.store.GetPublicURL(w.cfg.MinIOBucket, coverKey)
		}
	}

	for i, page := range partial.Pages {
		pageNum := i + 1

		// 1. 上传文本 JSON（包含元数据）
		pageData := map[string]interface{}{
			"textCn":      page["textCn"],
			"textEn":      page["textEn"],
			"imagePrompt": page["imagePrompt"],
		}
		// 包含生成元数据（如果存在）
		if metadata, ok := page["metadata"].(map[string]interface{}); ok && metadata != nil {
			pageData["metadata"] = metadata
		}
		pageJSON, err := json.Marshal(pageData)
		if err != nil {
			return "", "", fmt.Errorf("序列化第 %d 页失败: %w", pageNum, err)
		}
		uploads = append(uploads, storage.ObjectUpload{
			Key:         fmt.Sprintf("%spage-%d.json", contentKeyPrefix, pageNum),
			Data:        pageJSON,
			ContentType: "application/json",
		})

		// 2. 上传图片
		if imageURL, ok := page["imageUrl"].(string); ok && strings.HasPrefix(imageURL, "data:") {
			imageData, mimeType, err := decodeBase64Data(imageURL)
			if err == nil {
				// 压缩图片到 200KB 以下
				compressedData, compressedMime, compressErr := utils.CompressImageWithDefaults(imageData, mimeType)
				if compressErr != nil {
					log.Printf("⚠️ 第 %d 页图片压缩失败，使用原始图片: %v", pageNum, compressErr)
				} else {
					imageData = compressedData
					mimeType = compressedMime
					log.Printf("✅ 第 %d 页图片压缩完成: %d KB", pageNum, len(imageData)/1024)
				}

				ext := getFileExtension(mimeType)
				uploads = append(uploads, storage.ObjectUpload{
					Key:         fmt.Sprintf("%spage-%d-image.%s", contentKeyPrefix, pageNum, ext),
					Data:        imageData,
					ContentType: mimeType,
				})
			}
		}

		// 3. 上传中文音频
		if audioCn, ok := page["audioDataCn"].(string); ok && strings.HasPrefix(audioCn, "data:") {
			audioData, mimeType, err := decodeBase64Data(audioCn)
			if err == nil {
				// 如果是 PCM 格式，必须转换为 MP3（小程序不支持 PCM）
				if utils.IsPCMFormat(mimeType) {
					mp3Data, convErr := utils.ConvertPCMToMP3(audioData)
					if convErr != nil {
						log.Printf("❌ 中文音频 PCM→MP3 转换失败，跳过上传: %v", convErr)
					} else {
						audioData = mp3Data
						mimeType = "audio/mpeg"
						ext := getFileExtension(mimeType)
						uploads = append(uploads, storage.ObjectUpload{
							Key:         fmt.Sprintf("%spage-%d-audio-cn.%s", contentKeyPrefix, pageNum, ext),
							Data:        audioData,
							ContentType: mimeType,
						})
					}
				} else {
					ext := getFileExtension(mimeType)
					uploads = append(uploads, storage.ObjectUpload{
						Key:         fmt.Sprintf("%spage-%d-audio-cn.%s", contentKeyPrefix, pageNum, ext),
						Data:        audioData,
						ContentType: mimeType,
					})
				}
			}
		}

		// 4. 上传英文音频
		if audioEn, ok := page["audioDataEn"].(string); ok && strings.HasPrefix(audioEn, "data:") {
			audioData, mimeType, err := decodeBase64Data(audioEn)
			if err == nil {
				// 如果是 PCM 格式，必须转换为 MP3（小程序不支持 PCM）
				if utils.IsPCMFormat(mimeType) {
					mp3Data, convErr := utils.ConvertPCMToMP3(audioData)
					if convErr != nil {
						log.Printf("❌ 英文音频 PCM→MP3 转换失败，跳过上传: %v", convErr)
					} else {
						audioData = mp3Data
						mimeType = "audio/mpeg"
						ext := getFileExtension(mimeType)
						uploads = append(uploads, storage.ObjectUpload{
							Key:         fmt.Sprintf("%spage-%d-audio-en.%s", contentKeyPrefix, pageNum, ext),
							Data:        audioData,
							ContentType: mimeType,
						})
					}
				} else {
					ext := getFileExtension(mimeType)
					uploads = append(uploads, storage.ObjectUpload{
						Key:         fmt.Sprintf("%spage-%d-audio-en.%s", contentKeyPrefix, pageNum, ext),
						Data:        audioData,
						ContentType: mimeType,
					})
				}
			}
		}
	}

	// 批量上传
	if err := w.store.PutObjectBatch(ctx, w.cfg.MinIOBucket, uploads); err != nil {
		return "", "", fmt.Errorf("批量上传失败: %w", err)
	}

	return contentKeyPrefix, coverURL, nil
}

// savePartialResult 保存部分结果
func (w *TaskWorker) savePartialResult(task *db.GenerationTask, partial *PartialResult) {
	data, err := json.Marshal(partial)
	if err != nil {
		log.Printf("警告: 序列化部分结果失败: %v", err)
		return
	}
	task.PartialResult = string(data)
	w.database.Save(task)
}

// ================== 角色提取与参考图生成 ==================

// extractCharacters 从故事中提取角色信息
func (w *TaskWorker) extractCharacters(ctx context.Context, partial *PartialResult) ([]CharacterInfo, error) {
	// 合并所有页面的文本用于角色提取
	var storyText strings.Builder
	for _, page := range partial.Pages {
		if textCn, ok := page["textCn"].(string); ok {
			storyText.WriteString(textCn)
			storyText.WriteString("\n")
		}
	}

	// 使用 AI 提取角色
	prompt := fmt.Sprintf(`分析以下儿童绘本故事，提取主要角色信息（最多 3 个主要角色）。

故事内容：
%s

请返回 JSON 格式：
{
  "characters": [
    {
      "name": "角色名称",
      "description": "外貌、性格、特征的详细描述（用于生成角色参考图）"
    }
  ]
}

注意：
1. 只提取故事中的主要角色（有名字或明确描述的）
2. 描述要详细，包含外貌特征（颜色、形状、穿着等）
3. 如果角色是动物，要描述动物类型和特征`, storyText.String())

	textReq := &ai.TextRequest{
		Prompt:       prompt,
		ResponseJSON: true,
	}

	textResp, err := w.aiService.GenerateText(ctx, textReq)
	if err != nil {
		return nil, fmt.Errorf("AI 提取角色失败: %w", err)
	}

	// 解析角色信息
	var result struct {
		Characters []struct {
			Name        string `json:"name"`
			Description string `json:"description"`
		} `json:"characters"`
	}
	if err := json.Unmarshal([]byte(textResp.Content), &result); err != nil {
		return nil, fmt.Errorf("解析角色 JSON 失败: %w", err)
	}

	// 转换为 CharacterInfo
	characters := make([]CharacterInfo, 0, len(result.Characters))
	for _, c := range result.Characters {
		if c.Name != "" && c.Description != "" {
			characters = append(characters, CharacterInfo{
				Name:        c.Name,
				Description: c.Description,
			})
		}
	}

	log.Printf("📝 提取到 %d 个角色", len(characters))
	return characters, nil
}

// generateCharacterImages 为角色生成参考图
func (w *TaskWorker) generateCharacterImages(ctx context.Context, characters []CharacterInfo, artStyle string) error {
	for i := range characters {
		char := &characters[i]
		log.Printf("🎨 正在为角色 '%s' 生成参考图...", char.Name)

		// 生成角色参考图
		req := &ai.CharacterImageRequest{
			Name:        char.Name,
			Description: char.Description,
			ArtStyle:    artStyle,
		}

		resp, err := w.aiService.GenerateCharacterImage(ctx, req)
		if err != nil {
			log.Printf("警告: 生成角色 '%s' 参考图失败: %v", char.Name, err)
			continue
		}

		// 保存到对象存储
		if w.store != nil {
			imageData, err := base64.StdEncoding.DecodeString(resp.ImageBase64)
			if err == nil {
				imageKey := fmt.Sprintf("characters/%s.png", uuid.New().String())
				if err := w.store.PutObject(ctx, w.cfg.MinIOBucket, imageKey, imageData, resp.MimeType); err == nil {
					char.ImageKey = imageKey
					char.ImageURL = w.store.GetPublicURL(w.cfg.MinIOBucket, imageKey)
					log.Printf("✅ 角色 '%s' 参考图已保存: %s", char.Name, imageKey)
				}
			}
		}

		// 如果没有保存到对象存储，使用 data URL
		if char.ImageURL == "" {
			char.ImageURL = fmt.Sprintf("data:%s;base64,%s", resp.MimeType, resp.ImageBase64)
		}
	}

	return nil
}

// generatePageImage 生成单页插图（使用角色参考图）
func (w *TaskWorker) generatePageImage(ctx context.Context, prompt string, characters []CharacterInfo, artStyle string) (*ai.ImageResponse, error) {
	// 检查是否有角色参考图可用，且模型支持参考图模式
	if len(characters) > 0 && w.aiService.SupportsReferenceMode() {
		// 加载角色参考图
		var refs []ai.ReferenceImage
		for _, char := range characters {
			if char.ImageKey != "" && w.store != nil {
				imageData, err := w.store.GetObject(ctx, w.cfg.MinIOBucket, char.ImageKey)
				if err == nil && len(imageData) > 0 {
					refs = append(refs, ai.ReferenceImage{
						Data:     imageData,
						MimeType: "image/png",
						Role:     char.Name,
					})
				}
			}
		}

		// 如果成功加载了参考图，使用参考图模式
		if len(refs) > 0 {
			req := &ai.ImageRequestWithRef{
				ImageRequest: ai.ImageRequest{
					Prompt: prompt,
					Style:  artStyle,
				},
				ReferenceImages: refs,
			}
			return w.aiService.GenerateImageWithRef(ctx, req)
		}
	}

	// 降级：将角色描述嵌入提示词
	enhancedPrompt := w.enhancePromptWithCharacters(prompt, characters)
	req := &ai.ImageRequest{
		Prompt: enhancedPrompt,
		Style:  artStyle,
	}
	return w.aiService.GenerateImage(ctx, req)
}

// enhancePromptWithCharacters 将角色描述嵌入提示词（降级方案）
func (w *TaskWorker) enhancePromptWithCharacters(prompt string, characters []CharacterInfo) string {
	if len(characters) == 0 {
		return prompt
	}

	var charDesc strings.Builder
	charDesc.WriteString("Character descriptions for consistency:\n")
	for _, char := range characters {
		charDesc.WriteString(fmt.Sprintf("- %s: %s\n", char.Name, char.Description))
	}
	charDesc.WriteString("\nScene: ")
	charDesc.WriteString(prompt)

	return charDesc.String()
}

// loadHistoryCharacters 从数据库加载历史角色
func (w *TaskWorker) loadHistoryCharacters(ctx context.Context, ids []uint) ([]CharacterInfo, error) {
	var profiles []db.CharacterProfile
	if err := w.database.Where("id IN ?", ids).Find(&profiles).Error; err != nil {
		return nil, err
	}

	characters := make([]CharacterInfo, 0, len(profiles))
	for _, p := range profiles {
		characters = append(characters, CharacterInfo{
			Name:        p.Name,
			Description: p.Description,
			ImageURL:    p.ImageURL,
			ImageKey:    p.ImageKey,
			ProfileID:   p.ID,
		})
	}

	log.Printf("📚 加载了 %d 个历史角色", len(characters))
	return characters, nil
}

// ================== 元数据记录 ==================

// PageMetadata 页面生成元数据
type PageMetadata struct {
	TextModel     string                   `json:"text_model,omitempty"`
	ImageModel    string                   `json:"image_model,omitempty"`
	AudioModel    string                   `json:"audio_model,omitempty"`
	StoryPrompt   string                   `json:"story_prompt,omitempty"`
	ImagePrompt   string                   `json:"image_prompt,omitempty"`
	AudioPromptCn string                   `json:"audio_prompt_cn,omitempty"`
	AudioPromptEn string                   `json:"audio_prompt_en,omitempty"`
	CharacterRefs []map[string]interface{} `json:"character_refs,omitempty"`
	Config        map[string]interface{}   `json:"config,omitempty"`
	GeneratedAt   string                   `json:"generated_at,omitempty"`
}

// recordPageMetadata 记录页面生成元数据
func (w *TaskWorker) recordPageMetadata(page map[string]interface{}, step string, model string, prompt string, characters []CharacterInfo, config map[string]interface{}) {
	// 获取或初始化 metadata
	metadata, ok := page["metadata"].(map[string]interface{})
	if !ok || metadata == nil {
		metadata = make(map[string]interface{})
	}

	// 根据步骤记录不同信息
	switch step {
	case "story":
		metadata["story_prompt"] = prompt
		metadata["text_model"] = model
	case "image":
		metadata["image_prompt"] = prompt
		metadata["image_model"] = model
		// 记录使用的角色参考图
		if len(characters) > 0 {
			charRefs := make([]map[string]interface{}, 0, len(characters))
			for _, c := range characters {
				charRefs = append(charRefs, map[string]interface{}{
					"character_id":   c.ProfileID,
					"character_name": c.Name,
					"image_url":      c.ImageURL,
				})
			}
			metadata["character_refs"] = charRefs
		}
	case "audio_cn":
		metadata["audio_prompt_cn"] = prompt
		metadata["audio_model"] = model
	case "audio_en":
		metadata["audio_prompt_en"] = prompt
		metadata["audio_model"] = model
	}

	// 记录配置和时间戳
	if config != nil {
		metadata["config"] = config
	}
	metadata["generated_at"] = time.Now().Format(time.RFC3339)

	page["metadata"] = metadata
}

// failTask 标记任务失败
func (w *TaskWorker) failTask(task *db.GenerationTask, errMsg string) error {
	task.Status = db.TaskStatusFailed
	task.ErrorMessage = errMsg
	if err := w.database.Save(task).Error; err != nil {
		return fmt.Errorf("更新任务状态失败: %w", err)
	}
	return fmt.Errorf(errMsg)
}

// isTaskCancelled 检查任务是否已被取消
func (w *TaskWorker) isTaskCancelled(taskID uint) bool {
	var task db.GenerationTask
	if err := w.database.First(&task, taskID).Error; err != nil {
		return false
	}
	return task.Status == db.TaskStatusCancelled
}

// decodeBase64Data 解码 Base64 数据（支持 Data URL 格式）
func decodeBase64Data(dataURL string) ([]byte, string, error) {
	mimeType := "application/octet-stream"
	base64Str := dataURL

	if strings.HasPrefix(dataURL, "data:") {
		parts := strings.SplitN(dataURL, ",", 2)
		if len(parts) != 2 {
			return nil, "", fmt.Errorf("无效的 Data URL 格式")
		}
		header := parts[0]
		if strings.Contains(header, ";") {
			mimeType = strings.TrimPrefix(strings.Split(header, ";")[0], "data:")
		}
		base64Str = parts[1]
	}

	data, err := base64.StdEncoding.DecodeString(base64Str)
	if err != nil {
		return nil, "", fmt.Errorf("Base64 解码失败: %w", err)
	}

	return data, mimeType, nil
}

// getFileExtension 根据 MIME 类型获取文件扩展名
func getFileExtension(mimeType string) string {
	// 提取主 MIME 类型（去掉参数如 ;codec=pcm;rate=24000）
	mainType := strings.ToLower(mimeType)
	if idx := strings.Index(mainType, ";"); idx != -1 {
		mainType = strings.TrimSpace(mainType[:idx])
	}

	switch mainType {
	case "image/png":
		return "png"
	case "image/jpeg", "image/jpg":
		return "jpg"
	case "image/webp":
		return "webp"
	case "audio/pcm", "audio/l16":
		return "pcm"
	case "audio/wav":
		return "wav"
	case "audio/mp3", "audio/mpeg":
		return "mp3"
	default:
		return "bin"
	}
}

