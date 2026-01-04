#!/usr/bin/env bash

# test_build_comparison.sh
# 对比传统构建和分层构建的性能
# 用于验证镜像库叠加构建的性能改进效果

set -euo pipefail

SERVICE="${1:-api}"
ENV="${2:-test}"

echo "======================================================================"
echo "  Docker 镜像构建性能对比测试"
echo "  服务: $SERVICE"
echo "  环境: $ENV"
echo "======================================================================"

# 清理现有镜像（可选）
echo "🧹 清理现有测试镜像..."
docker images | grep "$SERVICE" | grep -E "(test|layered)" | awk '{print $3}' | xargs -r docker rmi -f 2>/dev/null || true

echo ""
echo "=== 📊 测试 1: 传统构建（基准测试） ==="
echo "构建命令: just build $SERVICE $ENV"
echo "开始时间: $(date)"

# 记录传统构建时间
TRADITIONAL_START=$(date +%s)
if just build "$SERVICE" "$ENV"; then
    TRADITIONAL_END=$(date +%s)
    TRADITIONAL_TIME=$((TRADITIONAL_END - TRADITIONAL_START))
    echo "✅ 传统构建完成，耗时: ${TRADITIONAL_TIME}秒"
else
    echo "❌ 传统构建失败"
    exit 1
fi

echo ""
echo "=== 📊 测试 2: 分层构建（首次构建，无缓存） ==="
echo "构建命令: ./scripts/test_layered_build.sh $SERVICE $ENV --force-rebuild"
echo "开始时间: $(date)"

# 记录分层构建首次时间
LAYERED_FIRST_START=$(date +%s)
if LAYERED_IMAGE=$(./scripts/test_layered_build.sh "$SERVICE" "$ENV" --force-rebuild); then
    LAYERED_FIRST_END=$(date +%s)
    LAYERED_FIRST_TIME=$((LAYERED_FIRST_END - LAYERED_FIRST_START))
    echo "✅ 分层构建（首次）完成，耗时: ${LAYERED_FIRST_TIME}秒"
else
    echo "❌ 分层构建（首次）失败"
    exit 1
fi

echo ""
echo "=== 📊 测试 3: 分层构建（无变更，全缓存） ==="
echo "构建命令: ./scripts/test_layered_build.sh $SERVICE $ENV"
echo "开始时间: $(date)"

# 记录分层构建缓存时间
LAYERED_CACHE_START=$(date +%s)
if ./scripts/test_layered_build.sh "$SERVICE" "$ENV" >/dev/null; then
    LAYERED_CACHE_END=$(date +%s)
    LAYERED_CACHE_TIME=$((LAYERED_CACHE_END - LAYERED_CACHE_START))
    echo "✅ 分层构建（缓存）完成，耗时: ${LAYERED_CACHE_TIME}秒"
else
    echo "❌ 分层构建（缓存）失败"
    exit 1
fi

echo ""
echo "=== 📊 测试 4: 分层构建（代码变更，部分缓存） ==="
echo "模拟代码变更..."

# 备份原文件并添加测试变更
if [[ "$SERVICE" == "api" ]]; then
    MAIN_FILE="services/$SERVICE/cmd/$SERVICE/main.go"
elif [[ "$SERVICE" == "h5" || "$SERVICE" == "admin" ]]; then
    MAIN_FILE="services/$SERVICE/src/main.ts"
    # 如果没有 main.ts，尝试其他常见的入口文件
    if [ ! -f "$MAIN_FILE" ]; then
        MAIN_FILE="services/$SERVICE/src/App.tsx"
    fi
    if [ ! -f "$MAIN_FILE" ]; then
        MAIN_FILE="services/$SERVICE/src/index.tsx"
    fi
    if [ ! -f "$MAIN_FILE" ]; then
        MAIN_FILE="services/$SERVICE/package.json"
    fi
else
    MAIN_FILE=""
fi

if [ -n "$MAIN_FILE" ] && [ -f "$MAIN_FILE" ]; then
    cp "$MAIN_FILE" "$MAIN_FILE.backup"
    if [[ "$SERVICE" == "api" ]]; then
        echo "// Performance test change - $(date)" >> "$MAIN_FILE"
    else
        echo "/* Performance test change - $(date) */" >> "$MAIN_FILE"
    fi
    echo "已添加测试变更到 $MAIN_FILE"
