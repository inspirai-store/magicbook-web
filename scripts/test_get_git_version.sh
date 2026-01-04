#!/usr/bin/env bash

# test_get_git_version.sh
# 单元测试：get_git_version.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEST_SCRIPT="$SCRIPT_DIR/get_git_version.sh"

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
assert_equals() {
    local expected="$1"
    local actual="$2"
    local test_name="$3"
    
    TESTS_RUN=$((TESTS_RUN + 1))
    
    if [ "$expected" = "$actual" ]; then
        echo -e "${GREEN}✓${NC} $test_name"
        TESTS_PASSED=$((TESTS_PASSED + 1))
        return 0
    else
        echo -e "${RED}✗${NC} $test_name"
        echo "  Expected: $expected"
        echo "  Actual:   $actual"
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

# 创建临时测试目录
TEST_DIR=$(mktemp -d)
trap "rm -rf $TEST_DIR" EXIT

echo "运行 get_git_version.sh 单元测试..."
echo "========================================"
echo ""

# 测试 1: 无 Git tag 的情况
echo "测试组 1: 无 Git tag 的情况"
(
    cd "$TEST_DIR"
    git init -q
    git config user.email "test@example.com"
    git config user.name "Test User"
    echo "test" > test.txt
    git add test.txt
    git commit -q -m "Initial commit"
    
    result=$("$TEST_SCRIPT")
    assert_equals "0.0.0" "$result" "无 Git tag 时应返回 0.0.0"
)

# 测试 2: 有 Git tag 的情况
echo ""
echo "测试组 2: 有 Git tag 的情况"
(
    cd "$TEST_DIR"
    git tag v1.2.3
    
    result=$("$TEST_SCRIPT")
    assert_equals "1.2.3" "$result" "有 Git tag 时应返回版本号（去除 v 前缀）"
)

# 测试 3: 没有 v 前缀的 tag
echo ""
echo "测试组 3: 没有 v 前缀的 tag"
(
    cd "$TEST_DIR"
    git tag 2.0.0
    
    result=$("$TEST_SCRIPT")
    assert_equals "2.0.0" "$result" "没有 v 前缀的 tag 应直接返回"
)

# 测试 4: 多个 tag 的情况（应返回最近的）
echo ""
echo "测试组 4: 多个 tag 的情况"
(
    cd "$TEST_DIR"
    echo "update" >> test.txt
    git add test.txt
    git commit -q -m "Update"
    git tag v3.0.0
    
    result=$("$TEST_SCRIPT")
    assert_equals "3.0.0" "$result" "多个 tag 时应返回最近的 tag"
)

# 测试 5: 不在 Git 仓库中的情况
echo ""
echo "测试组 5: 错误处理 - 不在 Git 仓库中"
(
    NON_GIT_DIR=$(mktemp -d)
    trap "rm -rf $NON_GIT_DIR" EXIT
    cd "$NON_GIT_DIR"
    
    set +e
    "$TEST_SCRIPT" 2>/dev/null
    exit_code=$?
    set -e
    
    assert_exit_code 1 "$exit_code" "不在 Git 仓库中应返回退出码 1"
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
