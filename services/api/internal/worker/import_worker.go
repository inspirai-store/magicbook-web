package worker

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"path"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/storage"
	"gorm.io/gorm"
)

const ImportQueueKey = "task:queue:import"

// ImportWorker 导入任务执行器
type ImportWorker struct {
	cfg      *config.Config
	rdb      *redis.Client
	database *gorm.DB
	store    storage.ObjectStore
	stopCh   chan struct{}
	wg       sync.WaitGroup
}

// NewImportWorker 创建导入任务执行器
func NewImportWorker(cfg *config.Config, store storage.ObjectStore) *ImportWorker {
	return &ImportWorker{
		cfg:      cfg,
		rdb:      db.RDB,
		database: db.DB,
		store:    store,
		stopCh:   make(chan struct{}),
	}
}

// Start 启动导入任务 worker
func (w *ImportWorker) Start() {
	log.Printf("📦 Import Worker 启动")
	w.wg.Add(1)
	go w.run()
}

// Stop 停止导入任务 worker
func (w *ImportWorker) Stop() {
	log.Println("📦 Import Worker 正在停止...")
	close(w.stopCh)
	w.wg.Wait()
	log.Println("📦 Import Worker 已停止")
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
			if len(result) < 2 {
				continue
			}
			taskID, err := strconv.ParseUint(result[1], 10, 32)
			if err != nil {
				log.Printf("📦 Import Worker 解析任务 ID 失败: %v", err)
				continue
			}

			log.Printf("📦 Import Worker 开始执行任务 %d", taskID)
			if err := w.executeImportTask(ctx, uint(taskID)); err != nil {
				log.Printf("📦 Import Worker 执行任务 %d 失败: %v", taskID, err)
			} else {
				log.Printf("📦 Import Worker 完成任务 %d", taskID)
			}
		}
	}
}

func (w *ImportWorker) executeImportTask(ctx context.Context, taskID uint) error {
	var task db.ImportTask
	if err := w.database.First(&task, taskID).Error; err != nil {
		return fmt.Errorf("任务不存在: %w", err)
	}

	// 已取消则不处理
	if task.Status == db.ImportTaskStatusCancelled {
		return nil
	}

	// 标记为 running
	task.Status = db.ImportTaskStatusRunning
	task.Phase = db.ImportTaskPhaseParsing
	task.ErrorMessage = ""
	if err := w.database.Save(&task).Error; err != nil {
		return fmt.Errorf("更新任务状态失败: %w", err)
	}

	return w.processImport(ctx, &task)
}

