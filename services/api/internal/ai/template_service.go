package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log"
	"strings"
	"sync"
	"text/template"
	"time"

	"github.com/redis/go-redis/v9"
	"github.com/yuni-ai/magic-book/internal/db"
	"gorm.io/gorm"
)

// TemplateService 提示词模板服务
type TemplateService struct {
	db    *gorm.DB
	redis *redis.Client
	mu    sync.RWMutex

	// 模板函数映射
	funcMap template.FuncMap
}

// 全局模板服务实例
var (
	globalTemplateService *TemplateService
	templateServiceOnce   sync.Once
)

// GetTemplateService 获取全局模板服务实例
func GetTemplateService() *TemplateService {
	templateServiceOnce.Do(func() {
		globalTemplateService = NewTemplateService(db.DB, db.RDB)
	})
	return globalTemplateService
}

// NewTemplateService 创建模板服务
func NewTemplateService(database *gorm.DB, redisClient *redis.Client) *TemplateService {
	ts := &TemplateService{
		db:    database,
		redis: redisClient,
	}
	ts.initFuncMap()
	return ts
}

// initFuncMap 初始化模板函数
func (s *TemplateService) initFuncMap() {
	s.funcMap = template.FuncMap{
		// 映射值转换
		"mapValue": func(key, mapName string) string {
			return s.getMapValue(key, mapName)
		},
		// 默认值
		"default": func(val, defaultVal interface{}) interface{} {
			if val == nil || val == "" {
				return defaultVal
			}
			return val
		},
		// 数组拼接
		"join": func(arr interface{}, sep string) string {
			switch v := arr.(type) {
			case []string:
				return strings.Join(v, sep)
			case []interface{}:
				strs := make([]string, len(v))
				for i, item := range v {
					strs[i] = fmt.Sprintf("%v", item)
				}
				return strings.Join(strs, sep)
			default:
				return fmt.Sprintf("%v", arr)
			}
		},
		// 包含判断
		"contains": func(s, substr string) bool {
			return strings.Contains(s, substr)
		},
		// 字符串相等
		"eq": func(a, b interface{}) bool {
			return fmt.Sprintf("%v", a) == fmt.Sprintf("%v", b)
		},
		// 大于（数值比较）
		"gt": func(a, b interface{}) bool {
			af, aok := toFloat64(a)
			bf, bok := toFloat64(b)
			if aok && bok {
				return af > bf
			}
			return false
		},
		// 小于（数值比较）
		"lt": func(a, b interface{}) bool {
			af, aok := toFloat64(a)
			bf, bok := toFloat64(b)
			if aok && bok {
				return af < bf
			}
			return false
		},
		// 大于等于
		"gte": func(a, b interface{}) bool {
			af, aok := toFloat64(a)
			bf, bok := toFloat64(b)
			if aok && bok {
				return af >= bf
			}
			return false
		},
		// 小于等于
		"lte": func(a, b interface{}) bool {
			af, aok := toFloat64(a)
			bf, bok := toFloat64(b)
			if aok && bok {
				return af <= bf
			}
			return false
		},
	}
}

// toFloat64 尝试将值转换为 float64
func toFloat64(v interface{}) (float64, bool) {
	switch val := v.(type) {
	case int:
		return float64(val), true
	case int32:
		return float64(val), true
	case int64:
		return float64(val), true
	case float32:
		return float64(val), true
	case float64:
		return val, true
	case string:
		var f float64
		_, err := fmt.Sscanf(val, "%f", &f)
		return f, err == nil
	default:
		return 0, false
	}
}

// 内置映射表
var builtinMaps = map[string]map[string]string{
	"storyTypeMap": {
		"adventure": "冒险故事",
		"education": "教育故事",
		"bedtime":   "睡前故事",
		"fable":     "寓言故事",
	},
	"emotionToneMap": {
		"warm":      "温馨治愈",
		"brave":     "勇敢坚强",
		"funny":     "搞笑幽默",
		"inspiring": "励志向上",
	},
	"eduThemeMap": {
		"kindness": "友善待人",
		"honesty":  "诚实守信",
		"courage":  "勇气担当",
		"sharing":  "分享合作",
	},
	"characterTypeMap": {
		"animal":  "可爱的小动物",
		"human":   "小朋友或大人",
		"fantasy": "奇幻的魔法生物",
		"robot":   "友善的机器人或AI伙伴",
	},
	"sceneSettingMap": {
		"forest": "神秘的森林，有参天大树和可爱的林间动物",
		"city":   "繁华的都市，有高楼大厦和热闹的街道",
		"space":  "浩瀚的太空，有璀璨星河和神奇星球",
		"ocean":  "蔚蓝的海洋，有美丽珊瑚和海洋生物",
		"magic":  "奇幻的魔法世界，有魔法城堡和神奇法术",
	},
}

