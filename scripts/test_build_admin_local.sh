#!/usr/bin/env bash

# test_build_admin_local.sh
# 单元测试：just build-admin-local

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

assert_dir_exists() {
    local dir="$1"
    local test_name="$2"
    
    TESTS_RUN=$((TESTS_RUN + 1))
    
    if [ -d "$dir" ]; then
        echo -e "${GREEN}✓${NC} $test_name"
        TESTS_PASSED=$((TESTS_PASSED + 1))
        return 0
    else
        echo -e "${RED}✗${NC} $test_name"
        echo "  目录不存在: $dir"
        TESTS_FAILED=$((TESTS_FAILED + 1))
        return 1
    fi
}

# 清理函数
cleanup() {
    cd "$PROJECT_ROOT"
    rm -rf services/admin/dist
}

trap cleanup EXIT

echo "运行 build-admin-local 单元测试..."
echo "========================================"
echo ""

# 测试 1: 基本构建功能
echo "测试组 1: 基本构建功能"
(
    cd "$PROJECT_ROOT"
    cleanup
    
    # 确保依赖已安装
    if [[ ! -d "services/admin/node_modules" ]]; then
        echo "安装项目依赖..."
        cd services/admin
        # 临时修改 package.json，移除 @yuni-ai/core 依赖
        cp package.json package.json.bak
        
        # 使用 jq 移除 @yuni-ai/core 依赖（如果 jq 可用）
        if command -v jq &> /dev/null; then
            jq 'del(.dependencies["@yuni-ai/core"])' package.json.bak > package.json
        else
            # 如果没有 jq，使用 sed 简单处理
            sed '/"@yuni-ai\/core":/d' package.json.bak > package.json
        fi
        
        # 安装其他依赖
        yarn install --frozen-lockfile > /dev/null 2>&1
        
        # 恢复原始 package.json
        mv package.json.bak package.json
        
        # 创建 core 包的符号链接
        mkdir -p node_modules/@yuni-ai
        ln -sf ../../../../core node_modules/@yuni-ai/core
        cd "$PROJECT_ROOT"
    fi
    
    # 执行构建
    set +e
    just build-admin-local > /dev/null 2>&1
    exit_code=$?
    set -e
    
    assert_exit_code 0 "$exit_code" "构建应该成功（退出码 0）"
    assert_dir_exists "services/admin/dist" "应该生成构建产物目录 services/admin/dist"
    assert_file_exists "services/admin/dist/index.html" "应该生成 index.html 文件"
)

# 测试 2: 依赖自动安装
echo ""
echo "测试组 2: 依赖自动安装"
(
    cd "$PROJECT_ROOT"
    cleanup
    
    # 删除 node_modules 模拟依赖未安装的情况
    rm -rf services/admin/node_modules
    
    # 执行构建（应该自动安装依赖）
    set +e
    just build-admin-local > /dev/null 2>&1
    exit_code=$?
    set -e
    
    assert_exit_code 0 "$exit_code" "即使依赖未安装，构建也应该成功"
    assert_dir_exists "services/admin/node_modules" "应该自动安装依赖"
    assert_dir_exists "services/admin/dist" "应该生成构建产物"
)

# 测试 3: 输出目录
echo ""
echo "测试组 3: 输出目录"
(
    cd "$PROJECT_ROOT"
    cleanup
    
    # 执行构建
    set +e
    just build-admin-local > /dev/null 2>&1
    exit_code=$?
    set -e
    
    assert_exit_code 0 "$exit_code" "构建应该成功"
    assert_dir_exists "services/admin/dist" "应该输出到 services/admin/dist 目录"
    
    # 检查典型的前端构建产物
    assert_true "[ -n \"$(find services/admin/dist -name '*.js' -o -name '*.css')\" ]" "应该包含 JS 或 CSS 文件"
)

# 测试 4: 构建失败情况（模拟）
echo ""
echo "测试组 4: 构建失败情况"
(
    cd "$PROJECT_ROOT"
    cleanup
    
    # 临时破坏 package.json
    TEMP_FILE="services/admin/package_backup.json"
    cp services/admin/package.json "$TEMP_FILE"
    echo "invalid json" > services/admin/package.json
    
    # 执行构建（应该失败）
    set +e
    just build-admin-local > /dev/null 2>&1
    exit_code=$?
    set -e
    
    # 恢复 package.json
    mv "$TEMP_FILE" services/admin/package.json
    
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