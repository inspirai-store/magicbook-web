package storage

import (
	"context"
	"fmt"
	"time"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
)

// ObjectStore 对象存储接口
type ObjectStore interface {
	// GetPresignedPutURL 获取上传预签名 URL
	GetPresignedPutURL(ctx context.Context, bucket, objectKey string, expiry time.Duration) (string, error)
	// GetPresignedGetURL 获取下载预签名 URL
	GetPresignedGetURL(ctx context.Context, bucket, objectKey string, expiry time.Duration) (string, error)
}

// MinIOStore MinIO 实现
type MinIOStore struct {
	client *minio.Client
}

// NewMinIOStore 创建 MinIO 客户端
func NewMinIOStore(endpoint, accessKey, secretKey string, useSSL bool) (*MinIOStore, error) {
	client, err := minio.New(endpoint, &minio.Options{
		Creds:  credentials.NewStaticV4(accessKey, secretKey, ""),
		Secure: useSSL,
	})
	if err != nil {
		return nil, fmt.Errorf("创建 MinIO 客户端失败: %w", err)
	}
	return &MinIOStore{client: client}, nil
}

// GetPresignedPutURL 获取上传预签名 URL
func (m *MinIOStore) GetPresignedPutURL(ctx context.Context, bucket, objectKey string, expiry time.Duration) (string, error) {
	url, err := m.client.PresignedPutObject(ctx, bucket, objectKey, expiry)
	if err != nil {
		return "", fmt.Errorf("生成上传预签名 URL 失败: %w", err)
	}
	return url.String(), nil
}

// GetPresignedGetURL 获取下载预签名 URL
func (m *MinIOStore) GetPresignedGetURL(ctx context.Context, bucket, objectKey string, expiry time.Duration) (string, error) {
	url, err := m.client.PresignedGetObject(ctx, bucket, objectKey, expiry, nil)
	if err != nil {
		return "", fmt.Errorf("生成下载预签名 URL 失败: %w", err)
	}
	return url.String(), nil
}

// EnsureBucket 确保 bucket 存在（开发环境自动创建）
func (m *MinIOStore) EnsureBucket(ctx context.Context, bucket string) error {
	exists, err := m.client.BucketExists(ctx, bucket)
	if err != nil {
		return fmt.Errorf("检查 bucket 失败: %w", err)
	}
	if !exists {
		if err := m.client.MakeBucket(ctx, bucket, minio.MakeBucketOptions{}); err != nil {
			return fmt.Errorf("创建 bucket 失败: %w", err)
		}
	}
	return nil
}

