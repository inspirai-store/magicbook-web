package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/db"
)

// CreateTaskRequest 创建任务请求
type CreateTaskRequest struct {
	Age           string `json:"age"`
	Theme         string `json:"theme" binding:"required"`
	Interests     string `json:"interests"`
	ArtStyle      string `json:"art_style"`
	PageCount     string `json:"page_count"`
	StoryType     string `json:"story_type"`
	EmotionTone   string `json:"emotion_tone"`
	EduTheme      string `json:"edu_theme"`
	CharacterType string `json:"character_type"`
	SceneSetting  string `json:"scene_setting"`
}

// TaskResponse 任务响应（含进度信息）
type TaskResponse struct {
	ID           uint    `json:"id"`
	Status       string  `json:"status"`
	CurrentStep  string  `json:"current_step"`
	CurrentPage  int     `json:"current_page"`
	TotalPages   int     `json:"total_pages"`
	Progress     float64 `json:"progress"` // 0-100
	ErrorMessage string  `json:"error_message,omitempty"`
	BookID       *uint   `json:"book_id,omitempty"`
	Theme        string  `json:"theme,omitempty"`
	CreatedAt    string  `json:"created_at"`
	UpdatedAt    string  `json:"updated_at"`
}

// PartialResult 部分结果结构（用于断点续传）
type PartialResult struct {
	Title string                   `json:"title"`
	Pages []map[string]interface{} `json:"pages"`
}

// calculateProgress 计算任务进度（百分比）
func calculateProgress(task *db.GenerationTask) float64 {
	if task.Status == db.TaskStatusCompleted {
		return 100.0
	}
	if task.Status == db.TaskStatusPending {
		return 0.0
	}

	totalPages := task.TotalPages
	if totalPages <= 0 {
		totalPages = 1
	}

	var progress float64
	switch task.CurrentStep {
	case db.TaskStepStory:
		// 故事生成占 10%
		progress = 5.0
	case db.TaskStepImage:
		// 图片生成占 40%（10% - 50%）
		progress = 10.0 + (float64(task.CurrentPage) / float64(totalPages)) * 40.0
	case db.TaskStepAudio:
		// 音频生成占 50%（50% - 100%）
		progress = 50.0 + (float64(task.CurrentPage) / float64(totalPages)) * 50.0
	default:
		progress = 0.0
	}

	return progress
}

// taskToResponse 转换任务模型为响应
func taskToResponse(task *db.GenerationTask) TaskResponse {
	// 从 RequestPayload 提取 theme
	var theme string
	if task.RequestPayload != "" {
		var payload CreateTaskRequest
		if err := json.Unmarshal([]byte(task.RequestPayload), &payload); err == nil {
			theme = payload.Theme
		}
	}

	return TaskResponse{
		ID:           task.ID,
		Status:       task.Status,
		CurrentStep:  task.CurrentStep,
		CurrentPage:  task.CurrentPage,
		TotalPages:   task.TotalPages,
		Progress:     calculateProgress(task),
		ErrorMessage: task.ErrorMessage,
		BookID:       task.BookID,
		Theme:        theme,
		CreatedAt:    task.CreatedAt.Format("2006-01-02 15:04:05"),
		UpdatedAt:    task.UpdatedAt.Format("2006-01-02 15:04:05"),
	}
}

// ListTasks 获取任务列表
func ListTasks(c *gin.Context) {
	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	// 分页参数
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	status := c.Query("status") // 可选状态筛选

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	offset := (page - 1) * pageSize

	// 构建查询
	query := db.DB.Model(&db.GenerationTask{}).Where("creator_id = ?", creatorID)
	if status != "" {
		query = query.Where("status = ?", status)
	}

	// 查询总数
	var total int64
	query.Count(&total)

	// 查询列表
	var tasks []db.GenerationTask
	if err := query.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&tasks).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	// 转换为响应格式
	responses := make([]TaskResponse, len(tasks))
	for i, task := range tasks {
		responses[i] = taskToResponse(&task)
	}

	c.JSON(http.StatusOK, gin.H{
		"tasks":     responses,
		"total":     total,
		"page":      page,
		"page_size": pageSize,
	})
}

