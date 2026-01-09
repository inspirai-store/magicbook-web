package services

import "fmt"

// 缓存 Key 前缀常量
const (
	// 用户相关
	CacheKeyUserProfile   = "user:profile:%d"   // 用户资料缓存，参数：userID
	CacheKeyUserStats     = "user:stats:%d"     // 用户统计信息，参数：userID
	CacheKeyUserFavorites = "user:favorites:%d" // 用户收藏列表，参数：userID

	// 绘本相关
	CacheKeyBookDetail   = "book:detail:%d"   // 绘本详情缓存，参数：bookID
	CacheKeyBookList     = "book:list:%s"     // 绘本列表缓存，参数：查询参数哈希
	CacheKeyBookPopular  = "book:popular"     // 热门绘本列表
	CacheKeyBookFeatured = "book:featured"    // 精选绘本列表
	CacheKeyBookTags     = "book:tags:%d"     // 绘本标签，参数：bookID
	CacheKeyBookContent  = "book:content:%d"  // 绘本内容 JSON，参数：bookID

	// 阅读相关
	CacheKeyReadingProgress = "reading:progress:%d:%d" // 阅读进度，参数：userID, bookID
	CacheKeyReadingHistory  = "reading:history:%d"     // 阅读历史，参数：userID

	// 搜索相关
	CacheKeySearchResult = "search:result:%s" // 搜索结果缓存，参数：查询参数哈希
	CacheKeyHotKeywords  = "search:hot"       // 热门搜索词

	// 配置相关
	CacheKeyClientConfig = "config:client" // 客户端配置

	// 会话相关
	CacheKeySession     = "session:%s"     // 用户会话，参数：sessionID
	CacheKeyRateLimit   = "ratelimit:%s"   // 速率限制，参数：标识符
	CacheKeyVerifyCode  = "verify:%s:%s"   // 验证码，参数：类型、手机号/邮箱
	CacheKeyLoginAttempt = "login:attempt:%s" // 登录尝试次数，参数：IP或用户名

	// 任务相关
	CacheKeyTaskStatus   = "task:status:%d"   // 生成任务状态，参数：taskID
	CacheKeyTaskProgress = "task:progress:%d" // 生成任务进度，参数：taskID
)

// 缓存过期时间常量
const (
	CacheTTLShort   = 60        // 1 分钟
	CacheTTLMedium  = 300       // 5 分钟
	CacheTTLLong    = 3600      // 1 小时
	CacheTTLDay     = 86400     // 1 天
	CacheTTLWeek    = 604800    // 1 周
	CacheTTLSession = 86400 * 7 // 7 天（会话）
)

// Key 生成辅助函数

// UserProfileKey 生成用户资料缓存 Key
func UserProfileKey(userID uint) string {
	return fmt.Sprintf(CacheKeyUserProfile, userID)
}

// UserStatsKey 生成用户统计缓存 Key
func UserStatsKey(userID uint) string {
	return fmt.Sprintf(CacheKeyUserStats, userID)
}

// UserFavoritesKey 生成用户收藏缓存 Key
func UserFavoritesKey(userID uint) string {
	return fmt.Sprintf(CacheKeyUserFavorites, userID)
}

// BookDetailKey 生成绘本详情缓存 Key
func BookDetailKey(bookID uint) string {
	return fmt.Sprintf(CacheKeyBookDetail, bookID)
}

// BookListKey 生成绘本列表缓存 Key
func BookListKey(queryHash string) string {
	return fmt.Sprintf(CacheKeyBookList, queryHash)
}

// BookTagsKey 生成绘本标签缓存 Key
func BookTagsKey(bookID uint) string {
	return fmt.Sprintf(CacheKeyBookTags, bookID)
}

// BookContentKey 生成绘本内容缓存 Key
func BookContentKey(bookID uint) string {
	return fmt.Sprintf(CacheKeyBookContent, bookID)
}

// ReadingProgressKey 生成阅读进度缓存 Key
func ReadingProgressKey(userID, bookID uint) string {
	return fmt.Sprintf(CacheKeyReadingProgress, userID, bookID)
}

// ReadingHistoryKey 生成阅读历史缓存 Key
func ReadingHistoryKey(userID uint) string {
	return fmt.Sprintf(CacheKeyReadingHistory, userID)
}

// SearchResultKey 生成搜索结果缓存 Key
func SearchResultKey(queryHash string) string {
	return fmt.Sprintf(CacheKeySearchResult, queryHash)
}

// SessionKey 生成会话缓存 Key
func SessionKey(sessionID string) string {
	return fmt.Sprintf(CacheKeySession, sessionID)
}

// RateLimitKey 生成速率限制缓存 Key
func RateLimitKey(identifier string) string {
	return fmt.Sprintf(CacheKeyRateLimit, identifier)
}

// VerifyCodeKey 生成验证码缓存 Key
func VerifyCodeKey(codeType, target string) string {
	return fmt.Sprintf(CacheKeyVerifyCode, codeType, target)
}

// LoginAttemptKey 生成登录尝试缓存 Key
func LoginAttemptKey(identifier string) string {
	return fmt.Sprintf(CacheKeyLoginAttempt, identifier)
}

// TaskStatusKey 生成任务状态缓存 Key
func TaskStatusKey(taskID uint) string {
	return fmt.Sprintf(CacheKeyTaskStatus, taskID)
}

// TaskProgressKey 生成任务进度缓存 Key
func TaskProgressKey(taskID uint) string {
	return fmt.Sprintf(CacheKeyTaskProgress, taskID)
}
