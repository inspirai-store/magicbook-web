package utils

import (
	"fmt"
	"os"
	"os/exec"
)

// ImageCompressConfig 图片压缩配置
type ImageCompressConfig struct {
	MaxSizeKB   int // 目标最大大小（KB）
	MaxWidth    int // 最大宽度
	MaxHeight   int // 最大高度
	MinQuality  int // 最低质量（ffmpeg -q:v 参数，越小质量越高，范围 2-31）
	MaxQuality  int // 最高质量（初始值）
}

// DefaultImageConfig 默认图片压缩配置
var DefaultImageConfig = ImageCompressConfig{
	MaxSizeKB:  200,  // 200KB 限制
	MaxWidth:   1024, // 最大宽度
	MaxHeight:  1024, // 最大高度
	MinQuality: 15,   // 最低质量（保证可接受的视觉效果）
	MaxQuality: 2,    // 最高质量起点
}

// CompressImage 压缩图片到目标大小
// 参数：
//   - imageData: 原始图片数据
//   - mimeType: 图片 MIME 类型
//   - maxSizeKB: 目标最大大小（KB）
//
// 返回压缩后的图片数据和最终 MIME 类型（统一输出 JPEG）
func CompressImage(imageData []byte, mimeType string, maxSizeKB int) ([]byte, string, error) {
	cfg := DefaultImageConfig
	cfg.MaxSizeKB = maxSizeKB
	return CompressImageWithConfig(imageData, mimeType, cfg)
}

// CompressImageWithDefaults 使用默认 200KB 限制压缩
func CompressImageWithDefaults(imageData []byte, mimeType string) ([]byte, string, error) {
	return CompressImageWithConfig(imageData, mimeType, DefaultImageConfig)
}

// CompressImageWithConfig 使用指定配置压缩图片
func CompressImageWithConfig(imageData []byte, mimeType string, cfg ImageCompressConfig) ([]byte, string, error) {
	// 如果图片已经小于目标大小，直接返回
	if len(imageData) <= cfg.MaxSizeKB*1024 {
		return imageData, mimeType, nil
	}

	// 创建临时输入文件
	tmpInput, err := os.CreateTemp("", "image-input-*")
	if err != nil {
		return nil, "", fmt.Errorf("创建临时输入文件失败: %w", err)
	}
	defer os.Remove(tmpInput.Name())

	// 写入原始图片数据
	if _, err := tmpInput.Write(imageData); err != nil {
		return nil, "", fmt.Errorf("写入图片数据失败: %w", err)
	}
	tmpInput.Close()

	// 循环压缩直到满足大小要求
	quality := cfg.MaxQuality
	var compressedData []byte

	for quality <= cfg.MinQuality {
		// 创建临时输出文件
		tmpOutput, err := os.CreateTemp("", "image-output-*.jpg")
		if err != nil {
			return nil, "", fmt.Errorf("创建临时输出文件失败: %w", err)
		}
		tmpOutput.Close()
		outputPath := tmpOutput.Name()

		// 使用 ffmpeg 压缩
		// -vf scale: 缩放到最大尺寸，保持宽高比
		// -q:v: JPEG 质量参数（2-31，越小质量越高）
		scaleFilter := fmt.Sprintf("scale='min(%d,iw)':'min(%d,ih)':force_original_aspect_ratio=decrease",
			cfg.MaxWidth, cfg.MaxHeight)

		cmd := exec.Command("ffmpeg", "-y",
			"-i", tmpInput.Name(),
			"-vf", scaleFilter,
			"-q:v", fmt.Sprintf("%d", quality),
			outputPath,
		)

		if output, err := cmd.CombinedOutput(); err != nil {
			os.Remove(outputPath)
			return nil, "", fmt.Errorf("ffmpeg 压缩失败: %w, output: %s", err, string(output))
		}

		// 读取压缩后的文件
		compressedData, err = os.ReadFile(outputPath)
		os.Remove(outputPath)

		if err != nil {
			return nil, "", fmt.Errorf("读取压缩后图片失败: %w", err)
		}

		// 检查大小是否满足要求
		if len(compressedData) <= cfg.MaxSizeKB*1024 {
			return compressedData, "image/jpeg", nil
		}

		// 降低质量继续压缩
		quality += 2
	}

	// 即使没有达到目标大小，也返回最后一次压缩的结果
	// 这样至少保证了尺寸缩放和一定程度的压缩
	return compressedData, "image/jpeg", nil
}

// GetCompressedExtension 获取压缩后的文件扩展名（统一为 jpg）
func GetCompressedExtension() string {
	return "jpg"
}
