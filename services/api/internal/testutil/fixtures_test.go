package testutil

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestTestUser(t *testing.T) {
	user := TestUser()
	assert.NotNil(t, user)
	assert.Equal(t, uint(1), user.ID)
	assert.Equal(t, "test_admin", user.Username)
	assert.Equal(t, "admin", user.Role)
}

func TestTestCUser(t *testing.T) {
	user := TestCUser()
	assert.NotNil(t, user)
	assert.Equal(t, uint(1), user.ID)
	assert.Equal(t, "test_open_id_123456", user.OpenID)
	assert.Equal(t, "wechat_mini", user.Platform)
}

func TestTestCUserWithID(t *testing.T) {
	user := TestCUserWithID(100, "custom_open_id")
	assert.Equal(t, uint(100), user.ID)
	assert.Equal(t, "custom_open_id", user.OpenID)
}

func TestTestBook(t *testing.T) {
	book := TestBook()
	assert.NotNil(t, book)
	assert.Equal(t, uint(1), book.ID)
	assert.Equal(t, "published", book.Status)
	assert.NotNil(t, book.PublishedAt)
}

func TestTestBookWithID(t *testing.T) {
	book := TestBookWithID(42, "自定义绘本")
	assert.Equal(t, uint(42), book.ID)
	assert.Equal(t, "自定义绘本", book.Title)
}

func TestTestBookDraft(t *testing.T) {
	book := TestBookDraft()
	assert.Equal(t, "draft", book.Status)
	assert.Nil(t, book.PublishedAt)
}

func TestTestFavorite(t *testing.T) {
	fav := TestFavorite()
	assert.NotNil(t, fav)
	assert.Equal(t, uint(1), fav.UserID)
	assert.Equal(t, uint(1), fav.BookID)
}

func TestTestFavoriteWithIDs(t *testing.T) {
	fav := TestFavoriteWithIDs(10, 20)
	assert.Equal(t, uint(10), fav.UserID)
	assert.Equal(t, uint(20), fav.BookID)
}

func TestTestTag(t *testing.T) {
	tag := TestTag()
	assert.NotNil(t, tag)
	assert.Equal(t, "冒险", tag.Name)
	assert.Equal(t, "story_type", tag.Category)
}

func TestTestTagWithName(t *testing.T) {
	tag := TestTagWithName("友谊", "theme")
	assert.Equal(t, "友谊", tag.Name)
	assert.Equal(t, "theme", tag.Category)
}

func TestTestCharacterProfile(t *testing.T) {
	profile := TestCharacterProfile()
	assert.NotNil(t, profile)
	assert.Equal(t, "小兔子", profile.Name)
	assert.Equal(t, uint(1), profile.CreatorID)
}

func TestTestGenerationTask(t *testing.T) {
	task := TestGenerationTask()
	assert.NotNil(t, task)
	assert.Equal(t, uint(1), task.CreatorID)
}

func TestTestAIProvider(t *testing.T) {
	provider := TestAIProvider()
	assert.NotNil(t, provider)
	assert.Equal(t, "gemini", provider.Name)
	assert.True(t, provider.IsEnabled)
}

func TestTestFeedback(t *testing.T) {
	feedback := TestFeedback()
	assert.NotNil(t, feedback)
	assert.Equal(t, uint(1), feedback.UserID)
	assert.Equal(t, uint(1), feedback.BookID)
	assert.True(t, feedback.IsLiked)
	assert.Contains(t, feedback.Tags, "有趣")
}

func TestTestFeedbackWithIDs(t *testing.T) {
	feedback := TestFeedbackWithIDs(10, 20)
	assert.Equal(t, uint(10), feedback.UserID)
	assert.Equal(t, uint(20), feedback.BookID)
}

func TestTestReadingRecord(t *testing.T) {
	record := TestReadingRecord()
	assert.NotNil(t, record)
	assert.Equal(t, uint(1), record.UserID)
	assert.Equal(t, 5, record.LastPage)
	assert.Equal(t, 12, record.TotalPages)
	assert.False(t, record.Completed)
}

func TestTestReadingRecordWithIDs(t *testing.T) {
	record := TestReadingRecordWithIDs(10, 20)
	assert.Equal(t, uint(10), record.UserID)
	assert.Equal(t, uint(20), record.BookID)
}

func TestTestSearchLog(t *testing.T) {
	log := TestSearchLog()
	assert.NotNil(t, log)
	assert.Equal(t, "小兔子", log.Keyword)
	assert.Equal(t, 5, log.ResultCount)
}

func TestTestSearchLogWithKeyword(t *testing.T) {
	log := TestSearchLogWithKeyword("森林冒险")
	assert.Equal(t, "森林冒险", log.Keyword)
}
