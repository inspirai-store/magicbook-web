package crypto

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
)

// Signer HMAC 签名器
type Signer struct {
	secret []byte
}

// NewSigner 创建签名器
func NewSigner(secret string) *Signer {
	return &Signer{
		secret: []byte(secret),
	}
}

// Sign 生成 HMAC-SHA256 签名
// 签名内容: {method}|{path}|{timestamp}|{request_id}|{body_hash}
func (s *Signer) Sign(method, path, body string, timestamp int64, requestID string) string {
	bodyHash := sha256.Sum256([]byte(body))
	content := fmt.Sprintf("%s|%s|%d|%s|%x", method, path, timestamp, requestID, bodyHash)

	mac := hmac.New(sha256.New, s.secret)
	mac.Write([]byte(content))
	return hex.EncodeToString(mac.Sum(nil))
}

// Verify 验证签名
func (s *Signer) Verify(method, path, body string, timestamp int64, requestID, signature string) bool {
	expected := s.Sign(method, path, body, timestamp, requestID)
	return hmac.Equal([]byte(expected), []byte(signature))
}

// HashBody 计算请求体的 SHA256 哈希
func HashBody(body []byte) string {
	hash := sha256.Sum256(body)
	return hex.EncodeToString(hash[:])
}
