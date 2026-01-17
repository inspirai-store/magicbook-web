package handlers

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/yuni-ai/magic-book/internal/ai"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/storage"
	"github.com/yuni-ai/magic-book/internal/utils"
)

// BookResponse 书籍响应结构
type BookResponse struct {
	ID          uint           `json:"id"`
	Title       string         `json:"title"`
	ChildName   string         `json:"child_name"`
	Theme       string         `json:"theme"`
	ArtStyle    string         `json:"art_style"`
	PageCount   int            `json:"page_count"`
	CoverURL    string         `json:"cover_url"`
	ContentKey  string         `json:"content_key"`
	Description string         `json:"description"`
	AgeRange    string         `json:"age_range"`
	Status      string         `json:"status"`
	CreatorID   uint           `json:"creator_id"`
	Tags        []db.Tag       `json:"tags,omitempty"`
	CreatedAt   string         `json:"created_at"`
	UpdatedAt   string         `json:"updated_at"`
	PublishedAt string         `json:"published_at,omitempty"`
}

// bookToResponse 转换书籍模型为响应，处理 URL 前缀
func bookToResponse(book *db.Book, cfg *config.Config) BookResponse {
	coverURL := book.CoverURL

	// 处理 CoverURL：如果有值，从旧 URL 中提取 key 并使用公开访问端点重新生成
	if coverURL != "" && objectStore != nil {
		// 从 URL 中提取 key
		// 例如：http://minio-api.dev-services.svc.cluster.local:9000/magicbook/covers/xxx.png
		// 提取：covers/xxx.png
		parts := strings.Split(coverURL, "/")
		if len(parts) >= 2 {
			// 查找 bucket 后面的部分
			foundBucket := false
			var keyParts []string
			for _, part := range parts {
				if foundBucket {
					keyParts = append(keyParts, part)
				} else if part == cfg.MinIOBucket {
					foundBucket = true
				}
			}
			if len(keyParts) > 0 {
				imageKey := strings.Join(keyParts, "/")
				coverURL = objectStore.GetPublicURL(cfg.MinIOBucket, imageKey)
			}
		}
	}

	publishedAt := ""
	if book.PublishedAt != nil {
		publishedAt = book.PublishedAt.Format("2006-01-02 15:04:05")
	}

	return BookResponse{
		ID:          book.ID,
		Title:       book.Title,
		ChildName:   book.ChildName,
		Theme:       book.Theme,
		ArtStyle:    book.ArtStyle,
		PageCount:   book.PageCount,
		CoverURL:    coverURL,
		ContentKey:  book.ContentKey,
		Description: book.Description,
		AgeRange:    book.AgeRange,
		Status:      book.Status,
		CreatorID:   book.CreatorID,
		Tags:        book.Tags,
		CreatedAt:   book.CreatedAt.Format("2006-01-02 15:04:05"),
		UpdatedAt:   book.UpdatedAt.Format("2006-01-02 15:04:05"),
		PublishedAt: publishedAt,
	}
}

// HealthCheck 健康检查
func HealthCheck(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"status":    "ok",
		"timestamp": time.Now().Unix(),
		"service":   "magic-book-api",
	})
}

// ListBooks 获取书籍列表
func ListBooks(c *gin.Context) {
	var books []db.Book
	if err := db.DB.Order("created_at DESC").Find(&books).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	// 获取 config
	cfgValue, exists := c.Get("config")
	if !exists {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "配置未找到"})
		return
	}
	cfg := cfgValue.(*config.Config)

	// 转换为响应格式
	responses := make([]BookResponse, len(books))
	for i, book := range books {
		responses[i] = bookToResponse(&book, cfg)
	}

	c.JSON(http.StatusOK, responses)
}

