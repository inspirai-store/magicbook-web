package storage

import (
	"bytes"
	"context"
	"fmt"
	"strings"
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
	// PutObject 直接上传对象
	PutObject(ctx context.Context, bucket, objectKey string, data []byte, contentType string) error
	// GetObject 读取对象内容
	GetObject(ctx context.Context, bucket, objectKey string) ([]byte, error)
	// CopyObject 复制对象
	CopyObject(ctx context.Context, bucket, srcKey, dstKey string) error
	// RemoveObject 删除对象
	RemoveObject(ctx context.Context, bucket, key string) error
	// GetPublicURL 获取对象的公开访问 URL（需要 bucket 设置公开读策略）
	GetPublicURL(bucket, objectKey string) string
	// PutObjectBatch 批量上传对象
	PutObjectBatch(ctx context.Context, bucket string, objects []ObjectUpload) error
	// ObjectExists 检查对象是否存在
	ObjectExists(ctx context.Context, bucket, objectKey string) (bool, error)
}

// ObjectUpload 批量上传对象的数据结构
type ObjectUpload struct {
	Key         string // 对象键（路径）
	Data        []byte // 对象数据
	ContentType string // MIME 类型
}

// ObjectStoreInterface 对象存储接口（用于依赖注入）
type ObjectStoreInterface interface {
	PutObjectBatch(ctx context.Context, bucket string, objects []ObjectUpload) error
}

// MinIOStore MinIO 实现
type MinIOStore struct {
	client         *minio.Client
	endpoint       string // MinIO API 端点（用于上传、管理操作）
	publicEndpoint string // MinIO 公开访问端点（用于生成公开 URL，为空则使用 endpoint）
	useSSL         bool   // 是否使用 HTTPS
}

// NewMinIOStore 创建 MinIO 客户端
// publicEndpoint 为公开访问端点，如果为空则使用 endpoint
func NewMinIOStore(endpoint, publicEndpoint, accessKey, secretKey string, useSSL bool) (*MinIOStore, error) {
	client, err := minio.New(endpoint, &minio.Options{
		Creds:  credentials.NewStaticV4(accessKey, secretKey, ""),
		Secure: useSSL,
	})
	if err != nil {
		return nil, fmt.Errorf("创建 MinIO 客户端失败: %w", err)
	}

	// 如果 publicEndpoint 为空，则使用 endpoint
	if publicEndpoint == "" {
		publicEndpoint = endpoint
	}

	return &MinIOStore{
		client:         client,
		endpoint:       endpoint,
		publicEndpoint: publicEndpoint,
		useSSL:         useSSL,
	}, nil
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

// PutObject 直接上传对象
func (m *MinIOStore) PutObject(ctx context.Context, bucket, objectKey string, data []byte, contentType string) error {
	reader := bytes.NewReader(data)
	_, err := m.client.PutObject(ctx, bucket, objectKey, reader, int64(len(data)), minio.PutObjectOptions{
		ContentType: contentType,
	})
	if err != nil {
		return fmt.Errorf("上传对象失败: %w", err)
	}
	return nil
}

// GetObject 读取对象内容
func (m *MinIOStore) GetObject(ctx context.Context, bucket, objectKey string) ([]byte, error) {
	obj, err := m.client.GetObject(ctx, bucket, objectKey, minio.GetObjectOptions{})
	if err != nil {
		return nil, fmt.Errorf("获取对象失败: %w", err)
	}
	defer obj.Close()

	buf := new(bytes.Buffer)
	_, err = buf.ReadFrom(obj)
	if err != nil {
		return nil, fmt.Errorf("读取对象内容失败: %w", err)
	}
	return buf.Bytes(), nil
}

// CopyObject 复制对象
func (m *MinIOStore) CopyObject(ctx context.Context, bucket, srcKey, dstKey string) error {
	src := minio.CopySrcOptions{
		Bucket: bucket,
		Object: srcKey,
	}
	dst := minio.CopyDestOptions{
		Bucket: bucket,
		Object: dstKey,
	}
	_, err := m.client.CopyObject(ctx, dst, src)
	if err != nil {
		return fmt.Errorf("复制对象失败: %w", err)
	}
	return nil
}

// RemoveObject 删除对象
func (m *MinIOStore) RemoveObject(ctx context.Context, bucket, key string) error {
	err := m.client.RemoveObject(ctx, bucket, key, minio.RemoveObjectOptions{})
	if err != nil {
		return fmt.Errorf("删除对象失败: %w", err)
	}
	return nil
}

// EnsureBucket 确保 bucket 存在（开发环境自动创建），并设置公开读策略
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

	// 始终设置公开读策略（即使 bucket 已存在）
	// 注意：这里允许任何人读取该桶下的所有文件
	policy := fmt.Sprintf(`{
		"Version": "2012-10-17",
		"Statement": [
			{
				"Effect": "Allow",
				"Principal": {"AWS": ["*"]},
				"Action": ["s3:GetBucketLocation", "s3:ListBucket"],
				"Resource": ["arn:aws:s3:::%s"]
			},
			{
				"Effect": "Allow",
				"Principal": {"AWS": ["*"]},
				"Action": ["s3:GetObject"],
				"Resource": ["arn:aws:s3:::%s/*"]
			}
		]
	}`, bucket, bucket)

	err = m.client.SetBucketPolicy(ctx, bucket, policy)
	if err != nil {
		return fmt.Errorf("设置 bucket 公开读策略失败: %w", err)
	}

	return nil
}