// getMapValue 获取映射值
func (s *TemplateService) getMapValue(key, mapName string) string {
	if m, ok := builtinMaps[mapName]; ok {
		if v, ok := m[key]; ok {
			return v
		}
	}
	return key
}

// RenderRequest 渲染请求
type RenderRequest struct {
	Provider    string                 `json:"provider"`     // 提供商名称
	Scene       string                 `json:"scene"`        // 场景
	FunctionKey string                 `json:"function_key"` // 功能点
	Variables   map[string]interface{} `json:"variables"`    // 变量值
}

// RenderResponse 渲染响应
type RenderResponse struct {
	Rendered string   `json:"rendered"`        // 渲染后的内容
	Errors   []string `json:"errors,omitempty"` // 错误信息
}

// Render 渲染模板
func (s *TemplateService) Render(ctx context.Context, req RenderRequest) (*RenderResponse, error) {
	// 获取模板
	tpl, err := s.GetTemplate(ctx, req.Provider, req.Scene, req.FunctionKey)
	if err != nil {
		return nil, fmt.Errorf("获取模板失败: %w", err)
	}

	// 渲染模板
	rendered, err := s.renderTemplate(tpl.Template, req.Variables)
	if err != nil {
		return &RenderResponse{
			Errors: []string{err.Error()},
		}, nil
	}

	return &RenderResponse{
		Rendered: rendered,
	}, nil
}

// RenderDirect 直接渲染模板内容（用于预览）
func (s *TemplateService) RenderDirect(ctx context.Context, templateContent string, variables map[string]interface{}) (*RenderResponse, error) {
	rendered, err := s.renderTemplate(templateContent, variables)
	if err != nil {
		return &RenderResponse{
			Errors: []string{err.Error()},
		}, nil
	}

	return &RenderResponse{
		Rendered: rendered,
	}, nil
}

// renderTemplate 渲染模板内容
func (s *TemplateService) renderTemplate(templateContent string, variables map[string]interface{}) (string, error) {
	// 解析模板
	tmpl, err := template.New("prompt").Funcs(s.funcMap).Parse(templateContent)
	if err != nil {
		return "", fmt.Errorf("模板解析失败: %w", err)
	}

	// 执行模板
	var buf bytes.Buffer
	if err := tmpl.Execute(&buf, variables); err != nil {
		return "", fmt.Errorf("模板执行失败: %w", err)
	}

	return buf.String(), nil
}

// GetTemplate 获取模板（带缓存和优先级查找）
func (s *TemplateService) GetTemplate(ctx context.Context, provider, scene, functionKey string) (*db.PromptTemplate, error) {
	// 1. 尝试从缓存获取
	cacheKey := fmt.Sprintf("prompt_tpl:%s:%s:%s", provider, scene, functionKey)
	if s.redis != nil {
		cached, err := s.redis.Get(ctx, cacheKey).Result()
		if err == nil && cached != "" {
			var tpl db.PromptTemplate
			if err := json.Unmarshal([]byte(cached), &tpl); err == nil {
				return &tpl, nil
			}
		}
	}

	// 2. 从数据库查找（优先查找指定提供商的模板）
	var tpl db.PromptTemplate
	err := s.db.Where("provider_name = ? AND scene = ? AND function_key = ? AND is_active = ?",
		provider, scene, functionKey, true).First(&tpl).Error

	if err != nil {
		// 3. 降级查找 default 模板
		err = s.db.Where("provider_name = ? AND scene = ? AND function_key = ? AND is_active = ?",
			"default", scene, functionKey, true).First(&tpl).Error
		if err != nil {
			return nil, fmt.Errorf("模板不存在: provider=%s, scene=%s, function=%s", provider, scene, functionKey)
		}
	}

	// 4. 写入缓存
	if s.redis != nil {
		if data, err := json.Marshal(tpl); err == nil {
			s.redis.Set(ctx, cacheKey, string(data), 5*time.Minute)
		}
	}

	return &tpl, nil
}

// ListTemplates 获取模板列表
func (s *TemplateService) ListTemplates(ctx context.Context, provider, scene, functionKey string) ([]db.PromptTemplate, error) {
	var templates []db.PromptTemplate
	query := s.db.Model(&db.PromptTemplate{})

	if provider != "" {
		query = query.Where("provider_name = ?", provider)
	}
	if scene != "" {
		query = query.Where("scene = ?", scene)
	}
	if functionKey != "" {
		query = query.Where("function_key = ?", functionKey)
	}

	if err := query.Order("provider_name, scene, function_key").Find(&templates).Error; err != nil {
		return nil, err
	}

	return templates, nil
}