// CreateBook 创建书籍
func CreateBook(c *gin.Context) {
	var book db.Book
	if err := c.ShouldBindJSON(&book); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// 从 JWT 获取创建者 ID（管理员）
	if userID, exists := c.Get("user_id"); exists {
		book.CreatorID = uint(userID.(float64))
	}

	// 获取 config
	cfgValue, exists := c.Get("config")
	if !exists {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "配置未找到"})
		return
	}
	cfg := cfgValue.(*config.Config)

	// 创建书籍记录
	if err := db.DB.Create(&book).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建失败"})
		return
	}

	// 如果有临时 content_key，重命名为正式路径
	if book.ContentKey != "" && objectStore != nil && strings.HasPrefix(book.ContentKey, "books/temp-") {
		ctx := context.Background()

		oldPrefix := book.ContentKey
		newPrefix := fmt.Sprintf("books/%d/", book.ID)

		store, ok := objectStore.(interface {
			CopyObject(ctx context.Context, bucket, srcKey, dstKey string) error
			RemoveObject(ctx context.Context, bucket, key string) error
		})

		if ok {
			// 逐个复制对象到正式路径
			for i := 1; i <= book.PageCount; i++ {
				// 复制 page JSON
				oldKey := fmt.Sprintf("%spage-%d.json", oldPrefix, i)
				newKey := fmt.Sprintf("%spage-%d.json", newPrefix, i)
				if err := store.CopyObject(ctx, cfg.MinIOBucket, oldKey, newKey); err == nil {
					_ = store.RemoveObject(ctx, cfg.MinIOBucket, oldKey)
				}

				// 复制图片（尝试多种扩展名）
				for _, ext := range []string{"png", "jpg", "webp"} {
					oldKey := fmt.Sprintf("%spage-%d-image.%s", oldPrefix, i, ext)
					newKey := fmt.Sprintf("%spage-%d-image.%s", newPrefix, i, ext)
					if err := store.CopyObject(ctx, cfg.MinIOBucket, oldKey, newKey); err == nil {
						_ = store.RemoveObject(ctx, cfg.MinIOBucket, oldKey)
						break
					}
				}

				// 复制音频（尝试多种扩展名）
				for _, ext := range []string{"pcm", "wav", "mp3"} {
					oldKeyCn := fmt.Sprintf("%spage-%d-audio-cn.%s", oldPrefix, i, ext)
					newKeyCn := fmt.Sprintf("%spage-%d-audio-cn.%s", newPrefix, i, ext)
					if err := store.CopyObject(ctx, cfg.MinIOBucket, oldKeyCn, newKeyCn); err == nil {
						_ = store.RemoveObject(ctx, cfg.MinIOBucket, oldKeyCn)
					}

					oldKeyEn := fmt.Sprintf("%spage-%d-audio-en.%s", oldPrefix, i, ext)
					newKeyEn := fmt.Sprintf("%spage-%d-audio-en.%s", newPrefix, i, ext)
					if err := store.CopyObject(ctx, cfg.MinIOBucket, oldKeyEn, newKeyEn); err == nil {
						_ = store.RemoveObject(ctx, cfg.MinIOBucket, oldKeyEn)
					}
				}
			}

			// 更新数据库中的 content_key
			book.ContentKey = newPrefix
			db.DB.Model(&book).Update("content_key", newPrefix)
		}
	}

	c.JSON(http.StatusCreated, bookToResponse(&book, cfg))
}

// GetBook 获取单个书籍
func GetBook(c *gin.Context) {
	id := c.Param("id")
	var book db.Book
	if err := db.DB.First(&book, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "书籍不存在"})
		return
	}

	// 获取 config
	cfgValue, exists := c.Get("config")
	if !exists {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "配置未找到"})
		return
	}
	cfg := cfgValue.(*config.Config)

	c.JSON(http.StatusOK, bookToResponse(&book, cfg))
}

// UpdateBook 更新书籍
func UpdateBook(c *gin.Context) {
	id := c.Param("id")
	var book db.Book
	if err := db.DB.First(&book, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "书籍不存在"})
		return
	}

	if err := c.ShouldBindJSON(&book); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := db.DB.Save(&book).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新失败"})
		return
	}

	// 获取 config
	cfgValue, exists := c.Get("config")
	if !exists {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "配置未找到"})
		return
	}
	cfg := cfgValue.(*config.Config)

	c.JSON(http.StatusOK, bookToResponse(&book, cfg))
}

// DeleteBook 删除书籍（软删除）
func DeleteBook(c *gin.Context) {
	id := c.Param("id")
	if err := db.DB.Delete(&db.Book{}, id).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "删除失败"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "删除成功"})
}

// UploadBookContentRequest 上传绘本内容请求
type UploadBookContentRequest struct {
	Pages []map[string]interface{} `json:"pages" binding:"required"`
}

// UploadBookContentResponse 上传绘本内容响应
type UploadBookContentResponse struct {
	ContentKey string `json:"content_key"`
	PageCount  int    `json:"page_count"`
}

