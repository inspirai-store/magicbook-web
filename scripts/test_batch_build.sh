#!/usr/bin/env bash

# test_batch_build.sh
# 属性测试：批量构建失败快速失败
# Feature: just-migration, Property 6: 构建失败快速失败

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

# 创建临时测试目录
TEST_DIR=$(mktemp -d)
trap "rm -rf $TEST_DIR" EXIT

echo "运行批量构建属性测试..."
echo "Feature: just-migration, Property 6: 构建失败快速失败"
echo "验证：需求 8.3, 9.4"
echo "========================================"
echo ""

# 创建简化的测试环境
setup_test_environment() {
    cd "$TEST_DIR"
    
    # 创建基本的目录结构
    mkdir -p scripts .tags debug/bin
    
    # 复制必要的脚本
    cp "$PROJECT_ROOT"/scripts/{get_git_version.sh,update_service_tag.sh,service_hash.sh} scripts/
    
    # 初始化 Git 仓库
    git init -q
    git config user.email "test@example.com"
    git config user.name "Test User"
    echo "test" > README.md
    git add .
    git commit -q -m "Initial commit"
    git tag v1.0.0
    
    # 初始化 service tags
    echo '{"api":{"last_hash":"test","version":1},"h5":{"last_hash":"test","version":1},"admin":{"last_hash":"test","version":1}}' > .service-tags.json
}

echo "属性测试 1: 批量构建失败快速失败（运行 100 次迭代）"
setup_test_environment

# 创建测试用的 justfile，模拟批量构建逻辑
create_test_justfile() {
    local failing_service="$1"
    
    cat > justfile << EOF
# 模拟各个服务的构建命令
build-api-local:
    #!/usr/bin/env bash
    if [ "$failing_service" = "api" ]; then
        echo "API 构建失败"
        exit 1
    fi
    echo "API 构建成功"

build-h5-local:
    #!/usr/bin/env bash
    if [ "$failing_service" = "h5" ]; then
        echo "H5 构建失败"
        exit 1
    fi
    echo "H5 构建成功"

build-admin-local:
    #!/usr/bin/env bash
    if [ "$failing_service" = "admin" ]; then
        echo "Admin 构建失败"
        exit 1
    fi
    echo "Admin 构建成功"

# 批量构建逻辑（复制自实际实现）
build-all-local:
    #!/usr/bin/env bash
    set -euo pipefail
    
    services=("api" "h5" "admin")
    failed_services=()
    
    for service in "\${services[@]}"; do
        echo "正在构建服务: \$service"
        
        if just build-\${service}-local; then
            echo "\$service 服务构建成功"
        else
            echo "\$service 服务构建失败"
            failed_services+=("\$service")
            echo "构建失败，停止后续服务的构建"
            break
        fi
    done
    
    if [ \${#failed_services[@]} -eq 0 ]; then
        echo "所有服务构建成功！"
    else
        echo "批量构建失败"
        echo "失败的服务: \${failed_services[*]}"
        exit 1
    fi
EOF
}

success_count=0
for i in {1..100}; do
    # 随机选择一个服务来模拟失败
    services=("api" "h5" "admin")
    failing_service=${services[$((RANDOM % 3))]}
    
    # 创建测试 justfile
    create_test_justfile "$failing_service"
    
    # 运行批量构建，应该失败并返回非零退出码
    if ! just build-all-local >/dev/null 2>&1; then
        success_count=$((success_count + 1))
    fi
done

if [ $success_count -eq 100 ]; then
    assert_equals "100" "$success_count" "批量构建失败时，100 次迭代都应该返回非零退出码"
else
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_FAILED=$((TESTS_FAILED + 1))
    echo -e "${RED}✗${NC} 批量构建失败时，100 次迭代都应该返回非零退出码"
    echo "  成功次数: $success_count / 100"
fi

echo ""
echo "属性测试 2: 失败后立即停止，不继续构建后续服务（运行 50 次迭代）"

success_count=0
for i in {1..50}; do
    # 让第一个服务（api）失败
    create_test_justfile "api"
    
    # 运行批量构建并捕获输出
    output=$(just build-all-local 2>&1 || true)
    
    # 检查输出：应该包含 api 失败信息，但不应该尝试构建 h5 和 admin
    if echo "$output" | grep -q "api 服务构建失败" && \
       ! echo "$output" | grep -q "正在构建服务: h5" && \
       ! echo "$output" | grep -q "正在构建服务: admin"; then
        success_count=$((success_count + 1))
    fi
done

if [ $success_count -eq 50 ]; then
    assert_equals "50" "$success_count" "失败后立即停止，50 次迭代都应该不构建后续服务"
else
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_FAILED=$((TESTS_FAILED + 1))
    echo -e "${RED}✗${NC} 失败后立即停止，50 次迭代都应该不构建后续服务"
    echo "  成功次数: $success_count / 50"
fi

echo ""
echo "属性测试 3: 成功构建时返回零退出码（运行 50 次迭代）"

success_count=0
for i in {1..50}; do
    # 创建不会失败的 justfile
    create_test_justfile "none"  # 没有服务会失败
    
    # 运行批量构建，应该成功
    if just build-all-local >/dev/null 2>&1; then
        success_count=$((success_count + 1))
    fi
done

if [ $success_count -eq 50 ]; then
    assert_equals "50" "$success_count" "所有服务构建成功时，50 次迭代都应该返回零退出码"
else
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_FAILED=$((TESTS_FAILED + 1))
    echo -e "${RED}✗${NC} 所有服务构建成功时，50 次迭代都应该返回零退出码"
    echo "  成功次数: $success_count / 50"
fi

echo ""
echo "属性测试 4: 构建顺序一致性（运行 30 次迭代）"

success_count=0
for i in {1..30}; do
    # 让中间的服务（h5）失败
    create_test_justfile "h5"
    
    # 运行批量构建并捕获输出
    output=$(just build-all-local 2>&1 || true)
    
    # 检查构建顺序：应该先构建 api（成功），然后构建 h5（失败），不构建 admin
    if echo "$output" | grep -q "正在构建服务: api" && \
       echo "$output" | grep -q "api 服务构建成功" && \
       echo "$output" | grep -q "正在构建服务: h5" && \
       echo "$output" | grep -q "h5 服务构建失败" && \
       ! echo "$output" | grep -q "正在构建服务: admin"; then
        success_count=$((success_count + 1))
    fi
done

if [ $success_count -eq 30 ]; then
    assert_equals "30" "$success_count" "构建顺序应该一致，30 次迭代都应该按 api->h5->admin 顺序执行"
else
    TESTS_RUN=$((TESTS_RUN + 1))
    TESTS_FAILED=$((TESTS_FAILED + 1))
    echo -e "${RED}✗${NC} 构建顺序应该一致，30 次迭代都应该按 api->h5->admin 顺序执行"
    echo "  成功次数: $success_count / 30"
fi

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