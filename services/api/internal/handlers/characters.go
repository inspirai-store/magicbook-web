package handlers

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/yuni-ai/magic-book/internal/ai"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
)

// CharacterResponse 角色响应
type CharacterResponse struct {
	ID          uint          `json:"id"`
	Name        string        `json:"name"`
	Description string        `json:"description"`
	ImageURL    string        `json:"image_url"`
	Traits      string        `json:"traits"`
	ArtStyle    string        `json:"art_style"`
	Tags        []db.Tag      `json:"tags,omitempty"`
	CreatorID   uint          `json:"creator_id"`
	BookID      *uint         `json:"book_id,omitempty"`
	IsPublic    bool          `json:"is_public"`
	CreatedAt   string        `json:"created_at"`
	UpdatedAt   string        `json:"updated_at"`
}

// CreateCharacterRequest 创建角色请求
type CreateCharacterRequest struct {
	Name        string `json:"name" binding:"required"`
	Description string `json:"description"`
	ImageURL    string `json:"image_url"`
	ImageKey    string `json:"image_key"`
	Traits      string `json:"traits"`
	ArtStyle    string `json:"art_style"`
	TagIDs      []uint `json:"tag_ids"`
	BookID      *uint  `json:"book_id"`
	IsPublic    bool   `json:"is_public"`
}

// UpdateCharacterRequest 更新角色请求
type UpdateCharacterRequest struct {
	Name        *string `json:"name"`
	Description *string `json:"description"`
	ImageURL    *string `json:"image_url"`
	ImageKey    *string `json:"image_key"`
	Traits      *string `json:"traits"`
	ArtStyle    *string `json:"art_style"`
	TagIDs      *[]uint `json:"tag_ids"`
	IsPublic    *bool   `json:"is_public"`
}

// characterToResponse 转换角色模型为响应
func characterToResponse(char *db.CharacterProfile, cfg *config.Config) CharacterResponse {
	imageURL := char.ImageURL

	// 如果有 ImageKey（对象存储），使用公开访问端点生成 URL
	if char.ImageKey != "" && objectStore != nil {
		imageURL = objectStore.GetPublicURL(cfg.MinIOBucket, char.ImageKey)
	} else if imageURL != "" {
		// 从旧的 URL 中提取文件名，使用公开访问端点重新拼接
		// 例如：http://minio-api.dev-services.svc.cluster.local:9000/magicbook/characters/xxx.png
		// 提取：characters/xxx.png
		parts := strings.Split(imageURL, "/")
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
				imageURL = objectStore.GetPublicURL(cfg.MinIOBucket, imageKey)
			}
		}
	}

	return CharacterResponse{
		ID:          char.ID,
		Name:        char.Name,
		Description: char.Description,
		ImageURL:    imageURL,
		Traits:      char.Traits,
		ArtStyle:    char.ArtStyle,
		Tags:        char.Tags,
		CreatorID:   char.CreatorID,
		BookID:      char.BookID,
		IsPublic:    char.IsPublic,
		CreatedAt:   char.CreatedAt.Format("2006-01-02 15:04:05"),
		UpdatedAt:   char.UpdatedAt.Format("2006-01-02 15:04:05"),
	}
}

// ListCharacters 获取角色列表
func ListCharacters(c *gin.Context) {
	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	// 获取 config
	cfgValue, exists := c.Get("config")
	if !exists {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "配置未找到"})
		return
	}
	cfg := cfgValue.(*config.Config)

	// 分页参数
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	includePublic := c.DefaultQuery("include_public", "true") == "true"
	artStyle := c.Query("art_style")

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	offset := (page - 1) * pageSize

	// 构建查询：当前用户创建的 + 公开的
	query := db.DB.Model(&db.CharacterProfile{}).Preload("Tags")
	if includePublic {
		query = query.Where("creator_id = ? OR is_public = ?", creatorID, true)
	} else {
		query = query.Where("creator_id = ?", creatorID)
	}

	// 按标签过滤（画风匹配）
	tagIDStr := c.Query("tag_id")
	if tagIDStr != "" {
		tagID, _ := strconv.Atoi(tagIDStr)
		query = query.Joins("JOIN character_tags ON character_tags.character_profile_id = character_profiles.id").
			Where("character_tags.tag_id = ?", tagID)
	}

	if artStyle != "" {
		query = query.Where("art_style = ?", artStyle)
	}

	// 查询总数
	var total int64
	query.Count(&total)

	// 查询列表
	var characters []db.CharacterProfile
	if err := query.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&characters).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	// 转换为响应格式
	responses := make([]CharacterResponse, len(characters))
	for i, char := range characters {
		responses[i] = characterToResponse(&char, cfg)
	}

	c.JSON(http.StatusOK, gin.H{
		"characters": responses,
		"total":      total,
		"page":       page,
		"page_size":  pageSize,
	})
}

