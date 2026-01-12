package handlers

import (
	"archive/zip"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"path"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/storage"
)

// ImportBooks 导入绘本
func ImportBooks(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		// 从 JWT 获取当前用户 ID
		var creatorID uint
		if userID, exists := c.Get("user_id"); exists {
			creatorID = uint(userID.(float64))
		}

		file, err := c.FormFile("file")
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "获取文件失败"})
			return
		}

		f, err := file.Open()
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "读取文件失败"})
			return
		}
		defer f.Close()

		zr, err := zip.NewReader(f, file.Size)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的 ZIP 文件"})
			return
		}

		// 收集所有文件和识别绘本根目录
		allFiles := zr.File
		bookRoots := make(map[string]bool) // 存储包含 manifest.json 的目录

		// 第一遍：找出所有包含 manifest.json 的目录（这些是绘本根目录）
		for _, zf := range allFiles {
			cleanName := path.Clean(zf.Name)
			if path.Base(cleanName) == "manifest.json" {
				dir := path.Dir(cleanName)
				if dir == "." {
					dir = ""
				}
				bookRoots[dir] = true
			}
		}

		// 如果根目录下有 manifest.json，说明是单个绘本导出
		if bookRoots[""] {
			if err := importSingleBook(c.Request.Context(), cfg, allFiles, "", creatorID); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "导入失败: " + err.Error()})
				return
			}
			c.JSON(http.StatusOK, gin.H{"message": "导入成功"})
			return
		}

		// 否则，遍历每个绘本根目录导入
		successCount := 0
		errors := []string{}
		for bookRoot := range bookRoots {
			if bookRoot == "" {
				continue
			}

			// 收集该绘本目录下的所有文件（包括子目录）
			prefix := bookRoot + "/"
			var bookFiles []*zip.File
			for _, zf := range allFiles {
				if strings.HasPrefix(zf.Name, prefix) || zf.Name == bookRoot {
					bookFiles = append(bookFiles, zf)
				}
			}

			if err := importSingleBook(c.Request.Context(), cfg, bookFiles, prefix, creatorID); err != nil {
				errors = append(errors, fmt.Sprintf("文件夹 %s 导入失败: %v", bookRoot, err))
			} else {
				successCount++
			}
		}

		c.JSON(http.StatusOK, gin.H{
			"message":       fmt.Sprintf("导入完成: 成功 %d, 失败 %d", successCount, len(errors)),
			"success_count": successCount,
			"errors":        errors,
		})
	}
}

