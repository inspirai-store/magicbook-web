package handlers

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/ai"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
)

// ModelTestHandler 模型测试处理器
type ModelTestHandler struct {
	aiService *ai.Service
}

// NewModelTestHandler 创建模型测试处理器
func NewModelTestHandler(aiService *ai.Service) *ModelTestHandler {
	return &ModelTestHandler{aiService: aiService}
}

// ================== 请求/响应结构体 ==================

// RunTestRequest 执行测试请求
type RunTestRequest struct {
	Scene          string           `json:"scene" binding:"required"`         // text/image/audio/image_edit
	InputContent   string           `json:"input_content" binding:"required"` // 测试输入内容
	SourceImageURL string           `json:"source_image_url"`                 // 图像编辑时的原始图 URL（image_edit 场景必填）
	CharacterIDs   []uint           `json:"character_ids"`                    // 角色参考图 IDs（image 场景可选）
	VoiceID        string           `json:"voice_id"`                         // 复刻音色 ID（audio 场景可选，使用自定义音色时必填）
	Models         []ModelSelection `json:"models" binding:"required,min=1"`  // 选中的模型列表
	TestCaseID     *uint            `json:"test_case_id"`                     // 关联测试用例（可选）
}

// ModelSelection 模型选择
type ModelSelection struct {
	ProviderID uint   `json:"provider_id" binding:"required"`
	ModelID    string `json:"model_id" binding:"required"`
}

// EvaluateRequest 评判请求
type EvaluateRequest struct {
	Label string `json:"label"` // excellent/good/acceptable/poor
	Note  string `json:"note"`  // 备注
}

// TestCaseRequest 测试用例请求
type TestCaseRequest struct {
	Name    string `json:"name" binding:"required"`    // 用例名称
	Scene   string `json:"scene" binding:"required"`   // text/image/audio
	Content string `json:"content" binding:"required"` // 测试内容
}

// FromSessionRequest 从会话创建用例请求
type FromSessionRequest struct {
	Name string `json:"name" binding:"required"` // 用例名称
}

// ================== 测试执行 ==================

// RunTest 执行模型对比测试
func (h *ModelTestHandler) RunTest() gin.HandlerFunc {
	return func(c *gin.Context) {
		var req RunTestRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
			return
		}

		// 获取配置（用于对象存储 bucket）
		var bucket string
		if cfgValue, exists := c.Get("config"); exists {
			cfg := cfgValue.(*config.Config)
			bucket = cfg.MinIOBucket
		}

		// 确定输入类型
		inputType := db.TestInputManual
		if req.TestCaseID != nil {
			inputType = db.TestInputTestCase
		}

		// 创建测试会话
		session := db.ModelTestSession{
			Scene:        req.Scene,
			InputType:    inputType,
			InputContent: req.InputContent,
			TestCaseID:   req.TestCaseID,
		}
		if err := db.DB.Create(&session).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "创建测试会话失败"})
			return
		}

		// 并行调用所有模型
		ctx, cancel := context.WithTimeout(c.Request.Context(), 60*time.Second)
		defer cancel()

		var wg sync.WaitGroup
		resultChan := make(chan db.ModelTestResult, len(req.Models))

		for _, model := range req.Models {
			wg.Add(1)
			go func(m ModelSelection) {
				defer wg.Done()
				result := h.callModel(ctx, req.Scene, req.InputContent, req.SourceImageURL, req.CharacterIDs, req.VoiceID, m, session.ID, bucket)
				resultChan <- result
			}(model)
		}

		// 等待所有调用完成
		go func() {
			wg.Wait()
			close(resultChan)
		}()

		// 收集结果
		var results []db.ModelTestResult
		for result := range resultChan {
			results = append(results, result)
		}

		// 批量保存结果
		if len(results) > 0 {
			if err := db.DB.Create(&results).Error; err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "保存测试结果失败"})
				return
			}
		}

		c.JSON(http.StatusOK, gin.H{
			"session_id": session.ID,
			"results":    results,
		})
	}
}

