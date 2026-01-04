package checker

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
)

// MinIOChecker MinIO 检查器
type MinIOChecker struct {
	endpoint  string
	accessKey string
	secretKey string
	bucket    string
	useSSL    bool
}

// NewMinIOChecker 创建 MinIO 检查器
func NewMinIOChecker(endpoint, accessKey, secretKey, bucket string, useSSL bool) *MinIOChecker {
	return &MinIOChecker{
		endpoint:  endpoint,
		accessKey: accessKey,
		secretKey: secretKey,
		bucket:    bucket,
		useSSL:    useSSL,
	}
}

// Name 返回检查器名称
func (c *MinIOChecker) Name() string {
	return "MinIO"
}

// Check 执行检查
func (c *MinIOChecker) Check(ctx context.Context) error {
	// 创建 MinIO 客户端
	client, err := minio.New(c.endpoint, &minio.Options{
		Creds:  credentials.NewStaticV4(c.accessKey, c.secretKey, ""),
		Secure: c.useSSL,
	})
	if err != nil {
		return fmt.Errorf("failed to create MinIO client: %w", err)
	}

	// 设置超时
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	// 列出 buckets
	buckets, err := client.ListBuckets(ctx)
	if err != nil {
		return fmt.Errorf("failed to list buckets: %w", err)
	}

	// 验证 bucket 存在
	found := false
	for _, b := range buckets {
		if b.Name == c.bucket {
			found = true
			log.Printf("[INFO] MinIO bucket '%s' found", c.bucket)
			break
		}
	}

	if !found {
		return fmt.Errorf("bucket '%s' does not exist", c.bucket)
	}

	return nil
}
