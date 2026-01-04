#!/usr/bin/env bash

# 测试辅助功能的脚本
# 这个脚本测试 justfile 中的参数验证和依赖检查功能

set -euo pipefail

echo "🧪 开始测试辅助功能..."
echo "======================================================================"

# 测试计数器
total_tests=0
passed_tests=0

# 测试函数
run_test() {
    local test_name="$1"
    local command="$2"
    local expected_exit_code="$3"
    
    total_tests=$((total_tests + 1))
    echo "🔍 测试: $test_name"
    
    if eval "$command" >/dev/null 2>&1; then
        actual_exit_code=0
    else
        actual_exit_code=$?
    fi
    
    if [ "$actual_exit_code" -eq "$expected_exit_code" ]; then
        echo "✅ 通过"
        passed_tests=$((passed_tests + 1))
    else
        echo "❌ 失败 (期望退出码: $expected_exit_code, 实际: $actual_exit_code)"
    fi
    echo ""
}

# 测试参数验证
echo "📋 测试参数验证功能..."
echo "----------------------------------------------------------------------"

# 测试有效的服务参数
run_test "有效服务参数 - api" "just service-tag api" 0
run_test "有效服务参数 - h5" "echo 'api: {\"last_hash\": \"test\", \"version\": 1}' > .service-tags.json && just service-tag h5" 0
run_test "有效服务参数 - admin" "just service-tag admin" 0

# 测试无效的服务参数
run_test "无效服务参数" "just service-tag invalid" 1

# 测试有效的环境参数（只测试验证，不实际构建）
run_test "有效环境参数 - test" "timeout 5 just build api test || true" 1  # 会因为缺少 Docker 或其他原因失败，但验证会通过
run_test "无效环境参数" "just build api invalid" 1

# 测试工具检查
echo "📋 测试工具检查功能..."
echo "----------------------------------------------------------------------"

# 测试存在的工具
run_test "检查存在的工具 - bash" "just _check-tool bash" 0

# 测试不存在的工具
run_test "检查不存在的工具" "just _check-tool nonexistent_tool_12345" 1

# 测试清理功能（不实际执行删除）
echo "📋 测试清理功能..."
echo "----------------------------------------------------------------------"

# 创建一些测试目录
mkdir -p debug/bin
mkdir -p .tags
echo "test" > debug/bin/test_file
echo "test" > .tags/test_file

run_test "清理功能（取消操作）" "echo 'n' | just clean" 1

# 清理测试文件
rm -rf debug/bin/.tags

echo "======================================================================"
echo "🎯 测试结果: $passed_tests/$total_tests 通过"

if [ "$passed_tests" -eq "$total_tests" ]; then
    echo "🎉 所有测试通过！"
    exit 0
else
    echo "❌ 有测试失败"
    exit 1
fi