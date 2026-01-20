package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/ai"
	"github.com/yuni-ai/magic-book/internal/db"
)

// PromptTemplateHandler 提示词模板处理器
type PromptTemplateHandler struct {
	templateService *ai.TemplateService
}

// NewPromptTemplateHandler 创建提示词模板处理器
func NewPromptTemplateHandler() *PromptTemplateHandler {
	return &PromptTemplateHandler{
		templateService: ai.GetTemplateService(),
	}
}

// ListPromptTemplates 获取模板列表
// GET /api/admin/ai/templates?provider=&scene=&function_key=
func (h *PromptTemplateHandler) ListPromptTemplates(c *gin.Context) {
	provider := c.Query("provider")
	scene := c.Query("scene")
	functionKey := c.Query("function_key")

	templates, err := h.templateService.ListTemplates(c.Request.Context(), provider, scene, functionKey)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "获取模板列表失败: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"templates": templates,
	})
}

// GetPromptTemplate 获取单个模板
// GET /api/admin/ai/templates/:id
func (h *PromptTemplateHandler) GetPromptTemplate(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的模板 ID"})
		return
	}

	template, err := h.templateService.GetTemplateByID(c.Request.Context(), uint(id))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "模板不存在"})
		return
	}

	c.JSON(http.StatusOK, template)
}

// CreatePromptTemplateRequest 创建模板请求
type CreatePromptTemplateRequest struct {
	ProviderName string `json:"provider_name" binding:"required"`
	Scene        string `json:"scene" binding:"required"`
	FunctionKey  string `json:"function_key" binding:"required"`
	Name         string `json:"name" binding:"required"`
	Template     string `json:"template" binding:"required"`
	Variables    string `json:"variables"`
	ChangeNote   string `json:"change_note"`
}

// CreatePromptTemplate 创建模板
// POST /api/admin/ai/templates
func (h *PromptTemplateHandler) CreatePromptTemplate(c *gin.Context) {
	var req CreatePromptTemplateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	// 验证模板语法
	if err := h.templateService.ValidateTemplate(req.Template); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// 获取当前用户（从 JWT 中）
	changedBy := "admin"
	if username, exists := c.Get("username"); exists {
		changedBy = username.(string)
	}

	template := &db.PromptTemplate{
		ProviderName: req.ProviderName,
		Scene:        req.Scene,
		FunctionKey:  req.FunctionKey,
		Name:         req.Name,
		Template:     req.Template,
		Variables:    req.Variables,
		IsActive:     true,
	}

	if err := h.templateService.CreateTemplate(c.Request.Context(), template, changedBy, req.ChangeNote); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建模板失败: " + err.Error()})
		return
	}

	c.JSON(http.StatusCreated, template)
}

// UpdatePromptTemplateRequest 更新模板请求
type UpdatePromptTemplateRequest struct {
	Name       string `json:"name"`
	Template   string `json:"template"`
	Variables  string `json:"variables"`
	IsActive   *bool  `json:"is_active"`
	ChangeNote string `json:"change_note"`
}

// UpdatePromptTemplate 更新模板
// PUT /api/admin/ai/templates/:id
func (h *PromptTemplateHandler) UpdatePromptTemplate(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的模板 ID"})
		return
	}

	var req UpdatePromptTemplateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	// 获取现有模板
	template, err := h.templateService.GetTemplateByID(c.Request.Context(), uint(id))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "模板不存在"})
		return
	}

	// 如果有新模板内容，验证语法
	if req.Template != "" {
		if err := h.templateService.ValidateTemplate(req.Template); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		template.Template = req.Template
	}

	// 更新字段
	if req.Name != "" {
		template.Name = req.Name
	}
	if req.Variables != "" {
		template.Variables = req.Variables
	}
	if req.IsActive != nil {
		template.IsActive = *req.IsActive
	}

	// 获取当前用户
	changedBy := "admin"
	if username, exists := c.Get("username"); exists {
		changedBy = username.(string)
	}

	if err := h.templateService.UpdateTemplate(c.Request.Context(), template, changedBy, req.ChangeNote); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新模板失败: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, template)
}

// DeletePromptTemplate 删除模板
// DELETE /api/admin/ai/templates/:id
func (h *PromptTemplateHandler) DeletePromptTemplate(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的模板 ID"})
		return
	}

	if err := h.templateService.DeleteTemplate(c.Request.Context(), uint(id)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "删除模板失败: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "删除成功"})
}

// RenderPromptTemplateRequest 渲染模板请求
type RenderPromptTemplateRequest struct {
	Template  string                 `json:"template" binding:"required"`
	Variables map[string]interface{} `json:"variables"`
}

// RenderPromptTemplate 渲染模板（预览）
// POST /api/admin/ai/templates/render
func (h *PromptTemplateHandler) RenderPromptTemplate(c *gin.Context) {
	var req RenderPromptTemplateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	result, err := h.templateService.RenderDirect(c.Request.Context(), req.Template, req.Variables)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "渲染失败: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, result)
}

// ListTemplateVersions 获取模板版本历史
// GET /api/admin/ai/templates/:id/versions?limit=10
func (h *PromptTemplateHandler) ListTemplateVersions(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的模板 ID"})
		return
	}

	limit := 10
	if limitStr := c.Query("limit"); limitStr != "" {
		if l, err := strconv.Atoi(limitStr); err == nil && l > 0 {
			limit = l
		}
	}

	versions, err := h.templateService.ListVersions(c.Request.Context(), uint(id), limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "获取版本历史失败: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"versions": versions,
	})
}

// RollbackTemplateRequest 回滚模板请求
type RollbackTemplateRequest struct {
	Version int `json:"version" binding:"required"`
}

// RollbackTemplate 回滚模板到指定版本
// POST /api/admin/ai/templates/:id/rollback
func (h *PromptTemplateHandler) RollbackTemplate(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的模板 ID"})
		return
	}

	var req RollbackTemplateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	// 获取当前用户
	changedBy := "admin"
	if username, exists := c.Get("username"); exists {
		changedBy = username.(string)
	}

	if err := h.templateService.Rollback(c.Request.Context(), uint(id), req.Version, changedBy); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "回滚失败: " + err.Error()})
		return
	}

	// 获取回滚后的模板
	template, err := h.templateService.GetTemplateByID(c.Request.Context(), uint(id))
	if err != nil {
		c.JSON(http.StatusOK, gin.H{"message": "回滚成功"})
		return
	}

	c.JSON(http.StatusOK, template)
}

// GetBuiltinMaps 获取内置映射表
// GET /api/admin/ai/templates/builtin-maps
func (h *PromptTemplateHandler) GetBuiltinMaps(c *gin.Context) {
	maps := h.templateService.GetBuiltinMaps()
	c.JSON(http.StatusOK, maps)
}
