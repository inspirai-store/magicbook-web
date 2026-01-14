package handlers

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/yuni-ai/magic-book/internal/config"
	"github.com/yuni-ai/magic-book/internal/db"
)

// createTestZipFile 创建测试用的 ZIP 文件
func createTestZipFile(t *testing.T, bookTitle string) *bytes.Buffer {
	buf := new(bytes.Buffer)
	w := zip.NewWriter(buf)

	// 创建 manifest.json
	manifest := fmt.Sprintf(`{
		"title": "%s",
		"child_name": "测试宝宝",
		"theme": "冒险",
		"art_style": "水彩",
		"description": "测试绘本描述",
		"age_range": "3-6",
		"page_count": 2,
		"tags": [
			{"name": "冒险", "category": "story_type"},
			{"name": "水彩", "category": "art_style"}
		]
	}`, bookTitle)

	f, err := w.Create("manifest.json")
	require.NoError(t, err)
	_, err = f.Write([]byte(manifest))
	require.NoError(t, err)

	// 创建页面文件
	for i := 1; i <= 2; i++ {
		// 文本
		textPath := fmt.Sprintf("pages/page_%d/text.json", i)
		f, err = w.Create(textPath)
		require.NoError(t, err)
		textContent := fmt.Sprintf(`{"text_cn": "第%d页内容", "text_en": "Page %d content"}`, i, i)
		_, err = f.Write([]byte(textContent))
		require.NoError(t, err)
	}

	err = w.Close()
	require.NoError(t, err)

	return buf
}

// TestE2E_ImportTask_FullFlow 端到端测试：完整导入流程
func TestE2E_ImportTask_FullFlow(t *testing.T) {
	if db.DB == nil {
		t.Skip("跳过：需要数据库连接")
	}
	if objectStore == nil {
		t.Skip("跳过：需要对象存储连接")
	}

	gin.SetMode(gin.TestMode)
	router := gin.New()

	cfg := &config.Config{
		MinIOBucket: "test-bucket",
	}

	// 设置路由
	router.POST("/api/admin/import-tasks", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		CreateImportTask(cfg)(c)
	})
	router.GET("/api/admin/import-tasks/:id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		GetImportTask()(c)
	})

	// 1. 创建 ZIP 文件
	zipData := createTestZipFile(t, "E2E测试绘本")

	// 2. 创建 multipart 请求
	body := &bytes.Buffer{}
	writer := multipart.NewWriter(body)
	part, err := writer.CreateFormFile("file", "test.zip")
	require.NoError(t, err)
	_, err = io.Copy(part, zipData)
	require.NoError(t, err)
	writer.Close()

	// 3. 发送创建任务请求
	req, _ := http.NewRequest("POST", "/api/admin/import-tasks", body)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	// 验证任务创建成功
	assert.Equal(t, http.StatusOK, w.Code)

	var task db.ImportTask
	err = json.Unmarshal(w.Body.Bytes(), &task)
	require.NoError(t, err)
	assert.Equal(t, db.ImportTaskStatusPending, task.Status)
	assert.Equal(t, "test.zip", task.ZipFilename)

	// 清理测试数据
	defer func() {
		db.DB.Delete(&task)
	}()

	t.Logf("创建任务成功: ID=%d, Status=%s", task.ID, task.Status)
}