// CreateCharacter 创建角色
func CreateCharacter(c *gin.Context) {
	var req CreateCharacterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	// 获取 config
	cfgValue, exists := c.Get("config")
	if !exists {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "配置未找到"})
		return
	}
	cfg := cfgValue.(*config.Config)

	// 创建角色
	character := db.CharacterProfile{
		Name:        req.Name,
		Description: req.Description,
		ImageURL:    req.ImageURL,
		ImageKey:    req.ImageKey,
		Traits:      req.Traits,
		ArtStyle:    req.ArtStyle,
		CreatorID:   creatorID,
		BookID:      req.BookID,
		IsPublic:    req.IsPublic,
	}

	// 处理标签
	if len(req.TagIDs) > 0 {
		var tags []db.Tag
		db.DB.Where("id IN ?", req.TagIDs).Find(&tags)
		character.Tags = tags
	}

	if err := db.DB.Create(&character).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建角色失败"})
		return
	}

	c.JSON(http.StatusCreated, characterToResponse(&character, cfg))
}

// GetCharacter 获取角色详情
func GetCharacter(c *gin.Context) {
	charID := c.Param("id")

	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	// 获取 config
	cfgValue, exists := c.Get("config")
	if !exists {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "配置未找到"})
		return
	}
	cfg := cfgValue.(*config.Config)

	var character db.CharacterProfile
	// 可以访问自己创建的或公开的角色
	if err := db.DB.Preload("Tags").Where("id = ? AND (creator_id = ? OR is_public = ?)", charID, creatorID, true).First(&character).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "角色不存在"})
		return
	}

	c.JSON(http.StatusOK, characterToResponse(&character, cfg))
}

// UpdateCharacter 更新角色
func UpdateCharacter(c *gin.Context) {
	charID := c.Param("id")

	var req UpdateCharacterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	// 获取 config
	cfgValue, exists := c.Get("config")
	if !exists {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "配置未找到"})
		return
	}
	cfg := cfgValue.(*config.Config)

	// 只能更新自己创建的角色
	var character db.CharacterProfile
	if err := db.DB.Preload("Tags").Where("id = ? AND creator_id = ?", charID, creatorID).First(&character).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "角色不存在或无权限修改"})
		return
	}

	// 更新字段
	updates := make(map[string]interface{})
	if req.Name != nil {
		updates["name"] = *req.Name
	}
	if req.Description != nil {
		updates["description"] = *req.Description
	}
	if req.ImageURL != nil {
		updates["image_url"] = *req.ImageURL
	}
	if req.ImageKey != nil {
		updates["image_key"] = *req.ImageKey
	}
	if req.Traits != nil {
		updates["traits"] = *req.Traits
	}
	if req.ArtStyle != nil {
		updates["art_style"] = *req.ArtStyle
	}
	if req.IsPublic != nil {
		updates["is_public"] = *req.IsPublic
	}

	// 处理标签更新
	if req.TagIDs != nil {
		var tags []db.Tag
		db.DB.Where("id IN ?", *req.TagIDs).Find(&tags)
		db.DB.Model(&character).Association("Tags").Replace(tags)
	}

	if len(updates) > 0 {
		if err := db.DB.Model(&character).Updates(updates).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "更新角色失败"})
			return
		}
		// 重新加载最新数据
		db.DB.Preload("Tags").First(&character, character.ID)
	}

	c.JSON(http.StatusOK, characterToResponse(&character, cfg))
}

// DeleteCharacter 删除角色
func DeleteCharacter(c *gin.Context) {
	charID := c.Param("id")

	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	// 只能删除自己创建的角色
	var character db.CharacterProfile
	if err := db.DB.Where("id = ? AND creator_id = ?", charID, creatorID).First(&character).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "角色不存在或无权限删除"})
		return
	}

	// 软删除
	if err := db.DB.Delete(&character).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "删除角色失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "删除成功"})
}

