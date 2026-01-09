package handlers

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yuni-ai/magic-book/internal/services"
)

// ISearchCacheService 搜索缓存服务接口
type ISearchCacheService interface {
	Get(ctx context.Context, key string, dest interface{}) error
	Set(ctx context.Context, key string, value interface{}, ttl time.Duration) error
	Delete(ctx context.Context, keys ...string) error
}

// ISearchLogRepository 搜索日志仓库接口
type ISearchLogRepository interface {
	GetHotKeywords(ctx context.Context, limit int, days int) ([]string, error)
	Create(ctx context.Context, userID *uint, keyword string, resultCount int, platform string) error
}

// SearchHandler 搜索 Handler
type SearchHandler struct {
	cache ISearchCacheService
	repo  ISearchLogRepository
}

// NewSearchHandler 创建 SearchHandler 实例
func NewSearchHandler(cache ISearchCacheService, repo ISearchLogRepository) *SearchHandler {
	return &SearchHandler{
		cache: cache,
		repo:  repo,
	}
}

// GetHotKeywords 获取热门搜索关键词
func (h *SearchHandler) GetHotKeywords(c *gin.Context) {
	ctx := c.Request.Context()

	// 解析 limit 参数（可选，默认 10）
	limitStr := c.DefaultQuery("limit", "10")
	limit, _ := strconv.Atoi(limitStr)
	if limit <= 0 || limit > 20 {
		limit = 10
	}

	// 优先从缓存获取
	var keywords []string
	err := h.cache.Get(ctx, services.CacheKeyHotKeywords, &keywords)
	if err == nil && len(keywords) > 0 {
		// 缓存命中，根据 limit 裁剪
		if len(keywords) > limit {
			keywords = keywords[:limit]
		}
		c.JSON(http.StatusOK, gin.H{"keywords": keywords})
		return
	}

	// 缓存未命中，从数据库查询
	if errors.Is(err, services.ErrCacheMiss) || err != nil {
		keywords, err = h.repo.GetHotKeywords(ctx, 10, 7) // 最近 7 天的热门搜索
		if err != nil {
			// 数据库查询失败，降级返回空数组
			c.JSON(http.StatusOK, gin.H{"keywords": []string{}})
			return
		}

		// 缓存结果（1 小时）
		if len(keywords) > 0 {
			_ = h.cache.Set(ctx, services.CacheKeyHotKeywords, keywords, time.Hour)
		}
	}

	// 根据 limit 裁剪
	if len(keywords) > limit {
		keywords = keywords[:limit]
	}

	c.JSON(http.StatusOK, gin.H{"keywords": keywords})
}