func (w *ImportWorker) processImport(ctx context.Context, task *db.ImportTask) error {
	// 阶段 1：读取 ZIP 文件
	log.Printf("[ImportWorker] 任务 %d: 开始解析 ZIP 文件 %s", task.ID, task.ZipFilename)
	zipData, err := w.store.GetObject(ctx, w.cfg.MinIOBucket, task.ZipTempKey)
	if err != nil {
		return w.failTask(task, "读取 ZIP 文件失败: "+err.Error())
	}

	// 解析 ZIP
	zr, err := zip.NewReader(bytes.NewReader(zipData), int64(len(zipData)))
	if err != nil {
		return w.failTask(task, "解析 ZIP 文件失败: "+err.Error())
	}

	// 识别绘本目录
	bookFolders := w.identifyBookFolders(zr)
	if len(bookFolders) == 0 {
		return w.failTask(task, "ZIP 文件中未找到有效的绘本（需要包含 manifest.json）")
	}

	log.Printf("[ImportWorker] 任务 %d: 找到 %d 个绘本", task.ID, len(bookFolders))

	// 检查是否已有子项（可能是重试）
	var existingItemCount int64
	w.database.Model(&db.ImportTaskItem{}).Where("import_task_id = ?", task.ID).Count(&existingItemCount)

	if existingItemCount == 0 {
		// 创建子任务项
		items := make([]db.ImportTaskItem, len(bookFolders))
		for i, folder := range bookFolders {
			items[i] = db.ImportTaskItem{
				ImportTaskID: task.ID,
				ItemIndex:    i,
				Status:       db.ImportTaskItemStatusPending,
				BookFolder:   folder.path,
				BookTitle:    folder.title,
			}
		}
		if err := w.database.Create(&items).Error; err != nil {
			return w.failTask(task, "创建子任务项失败: "+err.Error())
		}
	}

	// 更新任务进度信息
	task.TotalItems = len(bookFolders)
	task.Phase = db.ImportTaskPhaseProcessing
	w.database.Save(task)

	// 阶段 2：处理每个绘本
	var items []db.ImportTaskItem
	if err := w.database.Where("import_task_id = ?", task.ID).Order("item_index ASC").Find(&items).Error; err != nil {
		return w.failTask(task, "加载子任务项失败: "+err.Error())
	}

	// 构建文件映射
	fileMap := make(map[string]*zip.File)
	for _, f := range zr.File {
		fileMap[f.Name] = f
	}

	for i, item := range items {
		// 检查取消
		if w.isTaskCancelled(task.ID) {
			log.Printf("[ImportWorker] 任务 %d 已取消，停止处理", task.ID)
			return nil
		}

		// 跳过已完成的
		if item.Status == db.ImportTaskItemStatusCompleted {
			task.CurrentIndex = i + 1
			w.database.Save(task)
			continue
		}

		// 跳过已失败的（除非是重试）
		if item.Status == db.ImportTaskItemStatusFailed {
			task.CurrentIndex = i + 1
			w.database.Save(task)
			continue
		}

		task.CurrentIndex = i
		w.database.Save(task)

		// 标记子项为 running
		item.Status = db.ImportTaskItemStatusRunning
		item.ErrorMessage = ""
		w.database.Save(&item)

		// 查找该绘本对应的 folder
		var targetFolder *bookFolder
		for _, folder := range bookFolders {
			if folder.path == item.BookFolder {
				targetFolder = &folder
				break
			}
		}

		if targetFolder == nil {
			item.Status = db.ImportTaskItemStatusFailed
			item.ErrorMessage = "找不到对应的绘本目录"
			w.database.Save(&item)
			task.FailedCount++
			w.database.Save(task)
			continue
		}

		// 处理单个绘本
		bookID, uploadedKeys, err := w.processSingleBook(ctx, task, targetFolder, fileMap)
		item.UploadedKeys = toJSONString(uploadedKeys)

		if err != nil {
			log.Printf("[ImportWorker] 任务 %d 子项 %d 失败: %v", task.ID, item.ID, err)
			item.Status = db.ImportTaskItemStatusFailed
			item.ErrorMessage = err.Error()
			task.FailedCount++
		} else {
			log.Printf("[ImportWorker] 任务 %d 子项 %d 成功: BookID=%d", task.ID, item.ID, bookID)
			item.Status = db.ImportTaskItemStatusCompleted
			item.BookID = &bookID
			task.SuccessCount++
		}

		w.database.Save(&item)
		task.CurrentIndex = i + 1
		w.database.Save(task)
	}

	// 完成
	return w.finishTask(task)
}

type bookFolder struct {
	path  string // ZIP 中的路径（前缀）
	title string // 从 manifest 解析的标题
}

func (w *ImportWorker) identifyBookFolders(zr *zip.Reader) []bookFolder {
	var folders []bookFolder
	manifestPaths := make(map[string]bool)

	// 找出所有 manifest.json 的位置
	for _, f := range zr.File {
		cleanName := path.Clean(f.Name)
		if path.Base(cleanName) == "manifest.json" {
			dir := path.Dir(cleanName)
			if dir == "." {
				dir = ""
			}
			manifestPaths[dir] = true
		}
	}

	// 为每个 manifest 创建 bookFolder
	for dir := range manifestPaths {
		prefix := dir
		if prefix != "" {
			prefix = prefix + "/"
		}

		// 尝试读取 manifest 获取标题
		title := ""
		manifestPath := prefix + "manifest.json"
		for _, f := range zr.File {
			if f.Name == manifestPath || path.Clean(f.Name) == path.Clean(manifestPath) {
				if data, err := readZipFile(f); err == nil {
					var manifest struct {
						Title string `json:"title"`
					}
					if json.Unmarshal(data, &manifest) == nil {
						title = manifest.Title
					}
				}
				break
			}
		}

		if title == "" {
			// 使用目录名作为标题
			if dir != "" {
				title = path.Base(dir)
			} else {
				title = "未命名绘本"
			}
		}

		folders = append(folders, bookFolder{
			path:  prefix,
			title: title,
		})
	}

	return folders
}

