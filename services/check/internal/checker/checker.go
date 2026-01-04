package checker

import (
	"context"
	"fmt"
	"time"
)

// Checker 定义检查器接口
type Checker interface {
	// Name 返回检查器名称
	Name() string

	// Check 执行检查，返回错误表示检查失败
	Check(ctx context.Context) error
}

// Result 单个检查结果
type Result struct {
	Name     string        // 检查器名称
	Success  bool          // 是否成功
	Error    error         // 错误信息
	Duration time.Duration // 执行时长
}

func (r Result) String() string {
	if r.Success {
		return fmt.Sprintf("[OK] %s (%v)", r.Name, r.Duration)
	}
	return fmt.Sprintf("[FAIL] %s: %v", r.Name, r.Error)
}