// callModel 调用单个模型
func (h *ModelTestHandler) callModel(ctx context.Context, scene, input, sourceImageURL string, characterIDs []uint, voiceID string, model ModelSelection, sessionID uint, bucket string) db.ModelTestResult {
	start := time.Now()

	result := db.ModelTestResult{
		SessionID:  sessionID,
		ProviderID: model.ProviderID,
		ModelID:    model.ModelID,
		Status:     db.TestStatusSuccess,
	}

	// 获取提供商信息
	var provider db.AIProvider
	if err := db.DB.First(&provider, model.ProviderID).Error; err != nil {
		result.Status = db.TestStatusError
		result.ErrorMessage = "提供商不存在"
		result.LatencyMs = int(time.Since(start).Milliseconds())
		return result
	}
	result.ProviderName = provider.DisplayName

	// 获取模型信息：图像编辑场景使用 image 类型的模型
	modelScene := scene
	if scene == "image_edit" {
		modelScene = "image" // 图像编辑使用 image 类型的模型
	}
	var aiModel db.AIModel
	if err := db.DB.Where("provider_id = ? AND model_id = ? AND scene = ?", model.ProviderID, model.ModelID, modelScene).First(&aiModel).Error; err == nil {
		result.ModelName = aiModel.DisplayName
	} else {
		result.ModelName = model.ModelID
	}

	// 根据场景调用不同的 AI 能力
	switch scene {
	case "text":
		result.OutputType = "text"
		// 如果有角色，构建包含角色描述的 prompt
		finalInput := input
		if len(characterIDs) > 0 {
			finalInput = h.buildPromptWithCharacterDescriptions(input, characterIDs)
		}
		output, err := h.aiService.GenerateTextWithModel(ctx, provider.Name, model.ModelID, finalInput)
		if err != nil {
			if ctx.Err() == context.DeadlineExceeded {
				result.Status = db.TestStatusTimeout
				result.ErrorMessage = "请求超时"
			} else {
				result.Status = db.TestStatusError
				result.ErrorMessage = err.Error()
			}
		} else {
			result.OutputContent = output
		}

	case "image":
		result.OutputType = "image_url"
		var imageURL string
		var err error

		// 如果有角色参考图，使用带参考图的生成方式
		if len(characterIDs) > 0 {
			refImages, loadErr := h.loadCharacterReferenceImages(ctx, characterIDs, bucket)
			if loadErr != nil {
				result.Status = db.TestStatusError
				result.ErrorMessage = "加载角色参考图失败: " + loadErr.Error()
				result.LatencyMs = int(time.Since(start).Milliseconds())
				return result
			}
			imageURL, err = h.aiService.GenerateImageWithRefByModel(ctx, provider.Name, model.ModelID, input, refImages)
		} else {
			imageURL, err = h.aiService.GenerateImageWithModel(ctx, provider.Name, model.ModelID, input)
		}

		if err != nil {
			if ctx.Err() == context.DeadlineExceeded {
				result.Status = db.TestStatusTimeout
				result.ErrorMessage = "请求超时"
			} else {
				result.Status = db.TestStatusError
				result.ErrorMessage = err.Error()
			}
		} else {
			result.OutputContent = imageURL
		}

	case "audio":
		result.OutputType = "audio_url"
		// 使用 GenerateAudioWithVoice 支持复刻音色
		audioURL, err := h.aiService.GenerateAudioWithVoice(ctx, provider.Name, model.ModelID, input, voiceID)
		if err != nil {
			if ctx.Err() == context.DeadlineExceeded {
				result.Status = db.TestStatusTimeout
				result.ErrorMessage = "请求超时"
			} else {
				result.Status = db.TestStatusError
				result.ErrorMessage = err.Error()
			}
		} else {
			result.OutputContent = audioURL
		}

	case "image_edit":
		result.OutputType = "image_url"
		imageURL, err := h.aiService.EditImageWithModel(ctx, provider.Name, model.ModelID, sourceImageURL, input)
		if err != nil {
			if ctx.Err() == context.DeadlineExceeded {
				result.Status = db.TestStatusTimeout
				result.ErrorMessage = "请求超时"
			} else {
				result.Status = db.TestStatusError
				result.ErrorMessage = err.Error()
			}
		} else {
			result.OutputContent = imageURL
		}

	default:
		result.Status = db.TestStatusError
		result.ErrorMessage = "不支持的测试场景: " + scene
	}

	result.LatencyMs = int(time.Since(start).Milliseconds())
	return result
}

// ================== 评判保存 ==================

// EvaluateResult 评判测试结果
func (h *ModelTestHandler) EvaluateResult() gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.ParseUint(idStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的结果 ID"})
			return
		}

		var req EvaluateRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
			return
		}

		var result db.ModelTestResult
		if err := db.DB.First(&result, id).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "测试结果不存在"})
			return
		}

		result.Label = req.Label
		result.Note = req.Note
		if err := db.DB.Save(&result).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "保存评判失败"})
			return
		}

		c.JSON(http.StatusOK, result)
	}
}