else
    echo "⚠️  找不到主文件，跳过代码变更测试"
    MAIN_FILE=""
fi

if [ -n "$MAIN_FILE" ]; then
    echo "构建命令: ./scripts/test_layered_build.sh $SERVICE $ENV"
    echo "开始时间: $(date)"

    # 记录分层构建部分重建时间
    LAYERED_PARTIAL_START=$(date +%s)
    if ./scripts/test_layered_build.sh "$SERVICE" "$ENV" >/dev/null; then
        LAYERED_PARTIAL_END=$(date +%s)
        LAYERED_PARTIAL_TIME=$((LAYERED_PARTIAL_END - LAYERED_PARTIAL_START))
        echo "✅ 分层构建（部分重建）完成，耗时: ${LAYERED_PARTIAL_TIME}秒"
    else
        echo "❌ 分层构建（部分重建）失败"
    fi

    # 恢复原文件
    mv "$MAIN_FILE.backup" "$MAIN_FILE"
    echo "已恢复原文件"
else
    LAYERED_PARTIAL_TIME="N/A"
fi

echo ""
echo "======================================================================"
echo "  📈 性能对比结果"
echo "======================================================================"

printf "%-25s %10s %15s %15s\n" "构建类型" "耗时(秒)" "相对传统构建" "时间节省"
echo "----------------------------------------------------------------------"
printf "%-25s %10d %15s %15s\n" "传统构建" "$TRADITIONAL_TIME" "100%" "0%"
printf "%-25s %10d %15.1f%% %15.1f%%\n" "分层构建(首次)" "$LAYERED_FIRST_TIME" \
    "$(echo "scale=1; $LAYERED_FIRST_TIME * 100 / $TRADITIONAL_TIME" | bc)" \
    "$(echo "scale=1; ($TRADITIONAL_TIME - $LAYERED_FIRST_TIME) * 100 / $TRADITIONAL_TIME" | bc)"
printf "%-25s %10d %15.1f%% %15.1f%%\n" "分层构建(缓存)" "$LAYERED_CACHE_TIME" \
    "$(echo "scale=1; $LAYERED_CACHE_TIME * 100 / $TRADITIONAL_TIME" | bc)" \
    "$(echo "scale=1; ($TRADITIONAL_TIME - $LAYERED_CACHE_TIME) * 100 / $TRADITIONAL_TIME" | bc)"

if [ "$LAYERED_PARTIAL_TIME" != "N/A" ]; then
    printf "%-25s %10d %15.1f%% %15.1f%%\n" "分层构建(部分重建)" "$LAYERED_PARTIAL_TIME" \
        "$(echo "scale=1; $LAYERED_PARTIAL_TIME * 100 / $TRADITIONAL_TIME" | bc)" \
        "$(echo "scale=1; ($TRADITIONAL_TIME - $LAYERED_PARTIAL_TIME) * 100 / $TRADITIONAL_TIME" | bc)"
fi

echo ""
echo "=== 📊 镜像对比 ==="
echo "镜像大小对比:"
docker images | grep -E "(yuni-magicbook-$SERVICE|test)" | head -5

echo ""
echo "=== 🎯 测试结论 ==="
CACHE_IMPROVEMENT=$(echo "scale=1; ($TRADITIONAL_TIME - $LAYERED_CACHE_TIME) * 100 / $TRADITIONAL_TIME" | bc)
echo "缓存构建性能提升: ${CACHE_IMPROVEMENT}%"

if (( $(echo "$CACHE_IMPROVEMENT >= 70" | bc -l) )); then
    echo "✅ 测试成功！缓存构建性能提升达到预期目标 (≥70%)"
else
    echo "⚠️  缓存构建性能提升未达到预期目标 (70%)，需要进一步优化"
fi

echo ""
echo "=== 📝 下一步建议 ==="
if (( $(echo "$CACHE_IMPROVEMENT >= 70" | bc -l) )); then
    echo "1. 扩展测试到其他服务 (H5, Admin)"
    echo "2. 集成到正式的 Justfile 中"
    echo "3. 实施完整的缓存管理功能"
else
    echo "1. 分析性能瓶颈"
    echo "2. 优化 Dockerfile 分层策略"
    echo "3. 检查缓存机制实现"
fi

echo ""
echo "测试完成时间: $(date)"
echo "======================================================================"