// decodeBase64Data 解码 Base64 数据（支持 Data URL 格式）
// 返回：二进制数据、MIME 类型、错误
func decodeBase64Data(dataURL string) ([]byte, string, error) {
	// 如果是 Data URL 格式（data:image/png;base64,xxx），先提取 Base64 部分
	mimeType := "application/octet-stream" // 默认类型
	base64Str := dataURL
	
	if strings.HasPrefix(dataURL, "data:") {
		parts := strings.SplitN(dataURL, ",", 2)
		if len(parts) != 2 {
			return nil, "", fmt.Errorf("无效的 Data URL 格式")
		}
		// 提取 MIME 类型
		header := parts[0] // data:image/png;base64
		if strings.Contains(header, ";") {
			mimeType = strings.TrimPrefix(strings.Split(header, ";")[0], "data:")
		}
		base64Str = parts[1]
	}
	
	// 解码 Base64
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

// UploadBookContent 上传绘本完整内容到对象存储（分片存储）
func UploadBookContent(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req UploadBookContentRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
			return
		}

		if len(req.Pages) == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "pages 不能为空"})
			return
		}

		// 检查对象存储是否初始化
		if objectStore == nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储未初始化"})
			return
		}

		// 生成临时目录路径（使用 UUID 避免冲突）
		tempID := uuid.New().String()
		contentKeyPrefix := fmt.Sprintf("books/temp-%s/", tempID)
		
		ctx := context.Background()
		
		// 准备批量上传的对象列表
		var uploads []storage.ObjectUpload
		
		// 遍历每一页，提取并上传对象
		for i, page := range req.Pages {
			pageNum := i + 1
			
			// 1. 提取文本数据并保存为 JSON
			pageData := map[string]interface{}{
				"textCn":      page["textCn"],
				"textEn":      page["textEn"],
				"imagePrompt": page["imagePrompt"],
			}
			pageJSON, err := json.Marshal(pageData)
		if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": fmt.Sprintf("序列化第 %d 页失败: %v", pageNum, err)})
			return
		}
			uploads = append(uploads, storage.ObjectUpload{
				Key:         fmt.Sprintf("%spage-%d.json", contentKeyPrefix, pageNum),
				Data:        pageJSON,
				ContentType: "application/json",
			})
			
		// 2. 提取图片数据（如果存在）
		if imageURL, ok := page["imageUrl"].(string); ok && imageURL != "" {
			// 如果是 Base64 Data URL，解码并上传
			if strings.HasPrefix(imageURL, "data:") {
				imageData, mimeType, err := decodeBase64Data(imageURL)
				if err != nil {
					// 图片解析失败，记录警告但不中断（可能是外部 URL）
					fmt.Printf("警告: 第 %d 页图片解析失败: %v\n", pageNum, err)
				} else {
					ext := getFileExtension(mimeType)
					uploads = append(uploads, storage.ObjectUpload{
						Key:         fmt.Sprintf("%spage-%d-image.%s", contentKeyPrefix, pageNum, ext),
						Data:        imageData,
						ContentType: mimeType,
					})
				}
			}
			// 如果是外部 URL（如 https://...），不处理，前端直接使用
		}
			
			// 3. 提取中文音频（如果存在）
			if audioCn, ok := page["audioDataCn"].(string); ok && audioCn != "" {
				audioData, mimeType, err := decodeBase64Data(audioCn)
				if err != nil {
					fmt.Printf("警告: 第 %d 页中文音频解析失败: %v\n", pageNum, err)
				} else {
					ext := getFileExtension(mimeType)
					uploads = append(uploads, storage.ObjectUpload{
						Key:         fmt.Sprintf("%spage-%d-audio-cn.%s", contentKeyPrefix, pageNum, ext),
						Data:        audioData,
						ContentType: mimeType,
					})
				}
			}
			
			// 4. 提取英文音频（如果存在）
			if audioEn, ok := page["audioDataEn"].(string); ok && audioEn != "" {
				audioData, mimeType, err := decodeBase64Data(audioEn)
				if err != nil {
					fmt.Printf("警告: 第 %d 页英文音频解析失败: %v\n", pageNum, err)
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
		
		// 批量上传所有对象
		store, ok := objectStore.(interface {
			PutObjectBatch(ctx context.Context, bucket string, objects []storage.ObjectUpload) error
		})
		
		if !ok {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储不支持批量上传"})
			return
		}

		if err := store.PutObjectBatch(ctx, cfg.MinIOBucket, uploads); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "批量上传失败: " + err.Error()})
			return
		}

		c.JSON(http.StatusOK, UploadBookContentResponse{
			ContentKey: contentKeyPrefix,
			PageCount:  len(req.Pages),
		})
	}
}

// GetBookContent 获取绘本完整内容（管理端使用，返回插槽 URL 列表）
func GetBookContent(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		bookID := c.Param("id")

		// 查询书籍记录
		var book db.Book
		if err := db.DB.First(&book, bookID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "书籍不存在"})
			return
		}

		// 检查是否有 content_key
		if book.ContentKey == "" {
			c.JSON(http.StatusOK, gin.H{"page_count": 0, "pages": []interface{}{}})
			return
		}

		// 检查对象存储是否初始化
		if objectStore == nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储未初始化"})
			return
		}

		// 检查是否有 page_count
		if book.PageCount <= 0 {
			c.JSON(http.StatusOK, gin.H{"page_count": 0, "pages": []interface{}{}})
			return
		}

		// 获取公开 URL 生成器和对象存在检查器
		store, ok := objectStore.(interface {
			GetPublicURL(bucket, objectKey string) string
			ObjectExists(ctx context.Context, bucket, objectKey string) (bool, error)
		})

		if !ok {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储不支持公开 URL"})
			return
		}

		// 支持的音频扩展名列表（按优先级排序）
		audioExtensions := []string{"mp3", "pcm", "wav", "bin"}

		// 查找实际存在的音频文件
		findAudioURL := func(prefix string, pageNum int, audioType string) string {
			for _, ext := range audioExtensions {
				key := fmt.Sprintf("%spage-%d-audio-%s.%s", prefix, pageNum, audioType, ext)
				exists, err := store.ObjectExists(c.Request.Context(), cfg.MinIOBucket, key)
				if err == nil && exists {
					return store.GetPublicURL(cfg.MinIOBucket, key)
				}
			}
			return "" // 没有找到音频文件
		}

		// 支持的图片扩展名列表
		imageExtensions := []string{"png", "jpg", "jpeg", "webp"}

		// 查找实际存在的图片文件
		findImageURL := func(prefix string, pageNum int) string {
			for _, ext := range imageExtensions {
				key := fmt.Sprintf("%spage-%d-image.%s", prefix, pageNum, ext)
				exists, err := store.ObjectExists(c.Request.Context(), cfg.MinIOBucket, key)
				if err == nil && exists {
					return store.GetPublicURL(cfg.MinIOBucket, key)
				}
			}
			return "" // 没有找到图片文件
		}

		// 生成插槽 URL 列表
		type PageSlot struct {
			TextURL    string `json:"text_url"`
			ImageURL   string `json:"image_url,omitempty"`
			AudioCnURL string `json:"audio_cn_url,omitempty"`
			AudioEnURL string `json:"audio_en_url,omitempty"`
		}

		var pageSlots []PageSlot
		contentPrefix := book.ContentKey

		for i := 1; i <= book.PageCount; i++ {
			slot := PageSlot{
				TextURL:    store.GetPublicURL(cfg.MinIOBucket, fmt.Sprintf("%spage-%d.json", contentPrefix, i)),
				ImageURL:   findImageURL(contentPrefix, i),
				AudioCnURL: findAudioURL(contentPrefix, i, "cn"),
				AudioEnURL: findAudioURL(contentPrefix, i, "en"),
			}
			pageSlots = append(pageSlots, slot)
		}

		c.JSON(http.StatusOK, gin.H{
			"page_count": book.PageCount,
			"pages":      pageSlots,
		})
	}
}

