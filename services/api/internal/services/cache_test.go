package services

import (
	"context"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// setupTestRedis 创建测试用 Redis 客户端
func setupTestRedis(t *testing.T) (*redis.Client, func()) {
	mr, err := miniredis.Run()
	require.NoError(t, err)

	client := redis.NewClient(&redis.Options{
		Addr: mr.Addr(),
	})

	cleanup := func() {
		client.Close()
		mr.Close()
	}

	return client, cleanup
}

func TestCacheService_Set_Success(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	err := svc.Set(ctx, "test_key", "test_value", time.Minute)
	assert.NoError(t, err)

	// 验证值已设置
	val, err := client.Get(ctx, "test_key").Result()
	assert.NoError(t, err)
	assert.Equal(t, `"test_value"`, val) // JSON 编码
}

func TestCacheService_Set_Struct(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	type TestData struct {
		Name  string `json:"name"`
		Count int    `json:"count"`
	}

	data := TestData{Name: "test", Count: 42}
	err := svc.Set(ctx, "struct_key", data, time.Minute)
	assert.NoError(t, err)
}

func TestCacheService_Get_Exists(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	// 先设置值
	err := svc.Set(ctx, "get_test", "hello", time.Minute)
	require.NoError(t, err)

	// 获取值
	var result string
	err = svc.Get(ctx, "get_test", &result)
	assert.NoError(t, err)
	assert.Equal(t, "hello", result)
}

func TestCacheService_Get_NotExists(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	var result string
	err := svc.Get(ctx, "nonexistent_key", &result)
	assert.Error(t, err)
	assert.Equal(t, ErrCacheMiss, err)
}

func TestCacheService_Get_Struct(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	type TestData struct {
		Name  string `json:"name"`
		Count int    `json:"count"`
	}

	// 设置结构体
	original := TestData{Name: "test", Count: 42}
	err := svc.Set(ctx, "struct_get", original, time.Minute)
	require.NoError(t, err)

	// 获取结构体
	var result TestData
	err = svc.Get(ctx, "struct_get", &result)
	assert.NoError(t, err)
	assert.Equal(t, original.Name, result.Name)
	assert.Equal(t, original.Count, result.Count)
}

func TestCacheService_Delete_Success(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	// 先设置值
	err := svc.Set(ctx, "delete_test", "value", time.Minute)
	require.NoError(t, err)

	// 删除
	err = svc.Delete(ctx, "delete_test")
	assert.NoError(t, err)

	// 确认已删除
	var result string
	err = svc.Get(ctx, "delete_test", &result)
	assert.Equal(t, ErrCacheMiss, err)
}

func TestCacheService_Delete_Multiple(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	// 设置多个值
	svc.Set(ctx, "key1", "val1", time.Minute)
	svc.Set(ctx, "key2", "val2", time.Minute)
	svc.Set(ctx, "key3", "val3", time.Minute)

	// 删除多个
	err := svc.Delete(ctx, "key1", "key2", "key3")
	assert.NoError(t, err)

	// 确认都已删除
	var result string
	assert.Equal(t, ErrCacheMiss, svc.Get(ctx, "key1", &result))
	assert.Equal(t, ErrCacheMiss, svc.Get(ctx, "key2", &result))
	assert.Equal(t, ErrCacheMiss, svc.Get(ctx, "key3", &result))
}

func TestCacheService_Exists_True(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	svc.Set(ctx, "exists_test", "value", time.Minute)

	exists, err := svc.Exists(ctx, "exists_test")
	assert.NoError(t, err)
	assert.True(t, exists)
}

func TestCacheService_Exists_False(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	exists, err := svc.Exists(ctx, "nonexistent")
	assert.NoError(t, err)
	assert.False(t, exists)
}

func TestCacheService_SetNX_Success(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	// 第一次设置成功
	ok, err := svc.SetNX(ctx, "setnx_test", "value", time.Minute)
	assert.NoError(t, err)
	assert.True(t, ok)

	// 第二次设置失败（key 已存在）
	ok, err = svc.SetNX(ctx, "setnx_test", "new_value", time.Minute)
	assert.NoError(t, err)
	assert.False(t, ok)
}

func TestCacheService_Incr(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	// 初始递增
	val, err := svc.Incr(ctx, "counter")
	assert.NoError(t, err)
	assert.Equal(t, int64(1), val)

	// 再次递增
	val, err = svc.Incr(ctx, "counter")
	assert.NoError(t, err)
	assert.Equal(t, int64(2), val)
}

func TestCacheService_Expire(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	// 设置无过期时间的 key
	client.Set(ctx, "expire_test", "value", 0)

	// 设置过期时间
	err := svc.Expire(ctx, "expire_test", time.Minute)
	assert.NoError(t, err)

	// 验证 TTL
	ttl, err := svc.TTL(ctx, "expire_test")
	assert.NoError(t, err)
	assert.True(t, ttl > 0 && ttl <= time.Minute)
}

func TestCacheService_TTL(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	// 设置带过期时间的 key
	svc.Set(ctx, "ttl_test", "value", time.Minute)

	ttl, err := svc.TTL(ctx, "ttl_test")
	assert.NoError(t, err)
	assert.True(t, ttl > 0)
}

func TestCacheService_TTL_NoExpire(t *testing.T) {
	client, cleanup := setupTestRedis(t)
	defer cleanup()

	svc := NewCacheService(client)
	ctx := context.Background()

	// 设置无过期时间的 key
	client.Set(ctx, "no_expire", "value", 0)

	ttl, err := svc.TTL(ctx, "no_expire")
	assert.NoError(t, err)
	assert.Equal(t, time.Duration(-1), ttl) // -1 表示无过期时间
}
