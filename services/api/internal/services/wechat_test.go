package services

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestWechatService_Code2Session_ValidCode_ReturnsOpenID(t *testing.T) {
	// 模拟微信 API 返回成功响应
	expectedOpenID := "oXXXX_test_openid"
	expectedSessionKey := "session_key_xxx"
	expectedUnionID := "union_id_xxx"

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// 验证请求参数
		assert.Equal(t, "/sns/jscode2session", r.URL.Path)
		assert.Equal(t, "test_appid", r.URL.Query().Get("appid"))
		assert.Equal(t, "test_secret", r.URL.Query().Get("secret"))
		assert.Equal(t, "valid_code", r.URL.Query().Get("js_code"))
		assert.Equal(t, "authorization_code", r.URL.Query().Get("grant_type"))

		// 返回成功响应
		resp := map[string]interface{}{
			"openid":      expectedOpenID,
			"session_key": expectedSessionKey,
			"unionid":     expectedUnionID,
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(resp)
	}))
	defer server.Close()

	svc := NewWechatService("test_appid", "test_secret")
	svc.SetBaseURL(server.URL) // 设置测试服务器 URL

	result, err := svc.Code2Session("valid_code")
	require.NoError(t, err)
	assert.Equal(t, expectedOpenID, result.OpenID)
	assert.Equal(t, expectedSessionKey, result.SessionKey)
	assert.Equal(t, expectedUnionID, result.UnionID)
}

func TestWechatService_Code2Session_InvalidCode_ReturnsError(t *testing.T) {
	// 模拟微信 API 返回错误响应
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		resp := map[string]interface{}{
			"errcode": 40029,
			"errmsg":  "invalid code",
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(resp)
	}))
	defer server.Close()

	svc := NewWechatService("test_appid", "test_secret")
	svc.SetBaseURL(server.URL)

	result, err := svc.Code2Session("invalid_code")
	assert.Error(t, err)
	assert.Nil(t, result)
	assert.Contains(t, err.Error(), "40029")
}

func TestWechatService_Code2Session_NetworkError_ReturnsError(t *testing.T) {
	svc := NewWechatService("test_appid", "test_secret")
	svc.SetBaseURL("http://localhost:99999") // 无效端口

	result, err := svc.Code2Session("some_code")
	assert.Error(t, err)
	assert.Nil(t, result)
}

func TestWechatService_Code2Session_InvalidJSON_ReturnsError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("invalid json"))
	}))
	defer server.Close()

	svc := NewWechatService("test_appid", "test_secret")
	svc.SetBaseURL(server.URL)

	result, err := svc.Code2Session("some_code")
	assert.Error(t, err)
	assert.Nil(t, result)
}

func TestWechatService_Code2Session_CodeExpired_ReturnsError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		resp := map[string]interface{}{
			"errcode": 40163,
			"errmsg":  "code been used",
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(resp)
	}))
	defer server.Close()

	svc := NewWechatService("test_appid", "test_secret")
	svc.SetBaseURL(server.URL)

	result, err := svc.Code2Session("used_code")
	assert.Error(t, err)
	assert.Nil(t, result)
	assert.Contains(t, err.Error(), "40163")
}

func TestWechatService_Code2Session_FrequencyLimit_ReturnsError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		resp := map[string]interface{}{
			"errcode": 45011,
			"errmsg":  "frequency limit",
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(resp)
	}))
	defer server.Close()

	svc := NewWechatService("test_appid", "test_secret")
	svc.SetBaseURL(server.URL)

	result, err := svc.Code2Session("some_code")
	assert.Error(t, err)
	assert.Nil(t, result)
	assert.Contains(t, err.Error(), "45011")
}

func TestWechatService_Code2Session_SystemBusy_ReturnsError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		resp := map[string]interface{}{
			"errcode": -1,
			"errmsg":  "system error",
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(resp)
	}))
	defer server.Close()

	svc := NewWechatService("test_appid", "test_secret")
	svc.SetBaseURL(server.URL)

	result, err := svc.Code2Session("some_code")
	assert.Error(t, err)
	assert.Nil(t, result)
}

func TestWechatService_Code2Session_EmptyOpenID_ReturnsError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// 没有 errcode 但也没有 openid
		resp := map[string]interface{}{
			"session_key": "xxx",
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(resp)
	}))
	defer server.Close()

	svc := NewWechatService("test_appid", "test_secret")
	svc.SetBaseURL(server.URL)

	result, err := svc.Code2Session("some_code")
	assert.Error(t, err)
	assert.Nil(t, result)
	assert.Contains(t, err.Error(), "empty openid")
}
