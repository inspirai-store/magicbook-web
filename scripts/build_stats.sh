#!/usr/bin/env bash

# build_stats.sh
# 显示构建性能统计和缓存使用情况

set -euo pipefail

LAYER_CACHE_FILE="$(pwd)/.layer-cache.json"

echo "📊 Docker 分层构建性能统计"
echo "=============================================="

# 检查缓存文件
if [ ! -f "$LAYER_CACHE_FILE" ]; then
    echo "⚠️  暂无构建统计数据"
    echo "提示：运行 'just build SERVICE ENV' 后才会生成统计"
    exit 0
fi

# 检查 jq
if ! command -v jq >/dev/null 2>&1; then
    echo "⚠️  未安装 jq，无法显示详细统计"
    exit 1
fi

echo ""
echo "📦 缓存镜像统计:"
echo "----------------------------------------------"

for service in api h5 admin; do
    case "$service" in
        api)
            REPO="yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api"
            ;;
        h5)
            REPO="yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-h5"
            ;;
        admin)
            REPO="yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-admin"
            ;;
    esac

    echo ""
    echo "$service 服务:"

    # 统计缓存镜像数量
    base_count=$(docker images "$REPO" --format "{{.Tag}}" | grep -c "^base-" || echo "0")
    deps_count=$(docker images "$REPO" --format "{{.Tag}}" | grep -c "^deps-" || echo "0")
    build_count=$(docker images "$REPO" --format "{{.Tag}}" | grep -c "^build-" || echo "0")

    total_count=$((base_count + deps_count + build_count))

    echo "  基础层缓存: $base_count 个"
    echo "  依赖层缓存: $deps_count 个"
    echo "  构建层缓存: $build_count 个"
    echo "  总计: $total_count 个"

    # 计算缓存镜像总大小
    if [ $total_count -gt 0 ]; then
        total_size=$(docker images "$REPO" --format "{{.Tag}} {{.Size}}" | grep -E "(base-|deps-|build-)" | awk '{print $2}' | sed 's/MB//g' | awk '{s+=$1} END {printf "%.0fMB", s}')

        echo "  总大小: ~$total_size"
    fi
done

echo ""
echo "=============================================="
echo ""
echo "💡 提示:"
echo "  • 使用 'just cache-status' 查看详细缓存状态"
echo "  • 使用 'just cache-clean SERVICE' 清理过期缓存"
echo "  • 使用 'just build SERVICE ENV' 构建服务"