// RegeneratePageRequest 单页重新生成请求
type RegeneratePageRequest struct {
	ContentType  string `json:"content_type" binding:"required"` // text, image, audio_cn, audio_en
	Prompt       string `json:"prompt"`                          // 自定义提示词（可选）
	ArtStyle     string `json:"art_style"`                       // 画风（图片重新生成时使用）
	Voice        string `json:"voice"`                           // 声音（音频重新生成时使用）
	CharacterIDs []uint `json:"character_ids"`                   // 角色 ID 列表（图片重新生成时使用）
}

// RegeneratePageContent 单页内容重新生成
// POST /api/admin/books/:id/pages/:pageNum/regenerate
func RegeneratePageContent(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		bookID := c.Param("id")
		pageNumStr := c.Param("pageNum")

		var req RegeneratePageRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
			return
		}

		// 查询书籍
		var book db.Book
		if err := db.DB.First(&book, bookID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "书籍不存在"})
			return
		}

		// 解析页码
		var pageNum int
		if _, err := fmt.Sscanf(pageNumStr, "%d", &pageNum); err != nil || pageNum < 1 || pageNum > book.PageCount {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的页码"})
			return
		}

		// 检查对象存储是否初始化
		if objectStore == nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储未初始化"})
			return
		}

		ctx := c.Request.Context()

		// 获取 AI 服务
		aiSvc := ai.GetService()
		if aiSvc == nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "AI 服务未初始化"})
			return
		}

		var result map[string]interface{}

		switch req.ContentType {
		case "image":
			// 重新生成图片
			prompt := req.Prompt
			if prompt == "" {
				// 尝试从对象存储读取原始提示词
				prompt = "Generate a children's book illustration" // 默认提示词
			}

			// 加载角色参考图（如果有）
			var refs []ai.ReferenceImage
			if len(req.CharacterIDs) > 0 {
				var characters []db.CharacterProfile
				if err := db.DB.Where("id IN ?", req.CharacterIDs).Find(&characters).Error; err == nil {
					for _, char := range characters {
						if char.ImageKey != "" {
							imageData, err := objectStore.GetObject(ctx, cfg.MinIOBucket, char.ImageKey)
							if err == nil && len(imageData) > 0 {
								refs = append(refs, ai.ReferenceImage{
									Data:     imageData,
									MimeType: "image/png",
									Role:     char.Name,
								})
							}
						}
					}
				}
			}

			// 生成图片
			var imageResp *ai.ImageResponse
			var err error
			if len(refs) > 0 {
				imageReq := &ai.ImageRequestWithRef{
					ImageRequest: ai.ImageRequest{
						Prompt: prompt,
						Style:  req.ArtStyle,
					},
					ReferenceImages: refs,
				}
				imageResp, err = aiSvc.GenerateImageWithRef(ctx, imageReq)
			} else {
				imageReq := &ai.ImageRequest{
					Prompt: prompt,
					Style:  req.ArtStyle,
				}
				imageResp, err = aiSvc.GenerateImage(ctx, imageReq)
			}

			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "生成图片失败: " + err.Error()})
				return
			}

			// 保存到对象存储
			imageData, _ := base64.StdEncoding.DecodeString(imageResp.ImageBase64)
			mimeType := imageResp.MimeType

			// 压缩图片到 200KB 以下
			compressedData, compressedMime, compressErr := utils.CompressImageWithDefaults(imageData, mimeType)
			if compressErr != nil {
				log.Printf("⚠️ 图片压缩失败，使用原始图片: %v", compressErr)
			} else {
				imageData = compressedData
				mimeType = compressedMime
				log.Printf("✅ 图片压缩完成: %d KB → %d KB", len(imageResp.ImageBase64)*3/4/1024, len(imageData)/1024)
			}

			ext := getFileExtension(mimeType)
			imageKey := fmt.Sprintf("%spage-%d-image.%s", book.ContentKey, pageNum, ext)
			if err := objectStore.PutObject(ctx, cfg.MinIOBucket, imageKey, imageData, mimeType); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "保存图片失败: " + err.Error()})
				return
			}

			result = map[string]interface{}{
				"type":      "image",
				"image_url": objectStore.GetPublicURL(cfg.MinIOBucket, imageKey),
				"page_num":  pageNum,
			}

		case "audio_cn", "audio_en":
			// 重新生成音频
			text := req.Prompt
			if text == "" {
				// 尝试从 page JSON 读取文本
				store2, ok := objectStore.(interface {
					GetObject(ctx context.Context, bucket, objectKey string) ([]byte, error)
				})
				if ok {
					pageKey := fmt.Sprintf("%spage-%d.json", book.ContentKey, pageNum)
					pageData, err := store2.GetObject(ctx, cfg.MinIOBucket, pageKey)
					if err == nil {
						var pageJSON map[string]interface{}
						if json.Unmarshal(pageData, &pageJSON) == nil {
							textField := "textCn"
							if req.ContentType == "audio_en" {
								textField = "textEn"
							}
							if t, ok := pageJSON[textField].(string); ok && t != "" {
								text = t
								log.Printf("✅ 从 page JSON 读取到 %s 文本: %s", textField, text[:min(50, len(text))])
							}
						}
					} else {
						log.Printf("⚠️ 读取 page JSON 失败: %v", err)
					}
				}
				if text == "" {
					c.JSON(http.StatusBadRequest, gin.H{"error": "文本内容不能为空，请在请求中提供 prompt 参数或确保 page JSON 中包含文本"})
					return
				}
			}

			voice := req.Voice
			if voice == "" {
				if req.ContentType == "audio_cn" {
					voice = "Kore"
				} else {
					voice = "Puck"
				}
			}

			audioReq := &ai.AudioRequest{
				Text:  text,
				Voice: voice,
			}
			audioResp, err := aiSvc.GenerateAudio(ctx, audioReq)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "生成音频失败: " + err.Error()})
				return
			}

			// 保存到对象存储
			audioData, _ := base64.StdEncoding.DecodeString(audioResp.AudioBase64)
			mimeType := audioResp.MimeType
			log.Printf("🎵 音频生成完成，MIME 类型: %s, 数据大小: %d bytes", mimeType, len(audioData))

			// 如果是 PCM 格式，必须转换为 MP3（小程序不支持 PCM）
			if utils.IsPCMFormat(mimeType) {
				mp3Data, convErr := utils.ConvertPCMToMP3(audioData)
				if convErr != nil {
					log.Printf("❌ 单页音频 PCM→MP3 转换失败: %v", convErr)
					c.JSON(http.StatusInternalServerError, gin.H{"error": "音频转换失败，请确保服务器已安装 ffmpeg: " + convErr.Error()})
					return
				}
				audioData = mp3Data
				mimeType = "audio/mpeg"
				log.Printf("✅ 单页音频 PCM→MP3 转换成功")
			}

			ext := getFileExtension(mimeType)
			audioType := "cn"
			if req.ContentType == "audio_en" {
				audioType = "en"
			}
			audioKey := fmt.Sprintf("%spage-%d-audio-%s.%s", book.ContentKey, pageNum, audioType, ext)
			if err := objectStore.PutObject(ctx, cfg.MinIOBucket, audioKey, audioData, mimeType); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "保存音频失败: " + err.Error()})
				return
			}

			result = map[string]interface{}{
				"type":      req.ContentType,
				"audio_url": objectStore.GetPublicURL(cfg.MinIOBucket, audioKey),
				"page_num":  pageNum,
			}

		default:
			c.JSON(http.StatusBadRequest, gin.H{"error": "不支持的内容类型: " + req.ContentType})
			return
		}

		c.JSON(http.StatusOK, result)
	}
}

