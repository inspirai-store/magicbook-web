package services

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestUserProfileKey(t *testing.T) {
	key := UserProfileKey(123)
	assert.Equal(t, "user:profile:123", key)
}

func TestUserStatsKey(t *testing.T) {
	key := UserStatsKey(456)
	assert.Equal(t, "user:stats:456", key)
}

func TestUserFavoritesKey(t *testing.T) {
	key := UserFavoritesKey(789)
	assert.Equal(t, "user:favorites:789", key)
}

func TestBookDetailKey(t *testing.T) {
	key := BookDetailKey(100)
	assert.Equal(t, "book:detail:100", key)
}

func TestBookListKey(t *testing.T) {
	key := BookListKey("abc123")
	assert.Equal(t, "book:list:abc123", key)
}

func TestBookTagsKey(t *testing.T) {
	key := BookTagsKey(200)
	assert.Equal(t, "book:tags:200", key)
}

func TestBookContentKey(t *testing.T) {
	key := BookContentKey(300)
	assert.Equal(t, "book:content:300", key)
}

func TestReadingProgressKey(t *testing.T) {
	key := ReadingProgressKey(1, 2)
	assert.Equal(t, "reading:progress:1:2", key)
}

func TestReadingHistoryKey(t *testing.T) {
	key := ReadingHistoryKey(10)
	assert.Equal(t, "reading:history:10", key)
}

func TestSearchResultKey(t *testing.T) {
	key := SearchResultKey("hash123")
	assert.Equal(t, "search:result:hash123", key)
}

func TestSessionKey(t *testing.T) {
	key := SessionKey("session-abc")
	assert.Equal(t, "session:session-abc", key)
}

func TestRateLimitKey(t *testing.T) {
	key := RateLimitKey("192.168.1.1")
	assert.Equal(t, "ratelimit:192.168.1.1", key)
}

func TestVerifyCodeKey(t *testing.T) {
	key := VerifyCodeKey("sms", "13800138000")
	assert.Equal(t, "verify:sms:13800138000", key)
}

func TestLoginAttemptKey(t *testing.T) {
	key := LoginAttemptKey("admin")
	assert.Equal(t, "login:attempt:admin", key)
}

func TestTaskStatusKey(t *testing.T) {
	key := TaskStatusKey(500)
	assert.Equal(t, "task:status:500", key)
}

func TestTaskProgressKey(t *testing.T) {
	key := TaskProgressKey(600)
	assert.Equal(t, "task:progress:600", key)
}

func TestCacheTTLConstants(t *testing.T) {
	assert.Equal(t, 60, CacheTTLShort)
	assert.Equal(t, 300, CacheTTLMedium)
	assert.Equal(t, 3600, CacheTTLLong)
	assert.Equal(t, 86400, CacheTTLDay)
	assert.Equal(t, 604800, CacheTTLWeek)
	assert.Equal(t, 86400*7, CacheTTLSession)
}