func (w *ImportWorker) processSingleBook(ctx context.Context, task *db.ImportTask, folder *bookFolder, fileMap map[string]*zip.File) (uint, []string, error) {
	prefix := folder.path
	var uploadedKeys []string

	log.Printf("[ImportWorker] 处理绘本: prefix=%s", prefix)

	// 读取 manifest
	manifestPath := prefix + "manifest.json"
	manifestFile, ok := fileMap[manifestPath]
	if !ok {
		// 尝试清理路径
		for name, f := range fileMap {
			if path.Clean(name) == path.Clean(manifestPath) {
				manifestFile = f
				ok = true
				break
			}
		}
	}
	if !ok {
		return 0, uploadedKeys, fmt.Errorf("找不到 manifest.json")
	}

	manifestData, err := readZipFile(manifestFile)
	if err != nil {
		return 0, uploadedKeys, fmt.Errorf("读取 manifest 失败: %w", err)
	}

	var manifest struct {
		Title       string `json:"title"`
		ChildName   string `json:"child_name"`
		Theme       string `json:"theme"`
		ArtStyle    string `json:"art_style"`
		Description string `json:"description"`
		AgeRange    string `json:"age_range"`
		PageCount   int    `json:"page_count"`
		Tags        []struct {
			Name     string `json:"name"`
			Category string `json:"category"`
		} `json:"tags"`
	}
	if err := json.Unmarshal(manifestData, &manifest); err != nil {
		return 0, uploadedKeys, fmt.Errorf("解析 manifest 失败: %w", err)
	}

	// 处理标签
	var tags []db.Tag
	for _, tReq := range manifest.Tags {
		var tag db.Tag
		if err := w.database.Where("name = ? AND category = ?", tReq.Name, tReq.Category).First(&tag).Error; err != nil {
			// 创建新标签
			tag = db.Tag{Name: tReq.Name, Category: tReq.Category}
			w.database.Create(&tag)
		}
		tags = append(tags, tag)
	}

	// 生成新的 content key
	bookUUID := uuid.New().String()
	contentKeyPrefix := fmt.Sprintf("books/imported-%s/", bookUUID)

	var uploads []storage.ObjectUpload

	// 查找并上传封面
	coverKey := ""
	for name, f := range fileMap {
		if !strings.HasPrefix(name, prefix) && prefix != "" {
			continue
		}
		baseName := path.Base(name)
		if baseName == "cover.png" || baseName == "cover.jpg" || baseName == "cover.jpeg" || baseName == "cover.webp" {
			data, err := readZipFile(f)
			if err != nil {
				continue
			}
			ext := getExtension(name, "png")
			coverKey = contentKeyPrefix + "cover." + ext
			uploads = append(uploads, storage.ObjectUpload{
				Key:         coverKey,
				Data:        data,
				ContentType: getMimeType(ext),
			})
			break
		}
	}

	// 上传每一页的内容
	for i := 1; i <= manifest.PageCount; i++ {
		pagePrefix := fmt.Sprintf("%spages/page_%d/", prefix, i)

		// 文本
		if f, ok := findFileWithPrefix(fileMap, pagePrefix+"text.json"); ok {
			data, _ := readZipFile(f)
			key := fmt.Sprintf("%spage-%d.json", contentKeyPrefix, i)
			uploads = append(uploads, storage.ObjectUpload{
				Key:         key,
				Data:        data,
				ContentType: "application/json",
			})
		}

		// 图片
		for _, ext := range []string{"png", "jpg", "jpeg", "webp"} {
			if f, ok := findFileWithPrefix(fileMap, pagePrefix+"image."+ext); ok {
				data, _ := readZipFile(f)
				key := fmt.Sprintf("%spage-%d-image.%s", contentKeyPrefix, i, ext)
				uploads = append(uploads, storage.ObjectUpload{
					Key:         key,
					Data:        data,
					ContentType: getMimeType(ext),
				})
				break
			}
		}

		// 音频
		for _, ext := range []string{"mp3", "pcm", "wav", "bin"} {
			if f, ok := findFileWithPrefix(fileMap, pagePrefix+"audio_cn."+ext); ok {
				data, _ := readZipFile(f)
				key := fmt.Sprintf("%spage-%d-audio-cn.%s", contentKeyPrefix, i, ext)
				uploads = append(uploads, storage.ObjectUpload{
					Key:         key,
					Data:        data,
					ContentType: getMimeType(ext),
				})
			}
			if f, ok := findFileWithPrefix(fileMap, pagePrefix+"audio_en."+ext); ok {
				data, _ := readZipFile(f)
				key := fmt.Sprintf("%spage-%d-audio-en.%s", contentKeyPrefix, i, ext)
				uploads = append(uploads, storage.ObjectUpload{
					Key:         key,
					Data:        data,
					ContentType: getMimeType(ext),
				})
			}
		}
	}

	// 批量上传
	log.Printf("[ImportWorker] 准备上传 %d 个文件", len(uploads))
	if err := w.store.PutObjectBatch(ctx, w.cfg.MinIOBucket, uploads); err != nil {
		return 0, uploadedKeys, fmt.Errorf("上传文件失败: %w", err)
	}

	// 记录已上传的 key
	for _, u := range uploads {
		uploadedKeys = append(uploadedKeys, u.Key)
	}

	// 检查标题是否重名，只有重名时才添加 _imported 后缀
	finalTitle := manifest.Title
	var existingCount int64
	w.database.Model(&db.Book{}).Where("title = ?", manifest.Title).Count(&existingCount)
	if existingCount > 0 {
		finalTitle = manifest.Title + "_imported"
	}

	// 创建绘本记录
	book := db.Book{
		Title:       finalTitle,
		ChildName:   manifest.ChildName,
		Theme:       manifest.Theme,
		ArtStyle:    manifest.ArtStyle,
		Description: manifest.Description,
		AgeRange:    manifest.AgeRange,
		PageCount:   manifest.PageCount,
		ContentKey:  contentKeyPrefix,
		Status:      "draft",
		Tags:        tags,
		CreatorID:   task.CreatorID,
	}

	if coverKey != "" {
		book.CoverURL = w.store.GetPublicURL(w.cfg.MinIOBucket, coverKey)
	}

	if err := w.database.Create(&book).Error; err != nil {
		return 0, uploadedKeys, fmt.Errorf("创建绘本记录失败: %w", err)
	}

	return book.ID, uploadedKeys, nil
}