// extractKeyFromURL 从公开 URL 中提取对象 Key
func extractKeyFromURL(url, bucket string) string {
	if url == "" || bucket == "" {
		return ""
	}
	// 格式通常是 http://endpoint/bucket/path/to/object
	searchStr := "/" + bucket + "/"
	idx := strings.Index(url, searchStr)
	if idx == -1 {
		return ""
	}
	return url[idx+len(searchStr):]
}

// CheckAndFixBook 检查并修复绘本缺失的组件
// POST /api/admin/books/:id/check-fix
func CheckAndFixBook(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		bookID := c.Param("id")

		// 查询书籍记录
		var book db.Book
		if err := db.DB.First(&book, bookID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "书籍不存在"})
			return
		}

		// 检查对象存储是否初始化
		if objectStore == nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "对象存储未初始化"})
			return
		}

		// 获取 AI 服务
		aiSvc := ai.GetService()
		if aiSvc == nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "AI 服务未初始化"})
			return
		}

		ctx := c.Request.Context()
		fixedItems := []string{}
		errors := []string{}

		// 1. 检查并生成梗概（Description）
		// 逻辑：如果为空、太短（少于 10 个字符）或包含 AI 废话，则重新生成
		descMissing := book.Description == "" || len([]rune(book.Description)) < 10 || strings.Contains(book.Description, "为您提供") || strings.Contains(book.Description, "好的")
		if descMissing && book.PageCount > 0 && book.ContentKey != "" {
			// 从前几页文本生成梗概
			summary, err := generateSummaryFromPages(ctx, cfg, &book, objectStore, aiSvc)
			if err != nil {
				errors = append(errors, fmt.Sprintf("生成梗概失败: %v", err))
			} else {
				book.Description = summary
				fixedItems = append(fixedItems, "description")
			}
		}

		// 2. 检查并生成封面（CoverURL）
		// 逻辑：如果为空或存储中的文件不存在，则重新生成
		coverMissing := book.CoverURL == ""
		if !coverMissing {
			key := extractKeyFromURL(book.CoverURL, cfg.MinIOBucket)
			if key != "" {
				exists, _ := objectStore.ObjectExists(ctx, cfg.MinIOBucket, key)
				if !exists {
					coverMissing = true
				}
			} else {
				coverMissing = true
			}
		}

		if coverMissing && book.ContentKey != "" {
			coverURL, err := generateCoverImage(ctx, cfg, &book, objectStore, aiSvc)
			if err != nil {
				errors = append(errors, fmt.Sprintf("生成封面失败: %v", err))
			} else {
				book.CoverURL = coverURL
				fixedItems = append(fixedItems, "cover")
			}
		}

		// 3. 检查并修复每一页的组件
		if book.PageCount > 0 && book.ContentKey != "" {
			pageErrors := fixPageComponents(ctx, cfg, &book, objectStore, aiSvc, &fixedItems)
			errors = append(errors, pageErrors...)
		}

		// 4. 更新数据库
		if len(fixedItems) > 0 {
			updates := map[string]interface{}{}
			for _, item := range fixedItems {
				if item == "description" {
					updates["description"] = book.Description
				}
				if item == "cover" {
					updates["cover_url"] = book.CoverURL
				}
			}
			if len(updates) > 0 {
				if err := db.DB.Model(&book).Updates(updates).Error; err != nil {
					errors = append(errors, fmt.Sprintf("更新数据库失败: %v", err))
				}
			}
		}

		c.JSON(http.StatusOK, gin.H{
			"book_id":     book.ID,
			"fixed_items": fixedItems,
			"errors":      errors,
			"success":     len(errors) == 0,
		})
	}
}

