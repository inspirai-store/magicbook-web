package utils

import (
	"testing"
)

// TestIsPCMFormat 测试 PCM 格式检测
func TestIsPCMFormat(t *testing.T) {
	tests := []struct {
		mimeType string
		expected bool
	}{
		{"audio/pcm", true},
		{"audio/l16", true},
		{"audio/L16", true},
		{"audio/mp3", false},
		{"audio/mpeg", false},
		{"audio/wav", false},
		{"", false},
	}

	for _, tt := range tests {
		result := IsPCMFormat(tt.mimeType)
		if result != tt.expected {
			t.Errorf("IsPCMFormat(%q) = %v, want %v", tt.mimeType, result, tt.expected)
		}
	}
}

// TestConvertPCMToMP3 测试 PCM 转 MP3（需要 ffmpeg）
func TestConvertPCMToMP3(t *testing.T) {
	// 创建一个简单的 PCM 数据（1秒静音，24kHz，16bit mono）
	// 24000 samples * 2 bytes = 48000 bytes
	sampleRate := 24000
	duration := 1 // 秒
	pcmData := make([]byte, sampleRate*duration*2)

	// 生成简单的正弦波来验证转换
	// 这里用静音数据就够了，只是验证转换流程

	mp3Data, err := ConvertPCMToMP3(pcmData)
	if err != nil {
		t.Fatalf("ConvertPCMToMP3 failed: %v", err)
	}

	// 验证输出是 MP3 格式（检查 MP3 文件头）
	// MP3 文件通常以 0xFF 0xFB 或 ID3 标签开始
	if len(mp3Data) < 3 {
		t.Fatal("MP3 output too small")
	}

	// 检查是否是有效的 MP3（ID3 标签或 MPEG 帧同步）
	isID3 := mp3Data[0] == 'I' && mp3Data[1] == 'D' && mp3Data[2] == '3'
	isMPEGSync := mp3Data[0] == 0xFF && (mp3Data[1]&0xE0) == 0xE0

	if !isID3 && !isMPEGSync {
		t.Errorf("Output does not appear to be valid MP3 format, first bytes: %x %x %x",
			mp3Data[0], mp3Data[1], mp3Data[2])
	}

	t.Logf("✅ PCM→MP3 转换成功: 输入 %d bytes, 输出 %d bytes", len(pcmData), len(mp3Data))
}
