#!/usr/bin/env bash

# test_update_service_tag.sh
# 属性测试：update_service_tag.sh
# Feature: just-migration, Property 2: 服务版本号幂等性
# Feature: just-migration, Property 3: 服务版本号单调递增

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEST_SCRIPT="$SCRIPT_DIR/update_service_tag.sh"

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

assert_greater_than() {
    local value1="$1"
    local value2="$2"
    local test_name="$3"
    
    TESTS_RUN=$((TESTS_RUN + 1))
    
    if [ "$value1" -gt "$value2" ]; then
        echo -e "${GREEN}✓${NC} $test_name"
        TESTS_PASSED=$((TESTS_PASSED + 1))
        return 0
    else
        echo -e "${RED}✗${NC} $test_name"
        echo "  Expected $value1 > $value2"
        TESTS_FAILED=$((TESTS_FAILED + 1))
        return 1
    fi
}

# 创建临时测试目录
TEST_DIR=$(mktemp -d)
trap "rm -rf $TEST_DIR" EXIT

echo "运行 update_service_tag.sh 属性测试..."
echo "Feature: just-migration, Property 2: 服务版本号幂等性"
echo "Feature: just-migration, Property 3: 服务版本号单调递增"
echo "========================================"
echo ""

# 属性 2：服务版本号幂等性
# 对于任何服务，如果连续多次执行而服务内容没有变化，那么服务版本号应该保持不变

echo "属性测试 2: 服务版本号幂等性（运行 100 次迭代）"
(
    cd "$TEST_DIR"
    git init -q
    git config user.email "test@example.com"
    git config user.name "Test User"
    
    # 创建测试服务目录
    mkdir -p services/testservice
    echo "console.log('hello');" > services/testservice/index.js
    git add services/testservice
    git commit -q -m "Add test service"
    
    # 第一次执行，获取初始版本号
    initial_version=$("$TEST_SCRIPT" testservice)
    
    # 运行 100 次迭代，验证版本号不变
    success_count=0
    for i in {1..100}; do
        current_version=$("$TEST_SCRIPT" testservice)
        if [ "$initial_version" = "$current_version" ]; then
            success_count=$((success_count + 1))
        fi
    done
    
    if [ $success_count -eq 100 ]; then
        assert_equals "100" "$success_count" "内容不变时，100 次迭代的版本号都应该相同"
    else
        TESTS_RUN=$((TESTS_RUN + 1))
        TESTS_FAILED=$((TESTS_FAILED + 1))
        echo -e "${RED}✗${NC} 内容不变时，100 次迭代的版本号都应该相同"
        echo "  成功次数: $success_count / 100"
    fi
)

# 属性 3：服务版本号单调递增
# 对于任何服务，如果服务内容发生变化，那么版本号应该严格大于之前的版本号

echo ""
echo "属性测试 3: 服务版本号单调递增（运行 100 次迭代）"
(
    cd "$TEST_DIR"
    
    success_count=0
    for i in {1..100}; do
        # 获取当前版本号
        before_version=$("$TEST_SCRIPT" testservice)
        
        # 修改文件内容
        echo "// Random comment $RANDOM" >> services/testservice/index.js
        git add services/testservice/index.js
        git commit -q -m "Update $i"
        
        # 获取新版本号
        after_version=$("$TEST_SCRIPT" testservice)
        
        # 验证版本号递增
        if [ "$after_version" -gt "$before_version" ]; then
            success_count=$((success_count + 1))
        fi
    done
    
    if [ $success_count -eq 100 ]; then
        assert_equals "100" "$success_count" "内容变化时，100 次迭代的版本号都应该递增"
    else
        TESTS_RUN=$((TESTS_RUN + 1))
        TESTS_FAILED=$((TESTS_FAILED + 1))
        echo -e "${RED}✗${NC} 内容变化时，100 次迭代的版本号都应该递增"
        echo "  成功次数: $success_count / 100"
    fi
)

echo ""
echo "属性测试 4: 版本号严格递增（每次 +1）"
(
    cd "$TEST_DIR"
    
    # 获取当前版本号
    current_version=$("$TEST_SCRIPT" testservice)
    
    success_count=0
    for i in {1..50}; do
        # 修改文件内容
        echo "// Update $i" >> services/testservice/index.js
        git add services/testservice/index.js
        git commit -q -m "Update $i"
        
        # 获取新版本号
        new_version=$("$TEST_SCRIPT" testservice)
        expected_version=$((current_version + 1))
        
        # 验证版本号正好递增 1
        if [ "$new_version" -eq "$expected_version" ]; then
            success_count=$((success_count + 1))
        fi
        
        current_version=$new_version
    done
    
    if [ $success_count -eq 50 ]; then
        assert_equals "50" "$success_count" "每次内容变化时，版本号应该正好递增 1"
    else
        TESTS_RUN=$((TESTS_RUN + 1))
        TESTS_FAILED=$((TESTS_FAILED + 1))
        echo -e "${RED}✗${NC} 每次内容变化时，版本号应该正好递增 1"
        echo "  成功次数: $success_count / 50"
    fi
)

echo ""
echo "属性测试 5: .service-tags.json 和 .tags/testservice 文件一致性"
(
    cd "$TEST_DIR"
    
    success_count=0
    for i in {1..50}; do
        # 修改文件内容
        echo "// Test $i" >> services/testservice/index.js
        git add services/testservice/index.js
        git commit -q -m "Test $i"
        
        # 执行脚本
        version=$("$TEST_SCRIPT" testservice)
        
        # 从 .service-tags.json 读取版本号
        json_version=$(jq -r '.testservice.version' .service-tags.json)
        
        # 从 .tags/testservice 读取版本号
        file_version=$(cat .tags/testservice)
        
        # 验证三个版本号一致
        if [ "$version" = "$json_version" ] && [ "$version" = "$file_version" ]; then
            success_count=$((success_count + 1))
        fi
    done
    
    if [ $success_count -eq 50 ]; then
        assert_equals "50" "$success_count" "输出、JSON 文件和 tags 文件中的版本号应该一致"
    else
        TESTS_RUN=$((TESTS_RUN + 1))
        TESTS_FAILED=$((TESTS_FAILED + 1))
        echo -e "${RED}✗${NC} 输出、JSON 文件和 tags 文件中的版本号应该一致"
        echo "  成功次数: $success_count / 50"
    fi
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