// generateSummaryFromPages 从页面文本生成故事梗概
func generateSummaryFromPages(ctx context.Context, cfg *config.Config, book *db.Book, store storage.ObjectStore, aiSvc *ai.Service) (string, error) {
	// 读取前 3 页的文本
	var pageTexts []string
	store2, ok := store.(interface {
		GetObject(ctx context.Context, bucket, objectKey string) ([]byte, error)
	})
	if !ok {
		return "", fmt.Errorf("对象存储不支持读取操作")
	}

	maxPages := 3
	if book.PageCount < maxPages {
		maxPages = book.PageCount
	}

	for i := 1; i <= maxPages; i++ {
		pageKey := fmt.Sprintf("%spage-%d.json", book.ContentKey, i)
		pageData, err := store2.GetObject(ctx, cfg.MinIOBucket, pageKey)
		if err != nil {
			continue // 跳过读取失败的页面
		}

		var pageJSON map[string]interface{}
		if err := json.Unmarshal(pageData, &pageJSON); err != nil {
			continue
		}

		if textCn, ok := pageJSON["textCn"].(string); ok && textCn != "" {
			pageTexts = append(pageTexts, textCn)
		}
	}

	if len(pageTexts) == 0 {
		return "", fmt.Errorf("无法读取页面文本")
	}

	// 使用 AI 生成梗概
	prompt := fmt.Sprintf("你是一个专业的儿童绘本编辑。请为以下绘本内容生成一个简短的故事梗概（2-3句话）。要求：直接给出内容，不要包含任何前导词（如'好的'、'为您提供'等），适合在 H5 页面展示。\n\n内容如下：\n%s", strings.Join(pageTexts, "\n\n"))
	textResp, err := aiSvc.GenerateText(ctx, &ai.TextRequest{
		Prompt:      prompt,
		MaxTokens:   200,
		Temperature: 0.7,
	})
	if err != nil {
		return "", err
	}

	return strings.TrimSpace(textResp.Content), nil
}