// GetPublicURL 获取对象的公开访问 URL
// 前提：bucket 已设置公开读策略
// 使用 publicEndpoint 生成 URL，如果未配置则使用 endpoint
// 注意：阿里云 OSS 的 URL 格式为 <bucket>.oss-<region>.aliyuncs.com/<object>
//       bucket 已在子域名中，不需要在路径中再加
func (m *MinIOStore) GetPublicURL(bucket, objectKey string) string {
	endpoint := m.publicEndpoint

	// 检测是否是阿里云 OSS 格式（bucket 已在子域名中）
	// 格式：https://<bucket>.oss-<region>.aliyuncs.com
	isAliyunOSS := strings.Contains(endpoint, ".oss-") && strings.Contains(endpoint, ".aliyuncs.com")

	// 如果 endpoint 已包含 scheme，直接使用（避免双重 https:// 问题）
	if strings.HasPrefix(endpoint, "http://") || strings.HasPrefix(endpoint, "https://") {
		if isAliyunOSS {
			// 阿里云 OSS：bucket 已在子域名中，不加到路径
			return fmt.Sprintf("%s/%s", endpoint, objectKey)
		}
		return fmt.Sprintf("%s/%s/%s", endpoint, bucket, objectKey)
	}

	// 否则根据 useSSL 添加 scheme
	scheme := "http"
	if m.useSSL {
		scheme = "https"
	}
	if isAliyunOSS {
		// 阿里云 OSS：bucket 已在子域名中，不加到路径
		return fmt.Sprintf("%s://%s/%s", scheme, endpoint, objectKey)
	}
	// 返回标准的 S3 对象访问 URL，使用公开访问端点
	return fmt.Sprintf("%s://%s/%s/%s", scheme, endpoint, bucket, objectKey)
}

// PutObjectBatch 批量上传对象
// 循环调用 PutObject，如果某个失败则返回错误
func (m *MinIOStore) PutObjectBatch(ctx context.Context, bucket string, objects []ObjectUpload) error {
	for i, obj := range objects {
		if err := m.PutObject(ctx, bucket, obj.Key, obj.Data, obj.ContentType); err != nil {
			return fmt.Errorf("批量上传第 %d 个对象失败 (key=%s): %w", i+1, obj.Key, err)
		}
	}
	return nil
}

// ObjectExists 检查对象是否存在
func (m *MinIOStore) ObjectExists(ctx context.Context, bucket, objectKey string) (bool, error) {
	_, err := m.client.StatObject(ctx, bucket, objectKey, minio.StatObjectOptions{})
	if err != nil {
		// 检查是否是 "对象不存在" 错误
		errResponse := minio.ToErrorResponse(err)
		if errResponse.Code == "NoSuchKey" {
			return false, nil
		}
		return false, fmt.Errorf("检查对象是否存在失败: %w", err)
	}
	return true, nil
}