// GetTemplateByID 根据 ID 获取模板
func (s *TemplateService) GetTemplateByID(ctx context.Context, id uint) (*db.PromptTemplate, error) {
	var tpl db.PromptTemplate
	if err := s.db.First(&tpl, id).Error; err != nil {
		return nil, err
	}
	return &tpl, nil
}

// CreateTemplate 创建模板
func (s *TemplateService) CreateTemplate(ctx context.Context, tpl *db.PromptTemplate, changedBy, changeNote string) error {
	tpl.Version = 1

	if err := s.db.Create(tpl).Error; err != nil {
		return err
	}

	// 保存初始版本
	s.saveVersion(tpl, changedBy, changeNote)

	return nil
}

// UpdateTemplate 更新模板
func (s *TemplateService) UpdateTemplate(ctx context.Context, tpl *db.PromptTemplate, changedBy, changeNote string) error {
	// 增加版本号
	tpl.Version++

	if err := s.db.Save(tpl).Error; err != nil {
		return err
	}

	// 保存历史版本
	s.saveVersion(tpl, changedBy, changeNote)

	// 清除缓存
	s.clearCache(ctx, tpl.ProviderName, tpl.Scene, tpl.FunctionKey)

	return nil
}

// DeleteTemplate 删除模板
func (s *TemplateService) DeleteTemplate(ctx context.Context, id uint) error {
	var tpl db.PromptTemplate
	if err := s.db.First(&tpl, id).Error; err != nil {
		return err
	}

	// 软删除
	if err := s.db.Delete(&tpl).Error; err != nil {
		return err
	}

	// 清除缓存
	s.clearCache(ctx, tpl.ProviderName, tpl.Scene, tpl.FunctionKey)

	return nil
}

// saveVersion 保存历史版本
func (s *TemplateService) saveVersion(tpl *db.PromptTemplate, changedBy, changeNote string) {
	version := db.PromptTemplateVersion{
		TemplateID: tpl.ID,
		Version:    tpl.Version,
		Template:   tpl.Template,
		Variables:  tpl.Variables,
		ChangedBy:  changedBy,
		ChangeNote: changeNote,
	}

	if err := s.db.Create(&version).Error; err != nil {
		log.Printf("保存模板版本失败: %v", err)
	}
}

// ListVersions 获取版本历史
func (s *TemplateService) ListVersions(ctx context.Context, templateID uint, limit int) ([]db.PromptTemplateVersion, error) {
	var versions []db.PromptTemplateVersion

	query := s.db.Where("template_id = ?", templateID).Order("version DESC")
	if limit > 0 {
		query = query.Limit(limit)
	}

	if err := query.Find(&versions).Error; err != nil {
		return nil, err
	}

	return versions, nil
}

// Rollback 回滚到指定版本
func (s *TemplateService) Rollback(ctx context.Context, templateID uint, version int, changedBy string) error {
	// 获取目标版本
	var targetVersion db.PromptTemplateVersion
	if err := s.db.Where("template_id = ? AND version = ?", templateID, version).First(&targetVersion).Error; err != nil {
		return fmt.Errorf("版本不存在: %w", err)
	}

	// 获取当前模板
	var tpl db.PromptTemplate
	if err := s.db.First(&tpl, templateID).Error; err != nil {
		return err
	}

	// 更新模板内容
	tpl.Template = targetVersion.Template
	tpl.Variables = targetVersion.Variables

	// 保存（会自动增加版本号）
	changeNote := fmt.Sprintf("回滚到版本 v%d", version)
	return s.UpdateTemplate(ctx, &tpl, changedBy, changeNote)
}

// clearCache 清除缓存
func (s *TemplateService) clearCache(ctx context.Context, provider, scene, functionKey string) {
	if s.redis == nil {
		return
	}

	// 清除指定提供商的缓存
	cacheKey := fmt.Sprintf("prompt_tpl:%s:%s:%s", provider, scene, functionKey)
	s.redis.Del(ctx, cacheKey)

	// 如果不是 default，也清除 default 的缓存（因为可能有 fallback）
	if provider != "default" {
		defaultKey := fmt.Sprintf("prompt_tpl:default:%s:%s", scene, functionKey)
		s.redis.Del(ctx, defaultKey)
	}
}

// GetBuiltinMaps 获取内置映射表（供前端使用）
func (s *TemplateService) GetBuiltinMaps() map[string]map[string]string {
	return builtinMaps
}

// ValidateTemplate 验证模板语法
func (s *TemplateService) ValidateTemplate(templateContent string) error {
	_, err := template.New("validate").Funcs(s.funcMap).Parse(templateContent)
	if err != nil {
		return fmt.Errorf("模板语法错误: %w", err)
	}
	return nil
}