// GetCharactersByIDs 根据 ID 列表批量获取角色（内部使用）
func GetCharactersByIDs(ids []uint) ([]db.CharacterProfile, error) {
	var characters []db.CharacterProfile
	if len(ids) == 0 {
		return characters, nil
	}
	err := db.DB.Where("id IN ?", ids).Find(&characters).Error
	return characters, err
}

// ================== 角色生成 API ==================

// GenerateCharacterRequest 生成角色请求
type GenerateCharacterRequest struct {
	Name        string `json:"name" binding:"required"`
	Description string `json:"description" binding:"required"`
	ArtStyle    string `json:"art_style"`
	TagIDs      []uint `json:"tag_ids"`
}

// GenerateCharacter 生成角色参考图并保存
// POST /api/admin/characters/generate
func GenerateCharacter(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req GenerateCharacterRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
			return
		}

		// 获取当前用户 ID
		userID, exists := c.Get("user_id")
		if !exists {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
			return
		}
		creatorID := uint(userID.(float64))

		// 获取 AI 服务
		aiSvc := ai.GetService()
		if aiSvc == nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "AI 服务未初始化"})
			return
		}

		ctx := c.Request.Context()

		// 生成角色参考图
		charReq := &ai.CharacterImageRequest{
			Name:        req.Name,
			Description: req.Description,
			ArtStyle:    req.ArtStyle,
		}

		charResp, err := aiSvc.GenerateCharacterImage(ctx, charReq)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "生成角色图片失败: " + err.Error()})
			return
		}

		// 保存到对象存储
		var imageURL, imageKey string
		if objectStore != nil && charResp.ImageBase64 != "" {
			imageData, err := base64.StdEncoding.DecodeString(charResp.ImageBase64)
			if err == nil {
				imageKey = fmt.Sprintf("characters/%s.png", uuid.New().String())
				if err := objectStore.PutObject(ctx, cfg.MinIOBucket, imageKey, imageData, charResp.MimeType); err == nil {
					imageURL = objectStore.GetPublicURL(cfg.MinIOBucket, imageKey)
				}
			}
		}

		// 如果没有保存到对象存储，使用 data URL
		if imageURL == "" && charResp.ImageBase64 != "" {
			imageURL = fmt.Sprintf("data:%s;base64,%s", charResp.MimeType, charResp.ImageBase64)
		}

		// 创建角色记录
		character := db.CharacterProfile{
			Name:        req.Name,
			Description: req.Description,
			ImageURL:    imageURL,
			ImageKey:    imageKey,
			Traits:      charResp.Traits,
			ArtStyle:    req.ArtStyle,
			CreatorID:   creatorID,
			IsPublic:    false,
		}

		// 处理标签关联
		if len(req.TagIDs) > 0 {
			var tags []db.Tag
			db.DB.Where("id IN ?", req.TagIDs).Find(&tags)
			character.Tags = tags
		}

		if err := db.DB.Create(&character).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "保存角色失败"})
			return
		}

		c.JSON(http.StatusCreated, characterToResponse(&character, cfg))
	}
}

// SuggestCharactersRequest 推测角色请求
type SuggestCharactersRequest struct {
	Theme         string `json:"theme" binding:"required"`
	CharacterType string `json:"character_type"`
	ArtStyle      string `json:"art_style"`
	Count         int    `json:"count"`
}

// SuggestedCharacter 推荐的角色
type SuggestedCharacter struct {
	Name        string `json:"name"`
	Description string `json:"description"`
}

// SuggestCharactersResponse 推测角色响应
type SuggestCharactersResponse struct {
	Characters []SuggestedCharacter `json:"characters"`
}

// OptimizeCharacterPromptRequest 优化角色描述请求
type OptimizeCharacterPromptRequest struct {
	Name        string `json:"name" binding:"required"`
	Description string `json:"description"`
}

// OptimizeCharacterPromptResponse 优化角色描述响应
type OptimizeCharacterPromptResponse struct {
	OptimizedDescription string `json:"optimized_description"`
}