// RetestResult 重新测试单个结果
func (h *ModelTestHandler) RetestResult() gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.ParseUint(idStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的结果 ID"})
			return
		}

		// 获取原始结果
		var result db.ModelTestResult
		if err := db.DB.First(&result, id).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "测试结果不存在"})
			return
		}

		// 获取关联的测试会话
		var session db.ModelTestSession
		if err := db.DB.First(&session, result.SessionID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "测试会话不存在"})
			return
		}

		// 获取配置（用于对象存储 bucket）
		var bucket string
		if cfgValue, exists := c.Get("config"); exists {
			cfg := cfgValue.(*config.Config)
			bucket = cfg.MinIOBucket
		}

		// 解析 character_ids（如果有）
		var characterIDs []uint
		// 注意：目前 session 中没有保存 character_ids 和 voice_id，所以重测时不会带角色和复刻音色
		// 后续可以考虑在 session 中添加这些字段

		// 重新调用模型
		ctx, cancel := context.WithTimeout(c.Request.Context(), 60*time.Second)
		defer cancel()

		newResult := h.callModel(
			ctx,
			session.Scene,
			session.InputContent,
			"", // sourceImageURL - 目前不支持 image_edit 场景的重测
			characterIDs,
			"", // voiceID - 目前 session 中没有保存，重测时使用默认音色
			ModelSelection{
				ProviderID: result.ProviderID,
				ModelID:    result.ModelID,
			},
			result.SessionID,
			bucket,
		)

		// 更新原始结果（保留 ID 和部分原有字段）
		result.OutputContent = newResult.OutputContent
		result.OutputType = newResult.OutputType
		result.LatencyMs = newResult.LatencyMs
		result.Status = newResult.Status
		result.ErrorMessage = newResult.ErrorMessage
		result.ProviderName = newResult.ProviderName
		result.ModelName = newResult.ModelName
		// 保留原有的 label 和 note

		if err := db.DB.Save(&result).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "保存重测结果失败"})
			return
		}

		c.JSON(http.StatusOK, result)
	}
}

// ================== 测试会话管理 ==================

// ListSessions 获取测试会话列表
func (h *ModelTestHandler) ListSessions() gin.HandlerFunc {
	return func(c *gin.Context) {
		scene := c.Query("scene")
		startDate := c.Query("start_date")
		endDate := c.Query("end_date")
		page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
		pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))

		if page < 1 {
			page = 1
		}
		if pageSize < 1 || pageSize > 100 {
			pageSize = 20
		}

		query := db.DB.Model(&db.ModelTestSession{})

		if scene != "" {
			query = query.Where("scene = ?", scene)
		}
		if startDate != "" {
			query = query.Where("created_at >= ?", startDate)
		}
		if endDate != "" {
			query = query.Where("created_at <= ?", endDate+" 23:59:59")
		}

		var total int64
		query.Count(&total)

		var sessions []db.ModelTestSession
		query.Preload("Results").
			Order("created_at DESC").
			Offset((page - 1) * pageSize).
			Limit(pageSize).
			Find(&sessions)

		c.JSON(http.StatusOK, gin.H{
			"total":    total,
			"page":     page,
			"pageSize": pageSize,
			"sessions": sessions,
		})
	}
}

// GetSession 获取测试会话详情
func (h *ModelTestHandler) GetSession() gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.ParseUint(idStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的会话 ID"})
			return
		}

		var session db.ModelTestSession
		if err := db.DB.Preload("Results").Preload("TestCase").First(&session, id).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "测试会话不存在"})
			return
		}

		c.JSON(http.StatusOK, session)
	}
}

// DeleteSession 删除测试会话
func (h *ModelTestHandler) DeleteSession() gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.ParseUint(idStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的会话 ID"})
			return
		}

		// 软删除会话（关联的结果不删除，但查询时会过滤）
		if err := db.DB.Delete(&db.ModelTestSession{}, id).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "删除失败"})
			return
		}

		c.JSON(http.StatusOK, gin.H{"message": "删除成功"})
	}
}

// ================== 测试用例管理 ==================

// ListTestCases 获取测试用例列表
func (h *ModelTestHandler) ListTestCases() gin.HandlerFunc {
	return func(c *gin.Context) {
		scene := c.Query("scene")
		keyword := c.Query("keyword")

		query := db.DB.Model(&db.ModelTestCase{})

		if scene != "" {
			query = query.Where("scene = ?", scene)
		}
		if keyword != "" {
			query = query.Where("name LIKE ? OR content LIKE ?", "%"+keyword+"%", "%"+keyword+"%")
		}

		var cases []db.ModelTestCase
		query.Order("created_at DESC").Find(&cases)

		c.JSON(http.StatusOK, gin.H{"cases": cases})
	}
}

// CreateTestCase 创建测试用例
func (h *ModelTestHandler) CreateTestCase() gin.HandlerFunc {
	return func(c *gin.Context) {
		var req TestCaseRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
			return
		}

		testCase := db.ModelTestCase{
			Name:    req.Name,
			Scene:   req.Scene,
			Content: req.Content,
		}

		if err := db.DB.Create(&testCase).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "创建失败"})
			return
		}

		c.JSON(http.StatusOK, testCase)
	}
}