// CreateTask 创建生成任务
func CreateTask(c *gin.Context) {
	var req CreateTaskRequest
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

	// 解析页数
	pageCount := 8 // 默认 8 页
	if req.PageCount != "" {
		if n, err := strconv.Atoi(req.PageCount); err == nil && n > 0 {
			pageCount = n
		}
	}

	// 序列化请求参数
	payload, _ := json.Marshal(req)

	// 创建任务
	task := db.GenerationTask{
		Status:         db.TaskStatusPending,
		TotalPages:     pageCount,
		RequestPayload: string(payload),
		CreatorID:      creatorID,
	}

	if err := db.DB.Create(&task).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建任务失败"})
		return
	}

	// 发布任务到队列（Redis List）
	ctx := context.Background()
	if err := db.RDB.RPush(ctx, "task:queue:generation", task.ID).Err(); err != nil {
		// 队列发布失败，更新任务状态为失败
		task.Status = db.TaskStatusFailed
		task.ErrorMessage = "任务入队失败: " + err.Error()
		db.DB.Save(&task)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "任务入队失败"})
		return
	}

	c.JSON(http.StatusCreated, taskToResponse(&task))
}

// GetTask 获取任务详情
func GetTask(c *gin.Context) {
	taskID := c.Param("id")

	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	var task db.GenerationTask
	if err := db.DB.Where("id = ? AND creator_id = ?", taskID, creatorID).First(&task).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "任务不存在"})
		return
	}

	c.JSON(http.StatusOK, taskToResponse(&task))
}

// ResumeTask 继续/重试任务（断点续传）
func ResumeTask(c *gin.Context) {
	taskID := c.Param("id")

	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	var task db.GenerationTask
	if err := db.DB.Where("id = ? AND creator_id = ?", taskID, creatorID).First(&task).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "任务不存在"})
		return
	}

	// 只有 failed 或 cancelled 状态的任务可以恢复
	if task.Status != db.TaskStatusFailed && task.Status != db.TaskStatusCancelled {
		c.JSON(http.StatusBadRequest, gin.H{"error": "只有失败或已取消的任务可以恢复"})
		return
	}

	// 更新状态为 pending
	task.Status = db.TaskStatusPending
	task.ErrorMessage = ""
	if err := db.DB.Save(&task).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新任务状态失败"})
		return
	}

	// 重新发布到队列
	ctx := context.Background()
	if err := db.RDB.RPush(ctx, "task:queue:generation", task.ID).Err(); err != nil {
		task.Status = db.TaskStatusFailed
		task.ErrorMessage = "任务入队失败: " + err.Error()
		db.DB.Save(&task)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "任务入队失败"})
		return
	}

	c.JSON(http.StatusOK, taskToResponse(&task))
}

// CancelTask 取消任务
func CancelTask(c *gin.Context) {
	taskID := c.Param("id")

	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	var task db.GenerationTask
	if err := db.DB.Where("id = ? AND creator_id = ?", taskID, creatorID).First(&task).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "任务不存在"})
		return
	}

	// 只有 pending 或 running 状态的任务可以取消
	if task.Status != db.TaskStatusPending && task.Status != db.TaskStatusRunning {
		c.JSON(http.StatusBadRequest, gin.H{"error": "只有等待中或运行中的任务可以取消"})
		return
	}

	// 更新状态为 cancelled
	task.Status = db.TaskStatusCancelled
	if err := db.DB.Save(&task).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新任务状态失败"})
		return
	}

	c.JSON(http.StatusOK, taskToResponse(&task))
}

// DeleteTask 删除任务
func DeleteTask(c *gin.Context) {
	taskID := c.Param("id")

	// 获取当前用户 ID
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未授权"})
		return
	}
	creatorID := uint(userID.(float64))

	var task db.GenerationTask
	if err := db.DB.Where("id = ? AND creator_id = ?", taskID, creatorID).First(&task).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "任务不存在"})
		return
	}

	// 不允许删除运行中的任务
	if task.Status == db.TaskStatusRunning {
		c.JSON(http.StatusBadRequest, gin.H{"error": "不能删除运行中的任务，请先取消"})
		return
	}

	// 硬删除任务
	if err := db.DB.Unscoped().Delete(&task).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "删除任务失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "删除成功"})
}

