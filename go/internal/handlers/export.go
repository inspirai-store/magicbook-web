package handlers

import (
	"archive/zip"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
)

// ExportBookManifest 绘本导出元数据
type ExportBookManifest struct {
	Version     string        `json:"version"`
	Type        string        `json:"type"` // book
	Title       string        `json:"title"`
	ChildName   string        `json:"child_name"`
	Theme       string        `json:"theme"`
	ArtStyle    string        `json:"art_style"`
	Description string        `json:"description"`
	AgeRange    string        `json:"age_range"`
	PageCount   int           `json:"page_count"`
	Tags        []TagResponse `json:"tags"`
}

// ExportCharacterManifest 角色导出元数据
type ExportCharacterManifest struct {
	Version     string        `json:"version"`
	Type        string        `json:"type"` // character
	Name        string        `json:"name"`
	Description string        `json:"description"`
	ArtStyle    string        `json:"art_style"`
	Traits      string        `json:"traits"`
	Tags        []TagResponse `json:"tags"`
}

// TagResponse 标签简略信息
type TagResponse struct {
	Name     string `json:"name"`
	Category string `json:"category"`
}

// ExportBook 导出单个绘本
func ExportBook(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		var book db.Book
		if err := db.DB.Preload("Tags").First(&book, id).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "绘本不存在"})
			return
		}

		c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=\"book_%s.zip\"", book.Title))
		c.Header("Content-Type", "application/zip")

		zw := zip.NewWriter(c.Writer)
		defer zw.Close()

		if err := writeBookToZip(c.Request.Context(), cfg, zw, &book, ""); err != nil {
			fmt.Printf("导出绘本失败: %v\n", err)
			// 注意：由于已经开始写 header，这里可能无法返回 JSON 错误
		}
	}
}

// ExportBooksRequest 批量导出请求
type ExportBooksRequest struct {
	IDs []uint `json:"ids" binding:"required"`
}

// ExportBooks 批量导出绘本
func ExportBooks(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req ExportBooksRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
			return
		}

		var books []db.Book
		if err := db.DB.Preload("Tags").Where("id IN ?", req.IDs).Find(&books).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
			return
		}

		c.Header("Content-Disposition", "attachment; filename=\"magic_books_export.zip\"")
		c.Header("Content-Type", "application/zip")

		zw := zip.NewWriter(c.Writer)
		defer zw.Close()

		for _, book := range books {
			folderName := fmt.Sprintf("book_%s/", book.Title)
			if err := writeBookToZip(c.Request.Context(), cfg, zw, &book, folderName); err != nil {
				fmt.Printf("导出绘本 %s 失败: %v\n", book.Title, err)
			}
		}
	}
}

// ExportCharacter 导出单个角色
func ExportCharacter(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.Param("id")
		var char db.CharacterProfile
		if err := db.DB.Preload("Tags").First(&char, id).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "角色不存在"})
			return
		}

		c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=\"character_%s.zip\"", char.Name))
		c.Header("Content-Type", "application/zip")

		zw := zip.NewWriter(c.Writer)
		defer zw.Close()

		if err := writeCharacterToZip(c.Request.Context(), cfg, zw, &char, ""); err != nil {
			fmt.Printf("导出角色失败: %v\n", err)
		}
	}
}

// ExportCharactersRequest 批量导出请求
type ExportCharactersRequest struct {
	IDs []uint `json:"ids" binding:"required"`
}

// ExportCharacters 批量导出角色
func ExportCharacters(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req ExportCharactersRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
			return
		}

		var characters []db.CharacterProfile
		if err := db.DB.Preload("Tags").Where("id IN ?", req.IDs).Find(&characters).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
			return
		}

		c.Header("Content-Disposition", "attachment; filename=\"magic_characters_export.zip\"")
		c.Header("Content-Type", "application/zip")

		zw := zip.NewWriter(c.Writer)
		defer zw.Close()

		for _, char := range characters {
			folderName := fmt.Sprintf("character_%s/", char.Name)
			if err := writeCharacterToZip(c.Request.Context(), cfg, zw, &char, folderName); err != nil {
				fmt.Printf("导出角色 %s 失败: %v\n", char.Name, err)
			}
		}
	}
}