// TestE2E_ImportTask_CancelFlow 端到端测试：取消任务流程
func TestE2E_ImportTask_CancelFlow(t *testing.T) {
	if db.DB == nil {
		t.Skip("跳过：需要数据库连接")
	}

	gin.SetMode(gin.TestMode)
	router := gin.New()

	// 设置路由
	router.POST("/api/admin/import-tasks/:id/cancel", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		CancelImportTask()(c)
	})
	router.GET("/api/admin/import-tasks/:id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		GetImportTask()(c)
	})

	// 1. 创建一个待处理的任务
	task := db.ImportTask{
		Status:      db.ImportTaskStatusPending,
		ZipFilename: "cancel-test.zip",
		ZipSize:     1024,
		CreatorID:   1,
	}
	err := db.DB.Create(&task).Error
	require.NoError(t, err)
	defer db.DB.Delete(&task)

	// 2. 取消任务
	req, _ := http.NewRequest("POST", fmt.Sprintf("/api/admin/import-tasks/%d/cancel", task.ID), nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	// 3. 验证任务状态
	req, _ = http.NewRequest("GET", fmt.Sprintf("/api/admin/import-tasks/%d", task.ID), nil)
	w = httptest.NewRecorder()
	router.ServeHTTP(w, req)

	var updatedTask db.ImportTask
	err = json.Unmarshal(w.Body.Bytes(), &updatedTask)
	require.NoError(t, err)
	assert.Equal(t, db.ImportTaskStatusCancelled, updatedTask.Status)

	t.Logf("取消任务成功: ID=%d, Status=%s", updatedTask.ID, updatedTask.Status)
}

// TestE2E_ImportTask_CleanupFlow 端到端测试：清理任务流程
func TestE2E_ImportTask_CleanupFlow(t *testing.T) {
	if db.DB == nil {
		t.Skip("跳过：需要数据库连接")
	}

	gin.SetMode(gin.TestMode)
	router := gin.New()

	cfg := &config.Config{
		MinIOBucket: "test-bucket",
	}

	// 设置路由
	router.POST("/api/admin/import-tasks/:id/cleanup", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		CleanupImportTask(cfg)(c)
	})

	// 1. 创建一个已取消的任务（可清理状态）
	task := db.ImportTask{
		Status:      db.ImportTaskStatusCancelled,
		ZipFilename: "cleanup-test.zip",
		ZipSize:     1024,
		CreatorID:   1,
	}
	err := db.DB.Create(&task).Error
	require.NoError(t, err)
	defer db.DB.Delete(&task)

	// 2. 清理任务
	req, _ := http.NewRequest("POST", fmt.Sprintf("/api/admin/import-tasks/%d/cleanup", task.ID), nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	// 3. 验证任务状态
	var updatedTask db.ImportTask
	db.DB.First(&updatedTask, task.ID)
	assert.Equal(t, db.ImportTaskStatusCleaned, updatedTask.Status)
	assert.NotNil(t, updatedTask.CleanedAt)

	t.Logf("清理任务成功: ID=%d, Status=%s", updatedTask.ID, updatedTask.Status)
}

// TestE2E_ImportTask_RetryFlow 端到端测试：重试失败子项流程
func TestE2E_ImportTask_RetryFlow(t *testing.T) {
	if db.DB == nil {
		t.Skip("跳过：需要数据库连接")
	}

	gin.SetMode(gin.TestMode)
	router := gin.New()

	// 设置路由
	router.POST("/api/admin/import-tasks/:id/items/:item_id/retry", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		RetryImportTaskItem()(c)
	})

	// 1. 创建任务和失败的子项
	task := db.ImportTask{
		Status:      db.ImportTaskStatusFailed,
		ZipFilename: "retry-test.zip",
		ZipSize:     1024,
		ZipTempKey:  "import-temp/retry-test.zip",
		CreatorID:   1,
		TotalItems:  1,
		FailedCount: 1,
	}
	err := db.DB.Create(&task).Error
	require.NoError(t, err)
	defer db.DB.Delete(&task)

	item := db.ImportTaskItem{
		ImportTaskID: task.ID,
		ItemIndex:    0,
		Status:       db.ImportTaskItemStatusFailed,
		BookFolder:   "test-book",
		BookTitle:    "测试绘本",
		ErrorMessage: "模拟错误",
	}
	err = db.DB.Create(&item).Error
	require.NoError(t, err)
	defer db.DB.Delete(&item)

	// 2. 重试子项
	req, _ := http.NewRequest("POST", fmt.Sprintf("/api/admin/import-tasks/%d/items/%d/retry", task.ID, item.ID), nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	// 3. 验证子项状态
	var updatedItem db.ImportTaskItem
	db.DB.First(&updatedItem, item.ID)
	assert.Equal(t, db.ImportTaskItemStatusPending, updatedItem.Status)
	assert.Empty(t, updatedItem.ErrorMessage)

	// 4. 验证任务状态也被更新
	var updatedTask db.ImportTask
	db.DB.First(&updatedTask, task.ID)
	assert.Equal(t, db.ImportTaskStatusRunning, updatedTask.Status)

	t.Logf("重试子项成功: TaskID=%d, ItemID=%d", task.ID, item.ID)
}

