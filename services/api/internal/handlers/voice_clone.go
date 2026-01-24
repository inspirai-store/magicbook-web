package handlers

import (
	"context"
	"encoding/base64"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/yuni-ai/magic-book/internal/ai"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
	"github.com/yuni-ai/magic-book/internal/storage"
)

// VoiceCloneHandler 声音复刻处理器
type VoiceCloneHandler struct {
	store  storage.ObjectStore
	bucket string
}

// NewVoiceCloneHandler 创建声音复刻处理器
func NewVoiceCloneHandler(store storage.ObjectStore, bucket string) *VoiceCloneHandler {
	return &VoiceCloneHandler{
		store:  store,
		bucket: bucket,
	}
}

// CreateVoiceRequest 创建音色请求
type CreateVoiceRequest struct {
	Name        string `json:"name" binding:"required,max=100"`
	Description string `json:"description" binding:"max=500"`
	AudioBase64 string `json:"audio_base64" binding:"required"` // base64 音频数据（可包含 data URL 前缀）
	TargetModel string `json:"target_model"`                    // 默认 qwen3-tts-vc-realtime-2025-11-27
}

// UpdateVoiceRequest 更新音色请求
type UpdateVoiceRequest struct {
	Name        string `json:"name" binding:"max=100"`
	Description string `json:"description" binding:"max=500"`
}