// generateCoverImage 生成封面图
func generateCoverImage(ctx context.Context, cfg *config.Config, book *db.Book, store storage.ObjectStore, aiSvc *ai.Service) (string, error) {
	// 读取第一页的 imagePrompt 作为封面参考
	store2, ok := store.(interface {
		GetObject(ctx context.Context, bucket, objectKey string) ([]byte, error)
	})
	if !ok {
		return "", fmt.Errorf("对象存储不支持读取操作")
	}

	pageKey := fmt.Sprintf("%spage-1.json", book.ContentKey)
	pageData, err := store2.GetObject(ctx, cfg.MinIOBucket, pageKey)
	if err != nil {
		return "", fmt.Errorf("读取第一页失败: %w", err)
	}

	var pageJSON map[string]interface{}
	if err := json.Unmarshal(pageData, &pageJSON); err != nil {
		return "", fmt.Errorf("解析第一页 JSON 失败: %w", err)
	}

	// 构建封面生成提示词
	coverPrompt := fmt.Sprintf("Book cover for children's story titled '%s'. ", book.Title)
	if imagePrompt, ok := pageJSON["imagePrompt"].(string); ok && imagePrompt != "" {
		coverPrompt += fmt.Sprintf("Based on: %s. ", imagePrompt)
	}
	coverPrompt += "Include the story title in artistic text. Colorful, attractive, and suitable for children."

	// 生成封面图
	imageResp, err := aiSvc.GenerateImage(ctx, &ai.ImageRequest{
		Prompt: coverPrompt,
		Style:  book.ArtStyle,
	})
	if err != nil {
		return "", fmt.Errorf("生成封面图失败: %w", err)
	}

	// 保存封面图到对象存储
	imageData, err := base64.StdEncoding.DecodeString(imageResp.ImageBase64)
	if err != nil {
		return "", fmt.Errorf("解码封面图失败: %w", err)
	}
	mimeType := imageResp.MimeType

	// 压缩封面图到 200KB 以下
	compressedData, compressedMime, compressErr := utils.CompressImageWithDefaults(imageData, mimeType)
	if compressErr != nil {
		log.Printf("⚠️ 封面图压缩失败，使用原始图片: %v", compressErr)
	} else {
		imageData = compressedData
		mimeType = compressedMime
		log.Printf("✅ 封面图压缩完成: %d KB → %d KB", len(imageResp.ImageBase64)*3/4/1024, len(imageData)/1024)
	}

	ext := getFileExtension(mimeType)
	coverKey := fmt.Sprintf("%scover.%s", book.ContentKey, ext)
	if err := store.PutObject(ctx, cfg.MinIOBucket, coverKey, imageData, mimeType); err != nil {
		return "", fmt.Errorf("保存封面图失败: %w", err)
	}

	return store.GetPublicURL(cfg.MinIOBucket, coverKey), nil
}