// TestE2E_ImportTask_MultipleBooks 端到端测试：多绘本导入
func TestE2E_ImportTask_MultipleBooks(t *testing.T) {
	if db.DB == nil {
		t.Skip("跳过：需要数据库连接")
	}

	// 创建任务模拟多绘本场景
	task := db.ImportTask{
		Status:      db.ImportTaskStatusCompleted,
		ZipFilename: "multi-books.zip",
		ZipSize:     10240,
		CreatorID:   1,
		TotalItems:  3,
		SuccessCount: 2,
		FailedCount: 1,
	}
	err := db.DB.Create(&task).Error
	require.NoError(t, err)
	defer db.DB.Delete(&task)

	// 创建子项
	items := []db.ImportTaskItem{
		{ImportTaskID: task.ID, ItemIndex: 0, Status: db.ImportTaskItemStatusCompleted, BookFolder: "book1", BookTitle: "绘本1"},
		{ImportTaskID: task.ID, ItemIndex: 1, Status: db.ImportTaskItemStatusCompleted, BookFolder: "book2", BookTitle: "绘本2"},
		{ImportTaskID: task.ID, ItemIndex: 2, Status: db.ImportTaskItemStatusFailed, BookFolder: "book3", BookTitle: "绘本3", ErrorMessage: "解析失败"},
	}
	for _, item := range items {
		err := db.DB.Create(&item).Error
		require.NoError(t, err)
		defer db.DB.Delete(&item)
	}

	// 验证统计
	gin.SetMode(gin.TestMode)
	router := gin.New()
	router.GET("/api/admin/import-tasks/:id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		GetImportTask()(c)
	})

	req, _ := http.NewRequest("GET", fmt.Sprintf("/api/admin/import-tasks/%d", task.ID), nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var result db.ImportTask
	err = json.Unmarshal(w.Body.Bytes(), &result)
	require.NoError(t, err)

	assert.Equal(t, 3, result.TotalItems)
	assert.Equal(t, 2, result.SuccessCount)
	assert.Equal(t, 1, result.FailedCount)
	assert.Len(t, result.Items, 3)

	t.Logf("多绘本导入验证成功: Total=%d, Success=%d, Failed=%d", result.TotalItems, result.SuccessCount, result.FailedCount)
}

// TestE2E_ImportTask_PollingStatus 测试轮询任务状态
func TestE2E_ImportTask_PollingStatus(t *testing.T) {
	if db.DB == nil {
		t.Skip("跳过：需要数据库连接")
	}

	gin.SetMode(gin.TestMode)
	router := gin.New()
	router.GET("/api/admin/import-tasks/:id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		GetImportTask()(c)
	})

	// 创建运行中的任务
	task := db.ImportTask{
		Status:       db.ImportTaskStatusRunning,
		Phase:        db.ImportTaskPhaseProcessing,
		ZipFilename:  "polling-test.zip",
		ZipSize:      1024,
		CreatorID:    1,
		TotalItems:   5,
		CurrentIndex: 2,
		SuccessCount: 2,
	}
	err := db.DB.Create(&task).Error
	require.NoError(t, err)
	defer db.DB.Delete(&task)

	// 模拟轮询
	for i := 0; i < 3; i++ {
		req, _ := http.NewRequest("GET", fmt.Sprintf("/api/admin/import-tasks/%d", task.ID), nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		assert.Equal(t, http.StatusOK, w.Code)

		var result db.ImportTask
		json.Unmarshal(w.Body.Bytes(), &result)
		t.Logf("轮询 %d: Status=%s, Phase=%s, Progress=%d/%d", i+1, result.Status, result.Phase, result.CurrentIndex, result.TotalItems)

		time.Sleep(100 * time.Millisecond)
	}
}