// VoiceCloneResponse 音色响应
type VoiceCloneResponse struct {
	ID           uint      `json:"id"`
	Name         string    `json:"name"`
	Description  string    `json:"description"`
	VoiceID      string    `json:"voice_id"`
	TargetModel  string    `json:"target_model"`
	AudioURL     string    `json:"audio_url"`
	Duration     int       `json:"duration"`
	Status       string    `json:"status"`
	ErrorMessage string    `json:"error_message,omitempty"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

// toResponse 转换为响应结构
func toVoiceResponse(v *db.VoiceClone) *VoiceCloneResponse {
	return &VoiceCloneResponse{
		ID:           v.ID,
		Name:         v.Name,
		Description:  v.Description,
		VoiceID:      v.VoiceID,
		TargetModel:  v.TargetModel,
		AudioURL:     v.AudioURL,
		Duration:     v.Duration,
		Status:       v.Status,
		ErrorMessage: v.ErrorMessage,
		CreatedAt:    v.CreatedAt,
		UpdatedAt:    v.UpdatedAt,
	}
}

// ListVoices 获取音色列表
func (h *VoiceCloneHandler) ListVoices(c *gin.Context) {
	var voices []db.VoiceClone
	if err := db.DB.Order("created_at DESC").Find(&voices).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "获取音色列表失败"})
		return
	}

	response := make([]*VoiceCloneResponse, len(voices))
	for i, v := range voices {
		response[i] = toVoiceResponse(&v)
	}

	c.JSON(http.StatusOK, gin.H{"voices": response})
}

// CreateVoice 创建音色
func (h *VoiceCloneHandler) CreateVoice(c *gin.Context) {
	var req CreateVoiceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	// 处理 base64 数据（可能包含 data URL 前缀）
	audioBase64 := req.AudioBase64
	mimeType := "audio/wav"

	// 解析 data URL 格式: data:audio/wav;base64,xxx
	if strings.HasPrefix(audioBase64, "data:") {
		parts := strings.SplitN(audioBase64, ",", 2)
		if len(parts) != 2 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的音频数据格式"})
			return
		}
		// 提取 MIME 类型
		headerParts := strings.Split(parts[0], ";")
		if len(headerParts) > 0 {
			mimeType = strings.TrimPrefix(headerParts[0], "data:")
		}
		audioBase64 = parts[1]
	}

	// 解码 base64 验证音频数据
	audioData, err := base64.StdEncoding.DecodeString(audioBase64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的 base64 音频数据"})
		return
	}

	// 验证文件大小（最大 10MB）
	if len(audioData) > 10*1024*1024 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "音频文件过大，最大支持 10MB"})
		return
	}

	// 设置默认目标模型
	targetModel := req.TargetModel
	if targetModel == "" {
		targetModel = "qwen3-tts-vc-realtime-2025-11-27"
	}

	// 生成唯一文件名
	ext := getExtFromMimeType(mimeType)
	audioKey := fmt.Sprintf("voices/%s%s", uuid.New().String(), ext)

	// 上传音频到对象存储
	if err := h.store.PutObject(c.Request.Context(), h.bucket, audioKey, audioData, mimeType); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "上传音频失败: " + err.Error()})
		return
	}

	// 获取公开访问 URL
	audioURL := h.store.GetPublicURL(h.bucket, audioKey)

	// 创建数据库记录（初始状态为 pending）
	voice := &db.VoiceClone{
		Name:        req.Name,
		Description: req.Description,
		TargetModel: targetModel,
		AudioURL:    audioURL,
		AudioKey:    audioKey,
		Status:      db.VoiceStatusPending,
	}

	if err := db.DB.Create(voice).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建音色记录失败"})
		return
	}

	// 构建 Data URL 格式：data:audio/wav;base64,xxx
	audioDataURL := fmt.Sprintf("data:%s;base64,%s", mimeType, audioBase64)

	// 异步调用 Qwen 音色注册 API（使用纯字母格式，符合千问示例规范）
	preferredName := fmt.Sprintf("customvoice%d", voice.ID)
	go h.enrollVoiceAsync(voice.ID, audioDataURL, preferredName, targetModel)

	c.JSON(http.StatusOK, gin.H{
		"message": "音色创建中，请稍候刷新查看状态",
		"voice":   toVoiceResponse(voice),
	})
}

// enrollVoiceAsync 异步注册音色
func (h *VoiceCloneHandler) enrollVoiceAsync(voiceID uint, audioDataURL, preferredName, targetModel string) {
	ctx := context.Background()

	// 获取 Qwen provider
	service := ai.GetService()
	provider, err := service.GetProvider(ai.ProviderQwen)
	if err != nil {
		h.updateVoiceStatus(voiceID, db.VoiceStatusFailed, "", "获取 Qwen 提供商失败: "+err.Error())
		return
	}

	qwenProvider, ok := provider.(*ai.QwenProvider)
	if !ok {
		h.updateVoiceStatus(voiceID, db.VoiceStatusFailed, "", "Qwen 提供商类型错误")
		return
	}

	// 调用音色注册 API（使用 Data URL 格式）
	resp, err := qwenProvider.EnrollVoice(ctx, &ai.VoiceEnrollmentRequest{
		AudioData:     audioDataURL, // Data URL 格式：data:audio/wav;base64,xxx
		PreferredName: preferredName,
		TargetModel:   targetModel,
		Language:      "zh", // 默认中文
	})
	if err != nil {
		h.updateVoiceStatus(voiceID, db.VoiceStatusFailed, "", "音色注册失败: "+err.Error())
		return
	}

	// 更新状态为 active，同时更新 target_model（可能被 Qwen 返回的覆盖）
	h.updateVoiceStatusWithModel(voiceID, db.VoiceStatusActive, resp.VoiceID, resp.TargetModel, "")
}

// updateVoiceStatus 更新音色状态
func (h *VoiceCloneHandler) updateVoiceStatus(voiceID uint, status, qwenVoiceID, errorMsg string) {
	updates := map[string]interface{}{
		"status": status,
	}
	if qwenVoiceID != "" {
		updates["voice_id"] = qwenVoiceID
	}
	if errorMsg != "" {
		updates["error_message"] = errorMsg
	}
	db.DB.Model(&db.VoiceClone{}).Where("id = ?", voiceID).Updates(updates)
}

// updateVoiceStatusWithModel 更新音色状态（包含 target_model）
func (h *VoiceCloneHandler) updateVoiceStatusWithModel(voiceID uint, status, qwenVoiceID, targetModel, errorMsg string) {
	updates := map[string]interface{}{
		"status": status,
	}
	if qwenVoiceID != "" {
		updates["voice_id"] = qwenVoiceID
	}
	if targetModel != "" {
		updates["target_model"] = targetModel
	}
	if errorMsg != "" {
		updates["error_message"] = errorMsg
	}
	db.DB.Model(&db.VoiceClone{}).Where("id = ?", voiceID).Updates(updates)
}

// GetVoice 获取单个音色
func (h *VoiceCloneHandler) GetVoice(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的音色 ID"})
		return
	}

	var voice db.VoiceClone
	if err := db.DB.First(&voice, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "音色不存在"})
		return
	}

	c.JSON(http.StatusOK, toVoiceResponse(&voice))
}

// UpdateVoice 更新音色信息
func (h *VoiceCloneHandler) UpdateVoice(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的音色 ID"})
		return
	}

	var req UpdateVoiceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}

	var voice db.VoiceClone
	if err := db.DB.First(&voice, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "音色不存在"})
		return
	}

	updates := make(map[string]interface{})
	if req.Name != "" {
		updates["name"] = req.Name
	}
	if req.Description != "" {
		updates["description"] = req.Description
	}

	if len(updates) > 0 {
		if err := db.DB.Model(&voice).Updates(updates).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "更新失败"})
			return
		}
	}

	// 重新查询最新数据
	db.DB.First(&voice, id)
	c.JSON(http.StatusOK, toVoiceResponse(&voice))
}

// DeleteVoice 删除音色
func (h *VoiceCloneHandler) DeleteVoice(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的音色 ID"})
		return
	}

	var voice db.VoiceClone
	if err := db.DB.First(&voice, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "音色不存在"})
		return
	}

	// 如果已注册到 Qwen，尝试删除远程音色
	if voice.VoiceID != "" && voice.Status == db.VoiceStatusActive {
		go h.deleteVoiceFromQwen(voice.VoiceID)
	}

	// 删除对象存储中的音频文件
	if voice.AudioKey != "" {
		go func() {
			ctx := context.Background()
			_ = h.store.RemoveObject(ctx, h.bucket, voice.AudioKey)
		}()
	}

	// 软删除数据库记录
	if err := db.DB.Delete(&voice).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "删除失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "删除成功"})
}

// deleteVoiceFromQwen 从 Qwen 删除音色
func (h *VoiceCloneHandler) deleteVoiceFromQwen(voiceID string) {
	ctx := context.Background()

	service := ai.GetService()
	provider, err := service.GetProvider(ai.ProviderQwen)
	if err != nil {
		return
	}

	qwenProvider, ok := provider.(*ai.QwenProvider)
	if !ok {
		return
	}

	// 忽略错误，因为这是清理操作
	_ = qwenProvider.DeleteVoice(ctx, voiceID)
}

// getExtFromMimeType 根据 MIME 类型获取文件扩展名
func getExtFromMimeType(mimeType string) string {
	switch mimeType {
	case "audio/wav", "audio/wave", "audio/x-wav":
		return ".wav"
	case "audio/mp3", "audio/mpeg":
		return ".mp3"
	case "audio/ogg":
		return ".ogg"
	case "audio/webm":
		return ".webm"
	case "audio/flac":
		return ".flac"
	case "audio/m4a", "audio/mp4":
		return ".m4a"
	default:
		return ".wav"
	}
}

// ListActiveVoices 获取可用音色列表（仅 active 状态）
func (h *VoiceCloneHandler) ListActiveVoices(c *gin.Context) {
	var voices []db.VoiceClone
	if err := db.DB.Where("status = ?", db.VoiceStatusActive).
		Order("created_at DESC").
		Find(&voices).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "获取音色列表失败"})
		return
	}

	response := make([]*VoiceCloneResponse, len(voices))
	for i, v := range voices {
		response[i] = toVoiceResponse(&v)
	}

	c.JSON(http.StatusOK, gin.H{"voices": response})
}

// ========== 静态 Handler（不需要依赖注入，用于简单的路由注册）==========

// ListVoicesHandler 返回获取音色列表的 Handler（使用配置初始化）
func ListVoicesHandler(cfg *config.Config, store storage.ObjectStore) gin.HandlerFunc {
	handler := NewVoiceCloneHandler(store, cfg.MinIOBucket)
	return handler.ListVoices
}

// CreateVoiceHandler 返回创建音色的 Handler
func CreateVoiceHandler(cfg *config.Config, store storage.ObjectStore) gin.HandlerFunc {
	handler := NewVoiceCloneHandler(store, cfg.MinIOBucket)
	return handler.CreateVoice
}

// GetVoiceHandler 返回获取单个音色的 Handler
func GetVoiceHandler(cfg *config.Config, store storage.ObjectStore) gin.HandlerFunc {
	handler := NewVoiceCloneHandler(store, cfg.MinIOBucket)
	return handler.GetVoice
}

// UpdateVoiceHandler 返回更新音色的 Handler
func UpdateVoiceHandler(cfg *config.Config, store storage.ObjectStore) gin.HandlerFunc {
	handler := NewVoiceCloneHandler(store, cfg.MinIOBucket)
	return handler.UpdateVoice
}

// DeleteVoiceHandler 返回删除音色的 Handler
func DeleteVoiceHandler(cfg *config.Config, store storage.ObjectStore) gin.HandlerFunc {
	handler := NewVoiceCloneHandler(store, cfg.MinIOBucket)
	return handler.DeleteVoice
}

// ListActiveVoicesHandler 返回获取可用音色列表的 Handler
func ListActiveVoicesHandler(cfg *config.Config, store storage.ObjectStore) gin.HandlerFunc {
	handler := NewVoiceCloneHandler(store, cfg.MinIOBucket)
	return handler.ListActiveVoices
}