// OptimizeCharacterPrompt 优化角色描述
// POST /api/admin/characters/optimize-prompt
func OptimizeCharacterPrompt(c *gin.Context) {
	var req OptimizeCharacterPromptRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	// 获取 AI 服务
	aiSvc := ai.GetService()
	if aiSvc == nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "AI 服务未初始化"})
		return
	}

	ctx := c.Request.Context()

	// 构建提示词
	var prompt string
	if req.Description == "" {
		prompt = fmt.Sprintf(`你是一位专业的儿童绘本角色设计师。请根据提供的角色名称，创作一段详细的角色形象描述，用于 AI 生成参考图。

角色名称：%s

要求：
1. 构思一个独特且适合儿童绘本的角色形象。
2. 包含外貌特征（毛发颜色、眼睛形状、体型、特色服饰或配件等）。
3. 包含性格特点如何在形象上体现。
4. 语言描述要具体、富有画面感。
5. 适合儿童绘本风格，友善可爱。
6. 结果直接返回描述文本，不要有任何多余的解释。`, req.Name)
	} else {
		prompt = fmt.Sprintf(`你是一位专业的儿童绘本角色设计师。请根据提供的角色名称和初步描述，优化成一段详细的角色形象描述，用于 AI 生成参考图。

角色名称：%s
初步描述：%s

要求：
1. 保持原有核心特征，并丰富细节。
2. 包含外貌特征（毛发颜色、眼睛形状、体型、特色服饰或配件等）。
3. 包含性格特点如何在形象上体现。
4. 语言描述要具体、富有画面感。
5. 适合儿童绘本风格，友善可爱。
6. 结果直接返回优化后的描述文本，不要有任何多余的解释。`, req.Name, req.Description)
	}

	textReq := &ai.TextRequest{
		Prompt:      prompt,
		Temperature: 0.7,
	}

	textResp, err := aiSvc.GenerateText(ctx, textReq)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "AI 优化描述失败: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, OptimizeCharacterPromptResponse{
		OptimizedDescription: strings.TrimSpace(textResp.Content),
	})
}

// SuggestCharacters 根据主题推测角色
// POST /api/admin/characters/suggest
func SuggestCharacters(c *gin.Context) {
	var req SuggestCharactersRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	// 设置默认数量
	count := req.Count
	if count <= 0 || count > 5 {
		count = 3
	}

	// 获取 AI 服务
	aiSvc := ai.GetService()
	if aiSvc == nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "AI 服务未初始化"})
		return
	}

	ctx := context.Background()

	// 构建提示词
	characterTypeDesc := "可爱的角色"
	if req.CharacterType != "" {
		characterTypeDesc = getCharacterTypeDescription(req.CharacterType)
	}

	prompt := fmt.Sprintf(`根据以下儿童绘本主题，推荐 %d 个适合的故事角色。

故事主题：%s
角色类型偏好：%s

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
3. 角色应该适合儿童故事，形象正面友善`, count, req.Theme, characterTypeDesc)

	textReq := &ai.TextRequest{
		Prompt:       prompt,
		ResponseJSON: true,
	}

	textResp, err := aiSvc.GenerateText(ctx, textReq)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "AI 推测角色失败: " + err.Error()})
		return
	}

	// 解析响应
	var result SuggestCharactersResponse
	if err := parseJSONResponse(textResp.Content, &result); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "解析角色推荐失败"})
		return
	}

	c.JSON(http.StatusOK, result)
}

// getCharacterTypeDescription 获取角色类型描述
func getCharacterTypeDescription(characterType string) string {
	descriptions := map[string]string{
		"animal":  "可爱的小动物（如兔子、小熊、小猫等）",
		"human":   "活泼的小朋友",
		"fantasy": "奇幻生物（如独角兽、小精灵、小龙等）",
		"robot":   "友善的机器人或AI伙伴",
	}
	if desc, ok := descriptions[characterType]; ok {
		return desc
	}
	return "可爱的角色"
}

// parseJSONResponse 解析 JSON 响应
func parseJSONResponse(content string, result interface{}) error {
	// 尝试直接解析
	if err := json.Unmarshal([]byte(content), result); err == nil {
		return nil
	}

	// 尝试提取 JSON 部分（处理 markdown 代码块）
	content = extractJSON(content)
	return json.Unmarshal([]byte(content), result)
}

// extractJSON 从文本中提取 JSON
func extractJSON(text string) string {
	// 移除 markdown 代码块标记
	text = strings.TrimSpace(text)
	if strings.HasPrefix(text, "```json") {
		text = strings.TrimPrefix(text, "```json")
	}
	if strings.HasPrefix(text, "```") {
		text = strings.TrimPrefix(text, "```")
	}
	if strings.HasSuffix(text, "```") {
		text = strings.TrimSuffix(text, "```")
	}
	return strings.TrimSpace(text)
}

