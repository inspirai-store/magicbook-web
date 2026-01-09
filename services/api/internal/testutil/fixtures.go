// Package testutil 提供测试工具函数
package testutil

import (
	"time"

	"github.com/yuni-ai/magic-book/internal/db"
)

// TestUser 返回测试用管理员用户数据
func TestUser() *db.User {
	return &db.User{
		ID:        1,
		Username:  "test_admin",
		Password:  "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZRGdjGj/n3pEsO/7xgMk5EHvDvPGu", // password: "password"
		Role:      "admin",
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
}

// TestCUser 返回测试用 C 端用户数据
func TestCUser() *db.CUser {
	return &db.CUser{
		ID:        1,
		OpenID:    "test_open_id_123456",
		UnionID:   "test_union_id_123456",
		Platform:  "wechat_mini",
		Nickname:  "测试用户",
		AvatarURL: "https://example.com/avatar.jpg",
		Phone:     "13800138000",
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
}

// TestCUserWithID 返回指定 ID 的测试用 C 端用户数据
func TestCUserWithID(id uint, openID string) *db.CUser {
	user := TestCUser()
	user.ID = id
	user.OpenID = openID
	return user
}

// TestBook 返回测试用绘本数据
func TestBook() *db.Book {
	now := time.Now()
	return &db.Book{
		ID:          1,
		Title:       "测试绘本 - 小兔子的森林冒险",
		ChildName:   "小明",
		Theme:       "冒险",
		ArtStyle:    "水彩画风",
		PageCount:   12,
		CoverURL:    "https://example.com/cover.jpg",
		ContentKey:  "books/1/content.json",
		Description: "一个关于勇气和友谊的故事",
		AgeRange:    "3-6",
		Status:      "published",
		CreatorID:   1,
		CreatedAt:   now,
		UpdatedAt:   now,
		PublishedAt: &now,
	}
}

// TestBookWithID 返回指定 ID 的测试用绘本数据
func TestBookWithID(id uint, title string) *db.Book {
	book := TestBook()
	book.ID = id
	book.Title = title
	return book
}

// TestBookDraft 返回测试用草稿绘本数据
func TestBookDraft() *db.Book {
	book := TestBook()
	book.Status = "draft"
	book.PublishedAt = nil
	return book
}

// TestFavorite 返回测试用收藏数据
func TestFavorite() *db.Favorite {
	return &db.Favorite{
		ID:        1,
		UserID:    1,
		BookID:    1,
		CreatedAt: time.Now(),
	}
}

// TestFavoriteWithIDs 返回指定用户和绘本 ID 的收藏数据
func TestFavoriteWithIDs(userID, bookID uint) *db.Favorite {
	return &db.Favorite{
		UserID:    userID,
		BookID:    bookID,
		CreatedAt: time.Now(),
	}
}

// TestTag 返回测试用标签数据
func TestTag() *db.Tag {
	return &db.Tag{
		ID:        1,
		Name:      "冒险",
		Category:  "story_type",
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
}

// TestTagWithName 返回指定名称的测试用标签数据
func TestTagWithName(name, category string) *db.Tag {
	return &db.Tag{
		Name:      name,
		Category:  category,
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
}

// TestCharacterProfile 返回测试用角色形象数据
func TestCharacterProfile() *db.CharacterProfile {
	return &db.CharacterProfile{
		ID:          1,
		Name:        "小兔子",
		Description: "一只勇敢的小白兔，喜欢冒险",
		ImageURL:    "https://example.com/character.jpg",
		ImageKey:    "characters/1/image.jpg",
		Traits:      `{"color": "white", "size": "small"}`,
		ArtStyle:    "水彩画风",
		CreatorID:   1,
		IsPublic:    false,
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}
}

// TestGenerationTask 返回测试用生成任务数据
func TestGenerationTask() *db.GenerationTask {
	return &db.GenerationTask{
		ID:             1,
		Status:         db.TaskStatusPending,
		CurrentStep:    "",
		CurrentPage:    0,
		TotalPages:     0,
		RequestPayload: `{"theme": "冒险", "childName": "小明"}`,
		CreatorID:      1,
		CreatedAt:      time.Now(),
		UpdatedAt:      time.Now(),
	}
}

// TestAIProvider 返回测试用 AI 提供商数据
func TestAIProvider() *db.AIProvider {
	return &db.AIProvider{
		ID:          1,
		Name:        "gemini",
		DisplayName: "Google Gemini",
		APIKey:      "test_api_key_123",
		IsEnabled:   true,
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}
}

// TestFeedback 返回测试用反馈数据
func TestFeedback() *db.Feedback {
	return &db.Feedback{
		ID:        1,
		UserID:    1,
		BookID:    1,
		IsLiked:   true,
		Tags:      "有趣,推荐",
		Comment:   "非常棒的绘本！",
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
}

// TestFeedbackWithIDs 返回指定用户和绘本 ID 的反馈数据
func TestFeedbackWithIDs(userID, bookID uint) *db.Feedback {
	feedback := TestFeedback()
	feedback.UserID = userID
	feedback.BookID = bookID
	return feedback
}

// TestReadingRecord 返回测试用阅读记录数据
func TestReadingRecord() *db.ReadingRecord {
	now := time.Now()
	return &db.ReadingRecord{
		ID:            1,
		UserID:        1,
		BookID:        1,
		LastPage:      5,
		TotalPages:    12,
		Completed:     false,
		ReadCount:     3,
		TotalDuration: 1800,
		LastReadAt:    now,
		CreatedAt:     now,
		UpdatedAt:     now,
	}
}

// TestReadingRecordWithIDs 返回指定用户和绘本 ID 的阅读记录
func TestReadingRecordWithIDs(userID, bookID uint) *db.ReadingRecord {
	record := TestReadingRecord()
	record.UserID = userID
	record.BookID = bookID
	return record
}

// TestSearchLog 返回测试用搜索日志数据
func TestSearchLog() *db.SearchLog {
	return &db.SearchLog{
		ID:          1,
		UserID:      1,
		Keyword:     "小兔子",
		ResultCount: 5,
		Platform:    "wechat_mini",
		CreatedAt:   time.Now(),
	}
}

// TestSearchLogWithKeyword 返回指定关键词的搜索日志
func TestSearchLogWithKeyword(keyword string) *db.SearchLog {
	log := TestSearchLog()
	log.Keyword = keyword
	return log
}
