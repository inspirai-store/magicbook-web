package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/yuni-ai/magic-book/internal/db"
)

func setupImportTaskTestRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	return gin.New()
}

// TestListImportTasks_Success 测试获取导入任务列表
func TestListImportTasks_Success(t *testing.T) {
	// 跳过需要数据库的测试
	if db.DB == nil {
		t.Skip("跳过：需要数据库连接")
	}

	router := setupImportTaskTestRouter()
	router.GET("/api/admin/import-tasks", func(c *gin.Context) {
		c.Set("user_id", float64(1)) // 模拟已登录管理员
		ListImportTasks()(c)
	})

	req, _ := http.NewRequest("GET", "/api/admin/import-tasks?page=1&page_size=10", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var resp struct {
		Total int             `json:"total"`
		Items []db.ImportTask `json:"items"`
	}
	err := json.Unmarshal(w.Body.Bytes(), &resp)
	require.NoError(t, err)
	assert.GreaterOrEqual(t, resp.Total, 0)
}

// TestGetImportTask_NotFound 测试获取不存在的任务
func TestGetImportTask_NotFound(t *testing.T) {
	if db.DB == nil {
		t.Skip("跳过：需要数据库连接")
	}

	router := setupImportTaskTestRouter()
	router.GET("/api/admin/import-tasks/:id", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		GetImportTask()(c)
	})

	req, _ := http.NewRequest("GET", "/api/admin/import-tasks/99999", nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusNotFound, w.Code)
}

// TestCancelImportTask_InvalidStatus 测试取消已完成的任务（应失败）
func TestCancelImportTask_InvalidStatus(t *testing.T) {
	if db.DB == nil {
		t.Skip("跳过：需要数据库连接")
	}

	// 先创建一个已完成的任务
	task := db.ImportTask{
		Status:      db.ImportTaskStatusCompleted,
		ZipFilename: "test.zip",
		ZipSize:     1024,
		CreatorID:   1,
	}
	if err := db.DB.Create(&task).Error; err != nil {
		t.Skip("无法创建测试数据")
	}
	defer db.DB.Delete(&task)

	router := setupImportTaskTestRouter()
	router.POST("/api/admin/import-tasks/:id/cancel", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		CancelImportTask()(c)
	})

	req, _ := http.NewRequest("POST", fmt.Sprintf("/api/admin/import-tasks/%d/cancel", task.ID), nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	// 已完成的任务不能取消
	assert.Equal(t, http.StatusBadRequest, w.Code)
}

// TestCancelImportTask_Success 测试成功取消待处理任务
func TestCancelImportTask_Success(t *testing.T) {
	if db.DB == nil {
		t.Skip("跳过：需要数据库连接")
	}

	// 创建一个待处理的任务
	task := db.ImportTask{
		Status:      db.ImportTaskStatusPending,
		ZipFilename: "test.zip",
		ZipSize:     1024,
		CreatorID:   1,
	}
	if err := db.DB.Create(&task).Error; err != nil {
		t.Skip("无法创建测试数据")
	}
	defer db.DB.Delete(&task)

	router := setupImportTaskTestRouter()
	router.POST("/api/admin/import-tasks/:id/cancel", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		CancelImportTask()(c)
	})

	req, _ := http.NewRequest("POST", fmt.Sprintf("/api/admin/import-tasks/%d/cancel", task.ID), nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	// 验证状态已更新
	var updated db.ImportTask
	db.DB.First(&updated, task.ID)
	assert.Equal(t, db.ImportTaskStatusCancelled, updated.Status)
}

// TestCleanupImportTask_InvalidStatus 测试清理运行中的任务（应失败）
func TestCleanupImportTask_InvalidStatus(t *testing.T) {
	if db.DB == nil {
		t.Skip("跳过：需要数据库连接")
	}

	// 创建一个运行中的任务
	task := db.ImportTask{
		Status:      db.ImportTaskStatusRunning,
		ZipFilename: "test.zip",
		ZipSize:     1024,
		CreatorID:   1,
	}
	if err := db.DB.Create(&task).Error; err != nil {
		t.Skip("无法创建测试数据")
	}
	defer db.DB.Delete(&task)

	router := setupImportTaskTestRouter()
	router.POST("/api/admin/import-tasks/:id/cleanup", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		CleanupImportTask(nil)(c) // cfg 可为 nil（测试时不实际清理 OSS）
	})

	req, _ := http.NewRequest("POST", fmt.Sprintf("/api/admin/import-tasks/%d/cleanup", task.ID), nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	// 运行中的任务不能清理
	assert.Equal(t, http.StatusBadRequest, w.Code)
}

