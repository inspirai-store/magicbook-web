package db

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

// ================== Phase 1: 数据模型扩展测试 ==================

// TestFeedback_Fields 测试 Feedback 模型字段
func TestFeedback_Fields(t *testing.T) {
	now := time.Now()
	feedback := Feedback{
		ID:        1,
		UserID:    100,
		BookID:    200,
		IsLiked:   true,
		Tags:      "有趣,好看,推荐",
		Comment:   "非常棒的绘本！",
		CreatedAt: now,
		UpdatedAt: now,
	}

	assert.Equal(t, uint(1), feedback.ID)
	assert.Equal(t, uint(100), feedback.UserID)
	assert.Equal(t, uint(200), feedback.BookID)
	assert.True(t, feedback.IsLiked)
	assert.Equal(t, "有趣,好看,推荐", feedback.Tags)
	assert.Equal(t, "非常棒的绘本！", feedback.Comment)
	assert.Equal(t, now, feedback.CreatedAt)
	assert.Equal(t, now, feedback.UpdatedAt)
}

// TestFeedback_TableName 测试 Feedback 表名
func TestFeedback_TableName(t *testing.T) {
	feedback := Feedback{}
	assert.Equal(t, "feedbacks", feedback.TableName())
}

// TestReadingRecord_Fields 测试 ReadingRecord 模型字段
func TestReadingRecord_Fields(t *testing.T) {
	now := time.Now()
	record := ReadingRecord{
		ID:            1,
		UserID:        100,
		BookID:        200,
		LastPage:      5,
		TotalPages:    12,
		Completed:     false,
		ReadCount:     3,
		TotalDuration: 1800, // 30 分钟
		LastReadAt:    now,
		CreatedAt:     now,
		UpdatedAt:     now,
	}

	assert.Equal(t, uint(1), record.ID)
	assert.Equal(t, uint(100), record.UserID)
	assert.Equal(t, uint(200), record.BookID)
	assert.Equal(t, 5, record.LastPage)
	assert.Equal(t, 12, record.TotalPages)
	assert.False(t, record.Completed)
	assert.Equal(t, 3, record.ReadCount)
	assert.Equal(t, int64(1800), record.TotalDuration)
	assert.Equal(t, now, record.LastReadAt)
}

// TestReadingRecord_TableName 测试 ReadingRecord 表名
func TestReadingRecord_TableName(t *testing.T) {
	record := ReadingRecord{}
	assert.Equal(t, "reading_records", record.TableName())
}

// TestSearchLog_Fields 测试 SearchLog 模型字段
func TestSearchLog_Fields(t *testing.T) {
	now := time.Now()
	log := SearchLog{
		ID:          1,
		UserID:      100,
		Keyword:     "小兔子",
		ResultCount: 5,
		Platform:    "wechat_mini",
		CreatedAt:   now,
	}

	assert.Equal(t, uint(1), log.ID)
	assert.Equal(t, uint(100), log.UserID)
	assert.Equal(t, "小兔子", log.Keyword)
	assert.Equal(t, 5, log.ResultCount)
	assert.Equal(t, "wechat_mini", log.Platform)
	assert.Equal(t, now, log.CreatedAt)
}

// TestSearchLog_TableName 测试 SearchLog 表名
func TestSearchLog_TableName(t *testing.T) {
	log := SearchLog{}
	assert.Equal(t, "search_logs", log.TableName())
}

// TestCUser_StatsField 测试 CUser 的 Stats 字段
func TestCUser_StatsField(t *testing.T) {
	user := CUser{
		ID:       1,
		OpenID:   "test_open_id",
		Platform: "wechat_mini",
		Stats:    `{"total_favorites": 10, "total_readings": 5}`,
	}

	assert.Equal(t, `{"total_favorites": 10, "total_readings": 5}`, user.Stats)
}
