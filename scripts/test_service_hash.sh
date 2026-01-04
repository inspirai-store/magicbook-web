#!/usr/bin/env bash

# test_service_hash.sh
# 属性测试：service_hash.sh
# Feature: just-migration, Property 1: 服务内容 Hash 一致性

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEST_SCRIPT="$SCRIPT_DIR/service_hash.sh"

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

assert_not_equals() {
    local not_expected="$1"
    local actual="$2"
    local test_name="$3"
    
    TESTS_RUN=$((TESTS_RUN + 1))
    
    if [ "$not_expected" != "$actual" ]; then
        echo -e "${GREEN}✓${NC} $test_name"
        TESTS_PASSED=$((TESTS_PASSED + 1))
        return 0
    else
        echo -e "${RED}✗${NC} $test_name"
        echo "  Should not equal: $not_expected"
        echo "  Actual:           $actual"
        TESTS_FAILED=$((TESTS_FAILED + 1))
        return 1
    fi
}

# 创建临时测试目录
TEST_DIR=$(mktemp -d)
trap "rm -rf $TEST_DIR" EXIT

echo "运行 service_hash.sh 属性测试..."
echo "Feature: just-migration, Property 1: 服务内容 Hash 一致性"
echo "========================================"
echo ""

# 属性 1：服务内容 Hash 一致性
# 对于任何服务目录，如果目录内容没有变化，那么 hash 值应该保持不变

echo "属性测试 1: 内容不变时 hash 不变（运行 100 次迭代）"
(
    cd "$TEST_DIR"
    git init -q
    git config user.email "test@example.com"
    git config user.name "Test User"
    
    # 创建测试服务目录
    mkdir -p services/testservice
    echo "console.log('hello');" > services/testservice/index.js
    echo "FROM node:18" > services/testservice/Dockerfile
    git add services/testservice
    git commit -q -m "Add test service"
    
    # 获取初始 hash
    initial_hash=$("$TEST_SCRIPT" testservice)
    
    # 运行 100 次迭代，验证 hash 不变
    success_count=0
    for i in {1..100}; do
        current_hash=$("$TEST_SCRIPT" testservice)
        if [ "$initial_hash" = "$current_hash" ]; then
            success_count=$((success_count + 1))
        fi
    done
    
    if [ $success_count -eq 100 ]; then
        assert_equals "100" "$success_count" "内容不变时，100 次迭代的 hash 都应该相同"
    else
        TESTS_RUN=$((TESTS_RUN + 1))
        TESTS_FAILED=$((TESTS_FAILED + 1))
        echo -e "${RED}✗${NC} 内容不变时，100 次迭代的 hash 都应该相同"
        echo "  成功次数: $success_count / 100"
    fi
)

echo ""
echo "属性测试 2: 内容变化时 hash 变化（运行 100 次迭代）"
(
    cd "$TEST_DIR"
    
    success_count=0
    for i in {1..100}; do
        # 获取当前 hash
        before_hash=$("$TEST_SCRIPT" testservice)
        
        # 修改文件内容（添加随机注释）
        echo "// Random comment $RANDOM" >> services/testservice/index.js
        git add services/testservice/index.js
        git commit -q -m "Update $i"
        
        # 获取新 hash
        after_hash=$("$TEST_SCRIPT" testservice)
        
        # 验证 hash 变化
        if [ "$before_hash" != "$after_hash" ]; then
            success_count=$((success_count + 1))
        fi
    done
    
    if [ $success_count -eq 100 ]; then
        assert_equals "100" "$success_count" "内容变化时，100 次迭代的 hash 都应该改变"
    else
        TESTS_RUN=$((TESTS_RUN + 1))
        TESTS_FAILED=$((TESTS_FAILED + 1))
        echo -e "${RED}✗${NC} 内容变化时，100 次迭代的 hash 都应该改变"
        echo "  成功次数: $success_count / 100"
    fi
)

echo ""
echo "属性测试 3: 不同文件类型的变化都会影响 hash"
(
    cd "$TEST_DIR"
    
    # 测试修改源代码文件
    before_hash=$("$TEST_SCRIPT" testservice)
    echo "console.log('update');" >> services/testservice/index.js
    git add services/testservice/index.js
    git commit -q -m "Update source"
    after_hash=$("$TEST_SCRIPT" testservice)
    assert_not_equals "$before_hash" "$after_hash" "修改源代码文件应改变 hash"
    
    # 测试修改 Dockerfile
    before_hash=$("$TEST_SCRIPT" testservice)
    echo "RUN echo 'test'" >> services/testservice/Dockerfile
    git add services/testservice/Dockerfile
    git commit -q -m "Update Dockerfile"
    after_hash=$("$TEST_SCRIPT" testservice)
    assert_not_equals "$before_hash" "$after_hash" "修改 Dockerfile 应改变 hash"
    
    # 测试添加新文件
    before_hash=$("$TEST_SCRIPT" testservice)
    echo "test" > services/testservice/newfile.txt
    git add services/testservice/newfile.txt
    git commit -q -m "Add new file"
    after_hash=$("$TEST_SCRIPT" testservice)
    assert_not_equals "$before_hash" "$after_hash" "添加新文件应改变 hash"
    
    # 测试删除文件
    before_hash=$("$TEST_SCRIPT" testservice)
    git rm -q services/testservice/newfile.txt
    git commit -q -m "Remove file"
    after_hash=$("$TEST_SCRIPT" testservice)
    assert_not_equals "$before_hash" "$after_hash" "删除文件应改变 hash"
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