// importSingleBook 导入单个绘本逻辑
func importSingleBook(ctx context.Context, cfg *config.Config, files []*zip.File, prefix string, creatorID uint) error {
	log.Printf("[Import] 开始导入绘本，prefix=%s, 文件数=%d", prefix, len(files))

	var manifest ExportBookManifest
	fileMap := make(map[string]*zip.File)
	for _, f := range files {
		fileMap[f.Name] = f
		log.Printf("[Import] 文件: %s", f.Name)
	}

	// 1. 读取 manifest
	manifestFile, ok := fileMap[prefix+"manifest.json"]
	if !ok {
		return fmt.Errorf("找不到 manifest.json")
	}
	rc, err := manifestFile.Open()
	if err != nil {
		return err
	}
	defer rc.Close()
	if err := json.NewDecoder(rc).Decode(&manifest); err != nil {
		return err
	}

	// 2. 处理标签
	var tags []db.Tag
	for _, tReq := range manifest.Tags {
		var tag db.Tag
		if err := db.DB.Where("name = ? AND category = ?", tReq.Name, tReq.Category).First(&tag).Error; err != nil {
			// 创建新标签
			tag = db.Tag{Name: tReq.Name, Category: tReq.Category}
			db.DB.Create(&tag)
		}
		tags = append(tags, tag)
	}

	// 3. 上传素材到 MinIO
	bookUUID := uuid.New().String()
	contentKeyPrefix := fmt.Sprintf("books/imported-%s/", bookUUID)
	
	var uploads []storage.ObjectUpload

	// 3.1 封面图
	coverFile := ""
	for name := range fileMap {
		baseName := path.Base(name)
		if baseName == "cover.png" || baseName == "cover.jpg" || baseName == "cover.jpeg" || baseName == "cover.webp" {
			coverFile = name
			log.Printf("[Import] 找到封面文件: %s", name)
			break
		}
	}
	if coverFile != "" {
		data, err := readFileFromZip(fileMap[coverFile])
		if err != nil {
			log.Printf("[Import] ❌ 读取封面文件失败: %v", err)
		} else {
			log.Printf("[Import] 封面文件大小: %d bytes", len(data))
			ext := getExtension(coverFile, "png")
			uploads = append(uploads, storage.ObjectUpload{
				Key:         contentKeyPrefix + "cover." + ext,
				Data:        data,
				ContentType: getMimeType(ext),
			})
		}
	} else {
		log.Printf("[Import] ⚠️ 未找到封面文件")
	}

	// 3.2 遍历每一页
	for i := 1; i <= manifest.PageCount; i++ {
		pagePrefix := fmt.Sprintf("%spages/page_%d/", prefix, i)
		
		// 文本
		if f, ok := fileMap[pagePrefix+"text.json"]; ok {
			data, _ := readFileFromZip(f)
			uploads = append(uploads, storage.ObjectUpload{
				Key:         fmt.Sprintf("%spage-%d.json", contentKeyPrefix, i),
				Data:        data,
				ContentType: "application/json",
			})
		}

		// 图片
		for _, ext := range []string{"png", "jpg", "jpeg", "webp"} {
			if f, ok := fileMap[pagePrefix+"image."+ext]; ok {
				data, _ := readFileFromZip(f)
				uploads = append(uploads, storage.ObjectUpload{
					Key:         fmt.Sprintf("%spage-%d-image.%s", contentKeyPrefix, i, ext),
					Data:        data,
					ContentType: getMimeType(ext),
				})
				break
			}
		}

		// 音频
		for _, ext := range []string{"mp3", "pcm", "wav", "bin"} {
			if f, ok := fileMap[pagePrefix+"audio_cn."+ext]; ok {
				data, _ := readFileFromZip(f)
				uploads = append(uploads, storage.ObjectUpload{
					Key:         fmt.Sprintf("%spage-%d-audio-cn.%s", contentKeyPrefix, i, ext),
					Data:        data,
					ContentType: getMimeType(ext),
				})
			}
			if f, ok := fileMap[pagePrefix+"audio_en."+ext]; ok {
				data, _ := readFileFromZip(f)
				uploads = append(uploads, storage.ObjectUpload{
					Key:         fmt.Sprintf("%spage-%d-audio-en.%s", contentKeyPrefix, i, ext),
					Data:        data,
					ContentType: getMimeType(ext),
				})
			}
		}
	}

	// 执行批量上传
	log.Printf("[Import] 准备上传 %d 个文件到 bucket=%s", len(uploads), cfg.MinIOBucket)
	for _, u := range uploads {
		log.Printf("[Import] 待上传: %s (size=%d, type=%s)", u.Key, len(u.Data), u.ContentType)
	}
	if objectStore == nil {
		log.Printf("[Import] ❌ objectStore 为 nil，无法上传")
		return fmt.Errorf("对象存储未初始化")
	}
	if err := objectStore.PutObjectBatch(ctx, cfg.MinIOBucket, uploads); err != nil {
		log.Printf("[Import] ❌ 批量上传失败: %v", err)
		return err
	}
	log.Printf("[Import] ✅ 批量上传成功")

	// 4. 创建数据库记录
	book := db.Book{
		Title:       manifest.Title + "_imported",
		ChildName:   manifest.ChildName,
		Theme:       manifest.Theme,
		ArtStyle:    manifest.ArtStyle,
		Description: manifest.Description,
		AgeRange:    manifest.AgeRange,
		PageCount:   manifest.PageCount,
		ContentKey:  contentKeyPrefix,
		Status:      "draft",
		Tags:        tags,
		CreatorID:   creatorID,
	}
	
	if coverFile != "" {
		ext := getExtension(coverFile, "png")
		book.CoverURL = objectStore.GetPublicURL(cfg.MinIOBucket, contentKeyPrefix+"cover."+ext)
	}

	return db.DB.Create(&book).Error
}