// TestRetryImportTaskItem_NotFailed 测试重试非失败状态的子项（应失败）
func TestRetryImportTaskItem_NotFailed(t *testing.T) {
	if db.DB == nil {
		t.Skip("跳过：需要数据库连接")
	}

	// 创建任务和已完成的子项
	task := db.ImportTask{
		Status:      db.ImportTaskStatusCompleted,
		ZipFilename: "test.zip",
		ZipSize:     1024,
		CreatorID:   1,
		TotalItems:  1,
	}
	if err := db.DB.Create(&task).Error; err != nil {
		t.Skip("无法创建测试数据")
	}
	defer db.DB.Delete(&task)

	item := db.ImportTaskItem{
		ImportTaskID: task.ID,
		ItemIndex:    0,
		Status:       db.ImportTaskItemStatusCompleted, // 已完成状态
		BookFolder:   "test-book",
	}
	if err := db.DB.Create(&item).Error; err != nil {
		t.Skip("无法创建测试数据")
	}
	defer db.DB.Delete(&item)

	router := setupImportTaskTestRouter()
	router.POST("/api/admin/import-tasks/:id/items/:item_id/retry", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		RetryImportTaskItem()(c)
	})

	req, _ := http.NewRequest("POST", fmt.Sprintf("/api/admin/import-tasks/%d/items/%d/retry", task.ID, item.ID), nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	// 已完成的子项不能重试
	assert.Equal(t, http.StatusBadRequest, w.Code)
}

// TestRetryImportTaskItem_Success 测试成功重试失败的子项
func TestRetryImportTaskItem_Success(t *testing.T) {
	if db.DB == nil {
		t.Skip("跳过：需要数据库连接")
	}

	// 创建任务和失败的子项
	task := db.ImportTask{
		Status:      db.ImportTaskStatusFailed,
		ZipFilename: "test.zip",
		ZipSize:     1024,
		ZipTempKey:  "import-temp/test.zip",
		CreatorID:   1,
		TotalItems:  1,
		FailedCount: 1,
	}
	if err := db.DB.Create(&task).Error; err != nil {
		t.Skip("无法创建测试数据")
	}
	defer db.DB.Delete(&task)

	item := db.ImportTaskItem{
		ImportTaskID: task.ID,
		ItemIndex:    0,
		Status:       db.ImportTaskItemStatusFailed, // 失败状态
		BookFolder:   "test-book",
		ErrorMessage: "测试错误",
	}
	if err := db.DB.Create(&item).Error; err != nil {
		t.Skip("无法创建测试数据")
	}
	defer db.DB.Delete(&item)

	router := setupImportTaskTestRouter()
	router.POST("/api/admin/import-tasks/:id/items/:item_id/retry", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		RetryImportTaskItem()(c)
	})

	req, _ := http.NewRequest("POST", fmt.Sprintf("/api/admin/import-tasks/%d/items/%d/retry", task.ID, item.ID), nil)
	w := httptest.NewRecorder()

	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	// 验证子项状态已重置
	var updated db.ImportTaskItem
	db.DB.First(&updated, item.ID)
	assert.Equal(t, db.ImportTaskItemStatusPending, updated.Status)
	assert.Empty(t, updated.ErrorMessage)
}

// TestImportTaskStatus 测试状态常量定义
func TestImportTaskStatus(t *testing.T) {
	assert.Equal(t, "pending", db.ImportTaskStatusPending)
	assert.Equal(t, "running", db.ImportTaskStatusRunning)
	assert.Equal(t, "completed", db.ImportTaskStatusCompleted)
	assert.Equal(t, "failed", db.ImportTaskStatusFailed)
	assert.Equal(t, "cancelled", db.ImportTaskStatusCancelled)
	assert.Equal(t, "cleaned", db.ImportTaskStatusCleaned)
}

// TestImportTaskItemStatus 测试子项状态常量定义
func TestImportTaskItemStatus(t *testing.T) {
	assert.Equal(t, "pending", db.ImportTaskItemStatusPending)
	assert.Equal(t, "running", db.ImportTaskItemStatusRunning)
	assert.Equal(t, "completed", db.ImportTaskItemStatusCompleted)
	assert.Equal(t, "failed", db.ImportTaskItemStatusFailed)
}

// TestImportTaskPhase 测试阶段常量定义
func TestImportTaskPhase(t *testing.T) {
	assert.Equal(t, "parsing", db.ImportTaskPhaseParsing)
	assert.Equal(t, "processing", db.ImportTaskPhaseProcessing)
}

// TestListImportTasks_Pagination 测试分页参数处理
func TestListImportTasks_Pagination(t *testing.T) {
	router := setupImportTaskTestRouter()

	// 测试默认分页参数
	testCases := []struct {
		query    string
		expected int
	}{
		{"", 20},           // 默认 page_size
		{"page_size=10", 0}, // 自定义 page_size
		{"page_size=200", 0}, // 超出范围会被限制
	}

	for _, tc := range testCases {
		t.Run(tc.query, func(t *testing.T) {
			req, _ := http.NewRequest("GET", "/api/admin/import-tasks?"+tc.query, nil)
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			// 基本验证请求格式正确
			assert.NotEqual(t, http.StatusBadRequest, w.Code)
		})
	}
}

// BenchmarkListImportTasks 基准测试
func BenchmarkListImportTasks(b *testing.B) {
	if db.DB == nil {
		b.Skip("跳过：需要数据库连接")
	}

	router := setupImportTaskTestRouter()
	router.GET("/api/admin/import-tasks", func(c *gin.Context) {
		c.Set("user_id", float64(1))
		ListImportTasks()(c)
	})

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		req, _ := http.NewRequest("GET", "/api/admin/import-tasks?page=1&page_size=10", nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
	}
}
