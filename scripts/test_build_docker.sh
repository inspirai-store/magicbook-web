#!/usr/bin/env bash

# test_build_docker.sh
# 属性测试：just build SERVICE ENV (Docker 镜像构建)
# 属性 4：Docker 镜像标签格式一致性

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

echo "运行 Docker 镜像构建属性测试..."
echo "========================================"
echo ""

# 属性 4：Docker 镜像标签格式一致性
echo "属性 4：Docker 镜像标签格式一致性"
echo "验证：需求 3.3 - 镜像标签格式应为 {git-version}-{env}-{service-tag}"
echo ""

# 测试 1: 镜像标签格式正确性
echo "测试组 1: 镜像标签格式正确性"
(
    cd "$PROJECT_ROOT"
    
    # 构建镜像
    set +e
    OUTPUT=$(just build api test 2>&1)
    exit_code=$?
    set -e
    
    assert_exit_code 0 "$exit_code" "构建应该成功"
    
    # 提取镜像标签
    IMAGE_TAG=$(echo "$OUTPUT" | grep "镜像标签:" | sed 's/.*镜像标签: //' | sed 's/🏷️  //')
    
    # 验证标签格式
    # 格式应为: {repo}:{git-version}-{env}-{service-tag}
    # 例如: yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api:0.0.0-test-1
    
    # 提取标签部分（冒号后面）
    TAG_PART=$(echo "$IMAGE_TAG" | cut -d':' -f2)
    
    # 验证标签包含三个部分（用 - 分隔）
    PART_COUNT=$(echo "$TAG_PART" | tr '-' '\n' | wc -l | tr -d ' ')
    assert_true "[ $PART_COUNT -ge 3 ]" "标签应包含至少 3 个部分（git-version-env-service-tag）"
    
    # 提取环境部分（倒数第二个部分）
    ENV_PART=$(echo "$TAG_PART" | rev | cut -d'-' -f2 | rev)
    assert_true "[[ '$ENV_PART' == 'test' ]]" "标签应包含正确的环境 (test)"
    
    # 提取服务版本部分（最后一个部分）
    SERVICE_TAG=$(echo "$TAG_PART" | rev | cut -d'-' -f1 | rev)
    assert_true "[[ '$SERVICE_TAG' =~ ^[0-9]+$ ]]" "服务版本应为数字"
)

# 测试 2: 不同环境的标签格式
echo ""
echo "测试组 2: 不同环境的标签格式"
for ENV in test uat prod; do
    (
        cd "$PROJECT_ROOT"
        
        set +e
        OUTPUT=$(just build api "$ENV" 2>&1)
        exit_code=$?
        set -e
        
        assert_exit_code 0 "$exit_code" "构建 $ENV 环境应该成功"
        
        # 提取镜像标签
        IMAGE_TAG=$(echo "$OUTPUT" | grep "镜像标签:" | sed 's/.*镜像标签: //' | sed 's/🏷️  //')
        TAG_PART=$(echo "$IMAGE_TAG" | cut -d':' -f2)
        
        # 验证环境部分
        assert_true "[[ '$TAG_PART' == *'-$ENV-'* ]]" "标签应包含环境 $ENV"
    )
done

# 测试 3: 版本号基于 Git 提交
echo ""
echo "测试组 3: 版本号基于 Git 提交"
(
    cd "$PROJECT_ROOT"
    
    # 第一次构建
    set +e
    OUTPUT1=$(just build api test 2>&1)
    set -e
    
    IMAGE_TAG1=$(echo "$OUTPUT1" | grep "镜像标签:" | sed 's/.*镜像标签: //' | sed 's/🏷️  //')
    TAG_PART1=$(echo "$IMAGE_TAG1" | cut -d':' -f2)
    SERVICE_TAG1=$(echo "$TAG_PART1" | rev | cut -d'-' -f1 | rev)
    
    # 修改 API 代码（但不提交）
    MAIN_FILE="services/api/cmd/api/main.go"
    BACKUP_FILE="services/api/cmd/api/main.go.backup"
    cp "$MAIN_FILE" "$BACKUP_FILE"
    echo "// Test marker $(date +%s)" >> "$MAIN_FILE"
    
    # 第二次构建
    set +e
    OUTPUT2=$(just build api test 2>&1)
    set -e
    
    IMAGE_TAG2=$(echo "$OUTPUT2" | grep "镜像标签:" | sed 's/.*镜像标签: //' | sed 's/🏷️  //')
    TAG_PART2=$(echo "$IMAGE_TAG2" | cut -d':' -f2)
    SERVICE_TAG2=$(echo "$TAG_PART2" | rev | cut -d'-' -f1 | rev)
    
    # 恢复原文件
    mv "$BACKUP_FILE" "$MAIN_FILE"
    
    # 验证版本号不变（因为更改未提交）
    assert_true "[ $SERVICE_TAG2 -eq $SERVICE_TAG1 ]" "未提交的更改不应触发版本递增 (保持 $SERVICE_TAG1)"
    
    echo "  说明：版本号基于 Git 已提交内容，工作区修改不会触发递增"
)

# 测试 4: 无效参数验证
echo ""
echo "测试组 4: 无效参数验证"
(
    cd "$PROJECT_ROOT"
    
    # 测试无效服务
    set +e
    just build invalid test > /dev/null 2>&1
    exit_code=$?
    set -e
    
    assert_true "[ $exit_code -ne 0 ]" "无效服务名应该失败"
    
    # 测试无效环境
    set +e
    just build api invalid > /dev/null 2>&1
    exit_code=$?
    set -e
    
    assert_true "[ $exit_code -ne 0 ]" "无效环境名应该失败"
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