func (w *ImportWorker) failTask(task *db.ImportTask, errMsg string) error {
	task.Status = db.ImportTaskStatusFailed
	task.ErrorMessage = errMsg
	_ = w.database.Save(task).Error
	return fmt.Errorf(errMsg)
}

func (w *ImportWorker) finishTask(task *db.ImportTask) error {
	// 全失败 => failed；否则 => completed
	if task.TotalItems > 0 && task.SuccessCount == 0 && task.FailedCount > 0 {
		task.Status = db.ImportTaskStatusFailed
		task.ErrorMessage = "全部子项失败"
	} else {
		task.Status = db.ImportTaskStatusCompleted
	}
	return w.database.Save(task).Error
}

func (w *ImportWorker) isTaskCancelled(taskID uint) bool {
	var task db.ImportTask
	if err := w.database.First(&task, taskID).Error; err != nil {
		return false
	}
	return task.Status == db.ImportTaskStatusCancelled
}

// Helper functions

func readZipFile(f *zip.File) ([]byte, error) {
	rc, err := f.Open()
	if err != nil {
		return nil, err
	}
	defer rc.Close()
	return io.ReadAll(rc)
}

func findFileWithPrefix(fileMap map[string]*zip.File, targetPath string) (*zip.File, bool) {
	// 直接查找
	if f, ok := fileMap[targetPath]; ok {
		return f, true
	}
	// 清理路径后查找
	cleanTarget := path.Clean(targetPath)
	for name, f := range fileMap {
		if path.Clean(name) == cleanTarget {
			return f, true
		}
	}
	return nil, false
}

func toJSONString(keys []string) string {
	if len(keys) == 0 {
		return "[]"
	}
	data, _ := json.Marshal(keys)
	return string(data)
}

func getExtension(filename, defaultExt string) string {
	ext := path.Ext(filename)
	if ext == "" {
		return defaultExt
	}
	return strings.TrimPrefix(ext, ".")
}

func getMimeType(ext string) string {
	switch ext {
	case "png":
		return "image/png"
	case "jpg", "jpeg":
		return "image/jpeg"
	case "webp":
		return "image/webp"
	case "mp3":
		return "audio/mpeg"
	case "wav":
		return "audio/wav"
	case "pcm":
		return "audio/l16"
	default:
		return "application/octet-stream"
	}
}