// writeBookToZip 将绘本数据写入 ZIP
func writeBookToZip(ctx context.Context, cfg *config.Config, zw *zip.Writer, book *db.Book, prefix string) error {
	// 1. 准备 manifest
	tags := make([]TagResponse, len(book.Tags))
	for i, t := range book.Tags {
		tags[i] = TagResponse{Name: t.Name, Category: t.Category}
	}

	manifest := ExportBookManifest{
		Version:     "1.0",
		Type:        "book",
		Title:       book.Title,
		ChildName:   book.ChildName,
		Theme:       book.Theme,
		ArtStyle:    book.ArtStyle,
		Description: book.Description,
		AgeRange:    book.AgeRange,
		PageCount:   book.PageCount,
		Tags:        tags,
	}

	manifestJSON, _ := json.MarshalIndent(manifest, "", "  ")
	if err := writeFileToZip(zw, prefix+"manifest.json", manifestJSON); err != nil {
		return err
	}

	// 2. 下载并保存封面图
	if book.CoverURL != "" {
		key := extractKeyFromURL(book.CoverURL, cfg.MinIOBucket)
		if key != "" {
			if data, err := objectStore.GetObject(ctx, cfg.MinIOBucket, key); err == nil {
				ext := getExtension(key, "png")
				if err := writeFileToZip(zw, prefix+"cover."+ext, data); err != nil {
					return err
				}
			}
		}
	}

	// 3. 导出每一页
	if book.ContentKey != "" {
		for i := 1; i <= book.PageCount; i++ {
			pagePrefix := fmt.Sprintf("%spages/page_%d/", prefix, i)
			contentPrefix := book.ContentKey

			// 3.1 文本 JSON
			textKey := fmt.Sprintf("%spage-%d.json", contentPrefix, i)
			if data, err := objectStore.GetObject(ctx, cfg.MinIOBucket, textKey); err == nil {
				if err := writeFileToZip(zw, pagePrefix+"text.json", data); err != nil {
					return err
				}
			}

			// 3.2 图片
			imageExtensions := []string{"png", "jpg", "jpeg", "webp"}
			for _, ext := range imageExtensions {
				imageKey := fmt.Sprintf("%spage-%d-image.%s", contentPrefix, i, ext)
				if data, err := objectStore.GetObject(ctx, cfg.MinIOBucket, imageKey); err == nil {
					if err := writeFileToZip(zw, pagePrefix+"image."+ext, data); err != nil {
						return err
					}
					break
				}
			}

			// 3.3 音频
			audioExtensions := []string{"mp3", "pcm", "wav", "bin"}
			// 中文音频
			for _, ext := range audioExtensions {
				audioKey := fmt.Sprintf("%spage-%d-audio-cn.%s", contentPrefix, i, ext)
				if data, err := objectStore.GetObject(ctx, cfg.MinIOBucket, audioKey); err == nil {
					if err := writeFileToZip(zw, pagePrefix+"audio_cn."+ext, data); err != nil {
						return err
					}
					break
				}
			}
			// 英文音频
			for _, ext := range audioExtensions {
				audioKey := fmt.Sprintf("%spage-%d-audio-en.%s", contentPrefix, i, ext)
				if data, err := objectStore.GetObject(ctx, cfg.MinIOBucket, audioKey); err == nil {
					if err := writeFileToZip(zw, pagePrefix+"audio_en."+ext, data); err != nil {
						return err
					}
					break
				}
			}
		}
	}

	return nil
}

// writeCharacterToZip 将角色数据写入 ZIP
func writeCharacterToZip(ctx context.Context, cfg *config.Config, zw *zip.Writer, char *db.CharacterProfile, prefix string) error {
	// 1. 准备 manifest
	tags := make([]TagResponse, len(char.Tags))
	for i, t := range char.Tags {
		tags[i] = TagResponse{Name: t.Name, Category: t.Category}
	}

	manifest := ExportCharacterManifest{
		Version:     "1.0",
		Type:        "character",
		Name:        char.Name,
		Description: char.Description,
		ArtStyle:    char.ArtStyle,
		Traits:      char.Traits,
		Tags:        tags,
	}

	manifestJSON, _ := json.MarshalIndent(manifest, "", "  ")
	if err := writeFileToZip(zw, prefix+"manifest.json", manifestJSON); err != nil {
		return err
	}

	// 2. 下载并保存角色参考图
	if char.ImageKey != "" {
		if data, err := objectStore.GetObject(ctx, cfg.MinIOBucket, char.ImageKey); err == nil {
			ext := getExtension(char.ImageKey, "png")
			if err := writeFileToZip(zw, prefix+"image."+ext, data); err != nil {
				return err
			}
		}
	} else if char.ImageURL != "" && strings.HasPrefix(char.ImageURL, "data:") {
		// 处理 data URL (兼容逻辑)
		data, mimeType, err := decodeBase64Data(char.ImageURL)
		if err == nil {
			ext := getFileExtension(mimeType)
			if err := writeFileToZip(zw, prefix+"image."+ext, data); err != nil {
				return err
			}
		}
	}

	return nil
}

// writeFileToZip 写入单个文件到 ZIP
func writeFileToZip(zw *zip.Writer, filename string, data []byte) error {
	f, err := zw.Create(filename)
	if err != nil {
		return err
	}
	_, err = f.Write(data)
	return err
}

// getExtension 从路径中获取扩展名
func getExtension(path, fallback string) string {
	parts := strings.Split(path, ".")
	if len(parts) > 1 {
		return parts[len(parts)-1]
	}
	return fallback
}



