package utils

import (
	"fmt"
	"os"
	"os/exec"
	"strings"
)

// ConvertPCMToMP3 将 PCM 音频转换为 MP3 格式
// Gemini TTS 输出参数：24000Hz, 16bit signed little-endian, mono
func ConvertPCMToMP3(pcmData []byte) ([]byte, error) {
	// 创建临时 PCM 文件
	tmpPCM, err := os.CreateTemp("", "audio-*.pcm")
	if err != nil {
		return nil, fmt.Errorf("创建临时 PCM 文件失败: %w", err)
	}
	defer os.Remove(tmpPCM.Name())

	// 创建临时 MP3 文件
	tmpMP3, err := os.CreateTemp("", "audio-*.mp3")
	if err != nil {
		return nil, fmt.Errorf("创建临时 MP3 文件失败: %w", err)
	}
	defer os.Remove(tmpMP3.Name())

	// 写入 PCM 数据
	if _, err := tmpPCM.Write(pcmData); err != nil {
		return nil, fmt.Errorf("写入 PCM 数据失败: %w", err)
	}
	tmpPCM.Close()

	// 调用 ffmpeg 转换
	// -f s16le: 输入格式为有符号 16 位小端
	// -ar 24000: 采样率 24kHz（Gemini TTS 默认）
	// -ac 1: 单声道
	// -b:a 128k: 输出比特率 128kbps
	cmd := exec.Command("ffmpeg", "-y",
		"-f", "s16le",
		"-ar", "24000",
		"-ac", "1",
		"-i", tmpPCM.Name(),
		"-b:a", "128k",
		tmpMP3.Name(),
	)

	if output, err := cmd.CombinedOutput(); err != nil {
		return nil, fmt.Errorf("ffmpeg 转换失败: %w, output: %s", err, string(output))
	}

	// 读取 MP3 文件
	mp3Data, err := os.ReadFile(tmpMP3.Name())
	if err != nil {
		return nil, fmt.Errorf("读取 MP3 文件失败: %w", err)
	}

	return mp3Data, nil
}

// IsPCMFormat 检查 MIME 类型是否为 PCM 格式
// 支持带参数的 MIME 类型，如 "audio/L16;codec=pcm;rate=24000"
func IsPCMFormat(mimeType string) bool {
	// 转换为小写并提取主类型（去掉参数）
	lower := strings.ToLower(mimeType)
	mainType := strings.Split(lower, ";")[0]
	mainType = strings.TrimSpace(mainType)

	return mainType == "audio/pcm" || mainType == "audio/l16"
}
