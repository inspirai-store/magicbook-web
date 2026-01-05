#!/usr/bin/env bash

# cache_status.sh
# 显示层级缓存使用情况

set -euo pipefail

LAYER_CACHE_FILE="$(pwd)/.layer-cache.json"

echo "📊 Docker 层级缓存状态"
echo "=========================="

# 检查缓存文件是否存在
if [ ! -f "$LAYER_CACHE_FILE" ]; then
    echo "⚠️  缓存文件不存在: $LAYER_CACHE_FILE"
    echo "提示：运行一次分层构建后才会生成缓存文件"
    exit 0
fi

# 检查是否安装 jq
if ! command -v jq >/dev/null 2>&1; then
    echo "⚠️  未安装 jq，无法解析缓存文件"
    echo "安装命令: brew install jq (macOS) 或 apt install jq (Linux)"
    exit 1
fi

# 显示缓存内容
echo ""
echo "缓存记录:"
jq -r 'to_entries[] | "\(.key):\n  base: \(.value.base.hash // "无缓存")\n  deps: \(.value.deps.hash // "无缓存")\n  build: \(.value.build.hash // "无缓存")"' "$LAYER_CACHE_FILE" 2>/dev/null || echo "{}"

echo ""
echo "缓存镜像列表:"
echo "=========================="

# 列出所有带有层级标签的镜像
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
    docker images "$REPO" --format "table {{.Tag}}\t{{.Size}}\t{{.CreatedAt}}" 2>/dev/null | grep -E "(base-|deps-|build-)" || echo "  无缓存镜像"
done

echo ""
echo "💡 提示: 使用 'just cache-clean [SERVICE]' 清理过期缓存"
