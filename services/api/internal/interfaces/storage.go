// Package interfaces 定义服务接口，用于依赖注入和测试
package interfaces

import (
	"context"
	"io"
	"time"
)

// ObjectInfo 对象元数据
type ObjectInfo struct {
	Key          string
	Size         int64
	ContentType  string
	LastModified time.Time
	ETag         string
}

// IStorageService 定义对象存储服务接口
type IStorageService interface {
	// Upload 上传文件
	Upload(ctx context.Context, key string, reader io.Reader, size int64, contentType string) error

	// Download 下载文件
	Download(ctx context.Context, key string) (io.ReadCloser, error)

	// Delete 删除文件
	Delete(ctx context.Context, key string) error

	// GetURL 获取文件访问 URL
	GetURL(ctx context.Context, key string) (string, error)

	// GetPresignedURL 获取预签名上传/下载 URL
	GetPresignedURL(ctx context.Context, key string, expires time.Duration) (string, error)

	// Exists 检查文件是否存在
	Exists(ctx context.Context, key string) (bool, error)

	// GetObjectInfo 获取对象元数据
	GetObjectInfo(ctx context.Context, key string) (*ObjectInfo, error)
}