// GetTestCase 获取测试用例详情
func (h *ModelTestHandler) GetTestCase() gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.ParseUint(idStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的用例 ID"})
			return
		}

		var testCase db.ModelTestCase
		if err := db.DB.First(&testCase, id).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "测试用例不存在"})
			return
		}

		c.JSON(http.StatusOK, testCase)
	}
}

// UpdateTestCase 更新测试用例
func (h *ModelTestHandler) UpdateTestCase() gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.ParseUint(idStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的用例 ID"})
			return
		}

		var testCase db.ModelTestCase
		if err := db.DB.First(&testCase, id).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "测试用例不存在"})
			return
		}

		var req TestCaseRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
			return
		}

		testCase.Name = req.Name
		testCase.Scene = req.Scene
		testCase.Content = req.Content

		if err := db.DB.Save(&testCase).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "更新失败"})
			return
		}

		c.JSON(http.StatusOK, testCase)
	}
}

// DeleteTestCase 删除测试用例
func (h *ModelTestHandler) DeleteTestCase() gin.HandlerFunc {
	return func(c *gin.Context) {
		idStr := c.Param("id")
		id, err := strconv.ParseUint(idStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的用例 ID"})
			return
		}

		if err := db.DB.Delete(&db.ModelTestCase{}, id).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "删除失败"})
			return
		}

		c.JSON(http.StatusOK, gin.H{"message": "删除成功"})
	}
}

// CreateTestCaseFromSession 从测试会话创建用例
func (h *ModelTestHandler) CreateTestCaseFromSession() gin.HandlerFunc {
	return func(c *gin.Context) {
		sessionIDStr := c.Param("session_id")
		sessionID, err := strconv.ParseUint(sessionIDStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的会话 ID"})
			return
		}

		var req FromSessionRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
			return
		}

		var session db.ModelTestSession
		if err := db.DB.First(&session, sessionID).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "测试会话不存在"})
			return
		}

		testCase := db.ModelTestCase{
			Name:    req.Name,
			Scene:   session.Scene,
			Content: session.InputContent,
		}

		if err := db.DB.Create(&testCase).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "创建失败"})
			return
		}

		c.JSON(http.StatusOK, testCase)
	}
}

// ================== 辅助函数 ==================

// loadCharacterReferenceImages 加载角色参考图
func (h *ModelTestHandler) loadCharacterReferenceImages(ctx context.Context, characterIDs []uint, bucket string) ([]ai.ReferenceImage, error) {
	if len(characterIDs) == 0 {
		return nil, nil
	}

	// 获取角色信息
	var characters []db.CharacterProfile
	if err := db.DB.Where("id IN ?", characterIDs).Find(&characters).Error; err != nil {
		return nil, err
	}

	// 获取对象存储
	store := GetObjectStore()
	if store == nil || bucket == "" {
		return nil, nil // 无对象存储或 bucket，跳过参考图
	}

	// 加载每个角色的参考图
	var refImages []ai.ReferenceImage
	for _, char := range characters {
		if char.ImageKey == "" {
			continue
		}

		// 从对象存储下载图片
		imageData, err := store.GetObject(ctx, bucket, char.ImageKey)
		if err != nil {
			continue // 跳过加载失败的图片
		}

		refImages = append(refImages, ai.ReferenceImage{
			Data:     imageData,
			MimeType: "image/png",
			Role:     char.Name,
		})
	}

	return refImages, nil
}

// buildPromptWithCharacterDescriptions 构建包含角色描述的 prompt
func (h *ModelTestHandler) buildPromptWithCharacterDescriptions(input string, characterIDs []uint) string {
	if len(characterIDs) == 0 {
		return input
	}

	// 获取角色信息
	var characters []db.CharacterProfile
	if err := db.DB.Where("id IN ?", characterIDs).Find(&characters).Error; err != nil {
		return input
	}

	if len(characters) == 0 {
		return input
	}

	// 构建角色描述部分
	var sb strings.Builder
	sb.WriteString("【角色设定】\n")
	for i, char := range characters {
		sb.WriteString(fmt.Sprintf("%d. %s", i+1, char.Name))
		if char.Description != "" {
			sb.WriteString(fmt.Sprintf("：%s", char.Description))
		}
		if char.Traits != "" {
			sb.WriteString(fmt.Sprintf("（特征：%s）", char.Traits))
		}
		sb.WriteString("\n")
	}
	sb.WriteString("\n【用户输入】\n")
	sb.WriteString(input)

	return sb.String()
}
