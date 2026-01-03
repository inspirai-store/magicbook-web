#!/usr/bin/env bash

# test_build_api_local.sh
# 单元测试：just build-api-local

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# 测试计数器
TESTS_RUN=0
TESTS_PASSED=0
TESTS_FAILED=0

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 测试辅助函数
assert_true() {
    local condition="$1"
    local test_name="$2"
    
    TESTS_RUN=$((TESTS_RUN + 1))
    
    if eval "$condition"; then
        echo -e "${GREEN}✓${NC} $test_name"
        TESTS_PASSED=$((TESTS_PASSED + 1))
        return 0
    else
        echo -e "${RED}✗${NC} $test_name"
        echo "  条件失败: $condition"
        TESTS_FAILED=$((TESTS_FAILED + 1))
        return 1
    fi
}

assert_exit_code() {
    local expected="$1"
    local actual="$2"
    local test_name="$3"
    
    TESTS_RUN=$((TESTS_RUN + 1))
    
    if [ "$expected" -eq "$actual" ]; then
        echo -e "${GREEN}✓${NC} $test_name"
        TESTS_PASSED=$((TESTS_PASSED + 1))
        return 0
    else
        echo -e "${RED}✗${NC} $test_name"
        echo "  Expected exit code: $expected"
        echo "  Actual exit code:   $actual"
        TESTS_FAILED=$((TESTS_FAILED + 1))
        return 1
    fi
}

assert_file_exists() {
    local file="$1"
    local test_name="$2"
    
    TESTS_RUN=$((TESTS_RUN + 1))
    
    if [ -f "$file" ]; then
        echo -e "${GREEN}✓${NC} $test_name"
        TESTS_PASSED=$((TESTS_PASSED + 1))
        return 0
    else
        echo -e "${RED}✗${NC} $test_name"
        echo "  文件不存在: $file"
        TESTS_FAILED=$((TESTS_FAILED + 1))
        return 1
    fi
}

# 清理函数
cleanup() {
    cd "$PROJECT_ROOT"
    rm -rf debug/bin/api
}

trap cleanup EXIT

echo "运行 build-api-local 单元测试..."
echo "========================================"
echo ""

# 测试 1: 基本构建功能
echo "测试组 1: 基本构建功能"
(
    cd "$PROJECT_ROOT"
    cleanup
    
    # 执行构建
    set +e
    just build-api-local > /dev/null 2>&1
    exit_code=$?
    set -e
    
    assert_exit_code 0 "$exit_code" "构建应该成功（退出码 0）"
    assert_file_exists "debug/bin/api" "应该生成二进制文件 debug/bin/api"
    assert_true "[ -x debug/bin/api ]" "生成的二进制文件应该可执行"
)

# 测试 2: 输出目录自动创建
echo ""
echo "测试组 2: 输出目录自动创建"
(
    cd "$PROJECT_ROOT"
    rm -rf debug
    
    # 执行构建
    set +e
    just build-api-local > /dev/null 2>&1
    exit_code=$?
    set -e
    
    assert_exit_code 0 "$exit_code" "即使 debug 目录不存在，构建也应该成功"
    assert_true "[ -d debug/bin ]" "应该自动创建 debug/bin 目录"
    assert_file_exists "debug/bin/api" "应该生成二进制文件"
)

# 测试 3: GOOS 和 GOARCH 环境变量
echo ""
echo "测试组 3: GOOS 和 GOARCH 环境变量"
(
    cd "$PROJECT_ROOT"
    cleanup
    
    # 使用不同的 GOOS 和 GOARCH
    set +e
    GOOS=darwin GOARCH=arm64 just build-api-local > /dev/null 2>&1
    exit_code=$?
    set -e
    
    assert_exit_code 0 "$exit_code" "使用自定义 GOOS/GOARCH 应该成功"
    assert_file_exists "debug/bin/api" "应该生成二进制文件"
)

# 测试 4: 构建失败情况（模拟）
echo ""
echo "测试组 4: 构建失败情况"
(
    cd "$PROJECT_ROOT"
    cleanup
    
    # 临时破坏源代码
    TEMP_FILE="services/api/cmd/api/main_backup.go"
    cp services/api/cmd/api/main.go "$TEMP_FILE"
    echo "invalid go code" >> services/api/cmd/api/main.go
    
    # 执行构建（应该失败）
    set +e
    just build-api-local > /dev/null 2>&1
    exit_code=$?
    set -e
    
    # 恢复源代码
    mv "$TEMP_FILE" services/api/cmd/api/main.go
    
    assert_true "[ $exit_code -ne 0 ]" "构建失败时应该返回非零退出码"
)

# 输出测试结果摘要
echo ""
echo "========================================"
echo "测试结果摘要:"
echo "  运行: $TESTS_RUN"
echo -e "  ${GREEN}通过: $TESTS_PASSED${NC}"
if [ $TESTS_FAILED -gt 0 ]; then
    echo -e "  ${RED}失败: $TESTS_FAILED${NC}"
    exit 1
else
    echo -e "  ${GREEN}所有测试通过！${NC}"
    exit 0
fi