// fixPageComponents 检查并修复每一页的组件
func fixPageComponents(ctx context.Context, cfg *config.Config, book *db.Book, store storage.ObjectStore, aiSvc *ai.Service, fixedItems *[]string) []string {
	errors := []string{}

	store2, ok := store.(interface {
		GetObject(ctx context.Context, bucket, objectKey string) ([]byte, error)
		ObjectExists(ctx context.Context, bucket, objectKey string) (bool, error)
	})
	if !ok {
		errors = append(errors, "对象存储不支持必要的操作")
		return errors
	}

	imageExtensions := []string{"png", "jpg", "jpeg", "webp"}
	audioExtensions := []string{"mp3", "pcm", "wav"}

	for i := 1; i <= book.PageCount; i++ {
		// 读取页面 JSON
		pageKey := fmt.Sprintf("%spage-%d.json", book.ContentKey, i)
		pageData, err := store2.GetObject(ctx, cfg.MinIOBucket, pageKey)
		if err != nil {
			errors = append(errors, fmt.Sprintf("第 %d 页：无法读取 JSON (源数据缺失)", i))
			continue
		}

		var pageJSON map[string]interface{}
		if err := json.Unmarshal(pageData, &pageJSON); err != nil {
			errors = append(errors, fmt.Sprintf("第 %d 页：JSON 解析失败", i))
			continue
		}

		// 检查图片
		imageExists := false
		for _, ext := range imageExtensions {
			imageKey := fmt.Sprintf("%spage-%d-image.%s", book.ContentKey, i, ext)
			exists, _ := store2.ObjectExists(ctx, cfg.MinIOBucket, imageKey)
			if exists {
				imageExists = true
				break
			}
		}

		if !imageExists {
			// 生成图片
			if imagePrompt, ok := pageJSON["imagePrompt"].(string); ok && imagePrompt != "" {
				imageResp, err := aiSvc.GenerateImage(ctx, &ai.ImageRequest{
					Prompt: imagePrompt,
					Style:  book.ArtStyle,
				})
				if err == nil {
					imageData, _ := base64.StdEncoding.DecodeString(imageResp.ImageBase64)
					mimeType := imageResp.MimeType

					// 压缩图片到 200KB 以下
					compressedData, compressedMime, compressErr := utils.CompressImageWithDefaults(imageData, mimeType)
					if compressErr != nil {
						log.Printf("⚠️ 第 %d 页图片压缩失败，使用原始图片: %v", i, compressErr)
					} else {
						imageData = compressedData
						mimeType = compressedMime
						log.Printf("✅ 第 %d 页图片压缩完成: %d KB → %d KB", i, len(imageResp.ImageBase64)*3/4/1024, len(imageData)/1024)
					}

					ext := getFileExtension(mimeType)
					imageKey := fmt.Sprintf("%spage-%d-image.%s", book.ContentKey, i, ext)
					if err := store.PutObject(ctx, cfg.MinIOBucket, imageKey, imageData, mimeType); err == nil {
						*fixedItems = append(*fixedItems, fmt.Sprintf("page_%d_image", i))
					} else {
						errors = append(errors, fmt.Sprintf("第 %d 页：保存图片失败", i))
					}
				} else {
					errors = append(errors, fmt.Sprintf("第 %d 页：生成图片失败", i))
				}
			}
		}

		// 检查中文音频
		audioCnExists := false
		for _, ext := range audioExtensions {
			audioKey := fmt.Sprintf("%spage-%d-audio-cn.%s", book.ContentKey, i, ext)
			exists, _ := store2.ObjectExists(ctx, cfg.MinIOBucket, audioKey)
			log.Printf("🔍 检查中文音频 (第 %d 页): %s, 存在=%v", i, audioKey, exists)
			if exists {
				audioCnExists = true
				break
			}
		}

		if !audioCnExists {
			// 生成中文音频
			textCn, hasCn := pageJSON["textCn"].(string)
			log.Printf("📝 第 %d 页中文文本: hasCn=%v, textCn=%q", i, hasCn, textCn)
			if hasCn && textCn != "" {
				log.Printf("🎤 开始生成中文音频 (第 %d 页)...", i)
				audioResp, err := aiSvc.GenerateAudio(ctx, &ai.AudioRequest{
					Text:  textCn,
					Voice: "Kore",
				})
				if err == nil {
					audioData, _ := base64.StdEncoding.DecodeString(audioResp.AudioBase64)
					mimeType := audioResp.MimeType

					// 如果是 PCM 格式，必须转换为 MP3（小程序不支持 PCM）
					if utils.IsPCMFormat(mimeType) {
						mp3Data, convErr := utils.ConvertPCMToMP3(audioData)
						if convErr != nil {
							log.Printf("❌ 修复中文音频 PCM→MP3 转换失败 (第 %d 页): %v", i, convErr)
							errors = append(errors, fmt.Sprintf("第 %d 页：中文音频转换失败", i))
						} else {
							audioData = mp3Data
							mimeType = "audio/mpeg"
							log.Printf("✅ 修复中文音频 PCM→MP3 转换成功 (第 %d 页)", i)
							ext := getFileExtension(mimeType)
							audioKey := fmt.Sprintf("%spage-%d-audio-cn.%s", book.ContentKey, i, ext)
							if err := store.PutObject(ctx, cfg.MinIOBucket, audioKey, audioData, mimeType); err == nil {
								*fixedItems = append(*fixedItems, fmt.Sprintf("page_%d_audio_cn", i))
							} else {
								errors = append(errors, fmt.Sprintf("第 %d 页：保存中文音频失败", i))
							}
						}
					} else {
						ext := getFileExtension(mimeType)
						audioKey := fmt.Sprintf("%spage-%d-audio-cn.%s", book.ContentKey, i, ext)
						if err := store.PutObject(ctx, cfg.MinIOBucket, audioKey, audioData, mimeType); err == nil {
							*fixedItems = append(*fixedItems, fmt.Sprintf("page_%d_audio_cn", i))
						} else {
							errors = append(errors, fmt.Sprintf("第 %d 页：保存中文音频失败", i))
						}
					}
				} else {
					errors = append(errors, fmt.Sprintf("第 %d 页：生成中文音频失败", i))
				}
			}
		}

		// 检查英文音频
		audioEnExists := false
		for _, ext := range audioExtensions {
			audioKey := fmt.Sprintf("%spage-%d-audio-en.%s", book.ContentKey, i, ext)
			exists, _ := store2.ObjectExists(ctx, cfg.MinIOBucket, audioKey)
			if exists {
				audioEnExists = true
				break
			}
		}

		if !audioEnExists {
			// 生成英文音频
			if textEn, ok := pageJSON["textEn"].(string); ok && textEn != "" {
				audioResp, err := aiSvc.GenerateAudio(ctx, &ai.AudioRequest{
					Text:  textEn,
					Voice: "Puck",
				})
				if err == nil {
					audioData, _ := base64.StdEncoding.DecodeString(audioResp.AudioBase64)
					mimeType := audioResp.MimeType

					// 如果是 PCM 格式，必须转换为 MP3（小程序不支持 PCM）
					if utils.IsPCMFormat(mimeType) {
						mp3Data, convErr := utils.ConvertPCMToMP3(audioData)
						if convErr != nil {
							log.Printf("❌ 修复英文音频 PCM→MP3 转换失败 (第 %d 页): %v", i, convErr)
							errors = append(errors, fmt.Sprintf("第 %d 页：英文音频转换失败", i))
						} else {
							audioData = mp3Data
							mimeType = "audio/mpeg"
							log.Printf("✅ 修复英文音频 PCM→MP3 转换成功 (第 %d 页)", i)
							ext := getFileExtension(mimeType)
							audioKey := fmt.Sprintf("%spage-%d-audio-en.%s", book.ContentKey, i, ext)
							if err := store.PutObject(ctx, cfg.MinIOBucket, audioKey, audioData, mimeType); err == nil {
								*fixedItems = append(*fixedItems, fmt.Sprintf("page_%d_audio_en", i))
							} else {
								errors = append(errors, fmt.Sprintf("第 %d 页：保存英文音频失败", i))
							}
						}
					} else {
						ext := getFileExtension(mimeType)
						audioKey := fmt.Sprintf("%spage-%d-audio-en.%s", book.ContentKey, i, ext)
						if err := store.PutObject(ctx, cfg.MinIOBucket, audioKey, audioData, mimeType); err == nil {
							*fixedItems = append(*fixedItems, fmt.Sprintf("page_%d_audio_en", i))
						} else {
							errors = append(errors, fmt.Sprintf("第 %d 页：保存英文音频失败", i))
						}
					}
				} else {
					errors = append(errors, fmt.Sprintf("第 %d 页：生成英文音频失败", i))
				}
			}
		}
	}

	return errors
}