// ImportCharacters 导入角色
func ImportCharacters(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		// 从 JWT 获取当前用户 ID
		var creatorID uint
		if userID, exists := c.Get("user_id"); exists {
			creatorID = uint(userID.(float64))
		}

		file, err := c.FormFile("file")
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "获取文件失败"})
			return
		}

		f, err := file.Open()
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "读取文件失败"})
			return
		}
		defer f.Close()

		zr, err := zip.NewReader(f, file.Size)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的 ZIP 文件"})
			return
		}

		folders := make(map[string][]*zip.File)
		for _, zf := range zr.File {
			cleanName := path.Clean(zf.Name)
			dir := path.Dir(cleanName)
			if dir == "." || dir == "/" {
				dir = ""
			}
			folders[dir] = append(folders[dir], zf)
		}

		if _, ok := folders[""]; ok {
			hasManifest := false
			for _, zf := range folders[""] {
				if path.Base(zf.Name) == "manifest.json" {
					hasManifest = true
					break
				}
			}
			if hasManifest {
				if err := importSingleCharacter(c.Request.Context(), cfg, folders[""], "", creatorID); err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{"error": "导入失败: " + err.Error()})
					return
				}
				c.JSON(http.StatusOK, gin.H{"message": "导入成功"})
				return
			}
		}

		successCount := 0
		errors := []string{}
		for dir, files := range folders {
			if dir == "" {
				continue
			}
			hasManifest := false
			manifestPath := path.Join(dir, "manifest.json")
			for _, zf := range files {
				if path.Clean(zf.Name) == manifestPath {
					hasManifest = true
					break
				}
			}

			if hasManifest {
				if err := importSingleCharacter(c.Request.Context(), cfg, files, dir+"/", creatorID); err != nil {
					errors = append(errors, fmt.Sprintf("文件夹 %s 导入失败: %v", dir, err))
				} else {
					successCount++
				}
			}
		}

		c.JSON(http.StatusOK, gin.H{
			"message":       fmt.Sprintf("导入完成: 成功 %d, 失败 %d", successCount, len(errors)),
			"success_count": successCount,
			"errors":        errors,
		})
	}
}

// importSingleCharacter 导入单个角色逻辑
func importSingleCharacter(ctx context.Context, cfg *config.Config, files []*zip.File, prefix string, creatorID uint) error {
	var manifest ExportCharacterManifest
	fileMap := make(map[string]*zip.File)
	for _, f := range files {
		fileMap[f.Name] = f
	}

	manifestFile, ok := fileMap[prefix+"manifest.json"]
	if !ok {
		return fmt.Errorf("找不到 manifest.json")
	}
	rc, err := manifestFile.Open()
	if err != nil {
		return err
	}
	defer rc.Close()
	if err := json.NewDecoder(rc).Decode(&manifest); err != nil {
		return err
	}

	var tags []db.Tag
	for _, tReq := range manifest.Tags {
		var tag db.Tag
		if err := db.DB.Where("name = ? AND category = ?", tReq.Name, tReq.Category).First(&tag).Error; err != nil {
			tag = db.Tag{Name: tReq.Name, Category: tReq.Category}
			db.DB.Create(&tag)
		}
		tags = append(tags, tag)
	}

	charUUID := uuid.New().String()
	imageKey := ""
	imageURL := ""

	// 查找图片
	var imgFile *zip.File
	for name, f := range fileMap {
		baseName := path.Base(name)
		if strings.HasPrefix(baseName, "image.") {
			imgFile = f
			break
		}
	}

	if imgFile != nil {
		data, _ := readFileFromZip(imgFile)
		ext := getExtension(imgFile.Name, "png")
		imageKey = fmt.Sprintf("characters/imported-%s.%s", charUUID, ext)
		if err := objectStore.PutObject(ctx, cfg.MinIOBucket, imageKey, data, getMimeType(ext)); err != nil {
			return err
		}
		imageURL = objectStore.GetPublicURL(cfg.MinIOBucket, imageKey)
	}

	// 限制名字长度，避免加上后缀后超过 64 字符
	importName := manifest.Name
	if len(importName) > 50 {
		importName = importName[:50]
	}
	importName += "_imp"

	char := db.CharacterProfile{
		Name:        importName,
		Description: manifest.Description,
		ArtStyle:    manifest.ArtStyle,
		Traits:      manifest.Traits,
		ImageKey:    imageKey,
		ImageURL:    imageURL,
		Tags:        tags,
		CreatorID:   creatorID,
	}

	return db.DB.Create(&char).Error
}

func readFileFromZip(f *zip.File) ([]byte, error) {
	rc, err := f.Open()
	if err != nil {
		return nil, err
	}
	defer rc.Close()
	return io.ReadAll(rc)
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
