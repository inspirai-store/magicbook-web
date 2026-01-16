#!/usr/bin/env bash

# layered_build.sh
# 分层构建管理脚本
# 实现智能缓存检查和分层构建逻辑

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAYER_HASH_SCRIPT="$SCRIPT_DIR/layer_hash.sh"
IMAGE_TAG_SCRIPT="$SCRIPT_DIR/get_image_tag.sh"
GIT_VERSION_SCRIPT="$SCRIPT_DIR/get_git_version.sh"
LAYER_CACHE_FILE="$(pwd)/.layer-cache.json"

# 检查参数
if [ $# -lt 2 ]; then
    echo "用法: $0 SERVICE ENV [--force-rebuild]" >&2
    echo "示例: $0 api test" >&2
    echo "      $0 api test --force-rebuild" >&2
    exit 1
fi

SERVICE="$1"
ENV="$2"
FORCE_REBUILD="${3:-}"

# 验证参数
if [[ ! "$SERVICE" =~ ^(api|h5|admin)$ ]]; then
    echo "错误：无效的服务参数 '$SERVICE'" >&2
    exit 1
fi

if [[ ! "$ENV" =~ ^(test|uat|prod)$ ]]; then
    echo "错误：无效的环境参数 '$ENV'" >&2
    exit 1
fi

# API URL 映射（用于 H5 构建）
declare -A API_URLS=(
    ["test"]="https://book-api.inner.inspirai.store"
    ["uat"]="https://book-api.uat.yunizeni.com"
    ["prod"]="https://book-api.yunizeni.com"
)

# 检查必要的脚本
for script in "$LAYER_HASH_SCRIPT" "$IMAGE_TAG_SCRIPT" "$GIT_VERSION_SCRIPT"; do
    if [ ! -x "$script" ]; then
        echo "错误：找不到或无法执行脚本 $script" >&2
        exit 1
    fi
done

# 初始化缓存文件
init_layer_cache() {
    if [ ! -f "$LAYER_CACHE_FILE" ]; then
        echo '{}' > "$LAYER_CACHE_FILE"
    fi
}

# 读取缓存信息
get_layer_cache() {
    local service="$1"
    local layer="$2"

    if [ -f "$LAYER_CACHE_FILE" ]; then
        # 使用 jq 读取 JSON，如果不存在 jq 则返回空
        if command -v jq >/dev/null 2>&1; then
            jq -r ".${service}.${layer} // empty" "$LAYER_CACHE_FILE" 2>/dev/null || echo ""
        else
            echo "警告：未安装 jq，缓存功能受限" >&2
            echo ""
        fi
    fi
}

# 更新缓存信息
update_layer_cache() {
    local service="$1"
    local layer="$2"
    local hash="$3"
    local tag="$4"

    if command -v jq >/dev/null 2>&1; then
        local timestamp=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
        local temp_file="${LAYER_CACHE_FILE}.tmp"

        # 使用 jq 更新 JSON
        jq --arg s "$service" \
           --arg l "$layer" \
           --arg h "$hash" \
           --arg t "$tag" \
           --arg ts "$timestamp" \
           '.[$s][$l] = {hash: $h, tag: $t, created: $ts}' \
           "$LAYER_CACHE_FILE" > "$temp_file" && mv "$temp_file" "$LAYER_CACHE_FILE"
    fi
}

# 检查镜像是否存在（本地或远程）
image_exists() {
    local tag="$1"
    # 先检查本地镜像
    if docker images --format "{{.Repository}}:{{.Tag}}" | grep -q "^${tag}$"; then
        return 0
    fi
    # 再检查远程镜像
    if docker manifest inspect "$tag" >/dev/null 2>&1; then
        return 0
    fi
    return 1
}

# 开始构建流程
echo "🚀 开始分层构建 $SERVICE 服务 (环境: $ENV)"

# 初始化缓存
init_layer_cache

# 获取 Git 版本号
GIT_VERSION=$("$GIT_VERSION_SCRIPT")
echo "📌 Git 版本: $GIT_VERSION"

# 生成镜像标签（基于内容 hash，类似 Bazel content-addressable 方式）
IMAGE_TAG=$("$IMAGE_TAG_SCRIPT" "$SERVICE" "$ENV")
echo "📌 镜像标签: $IMAGE_TAG (基于内容 hash)"

# 设置镜像仓库
case "$SERVICE" in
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

# 设置服务特定的构建参数
BUILD_ARGS=""
if [[ "$SERVICE" == "h5" ]]; then
    API_URL="${API_URLS[$ENV]}"
    BUILD_ARGS="--build-arg VITE_API_URL=$API_URL"
    echo "📡 API URL: $API_URL"
fi

# 最终镜像标签
FINAL_TAG="${REPO}:${IMAGE_TAG}"
echo "🏷️  最终镜像标签: $FINAL_TAG"

# 计算各层级的 hash
echo "🔍 计算层级 hash..."
BASE_HASH=$("$LAYER_HASH_SCRIPT" "$SERVICE" "base")
DEPS_HASH=$("$LAYER_HASH_SCRIPT" "$SERVICE" "deps")
BUILD_HASH=$("$LAYER_HASH_SCRIPT" "$SERVICE" "build")

echo "   基础层 hash: ${BASE_HASH:0:12}"
echo "   依赖层 hash: ${DEPS_HASH:0:12}"
echo "   构建层 hash: ${BUILD_HASH:0:12}"

# 生成层级缓存标签
BASE_TAG="${REPO}:base-${BASE_HASH:0:12}"
DEPS_TAG="${REPO}:deps-${DEPS_HASH:0:12}"
BUILD_TAG="${REPO}:build-${BUILD_HASH:0:12}"

echo "🏷️  层级缓存标签:"
echo "   基础层: ${BASE_TAG}"
echo "   依赖层: ${DEPS_TAG}"
echo "   构建层: ${BUILD_TAG}"

# 统计变量
CACHE_HIT=0
CACHE_MISS=0
BUILD_START_TIME=$(date +%s)

# 启用 Docker BuildKit
export DOCKER_BUILDKIT=1

# 构建基础层
echo ""
echo "📦 检查基础层缓存..."
if [[ "$FORCE_REBUILD" == "--force-rebuild" ]]; then
    echo "   🔨 强制重建基础层"
    CACHE_MISS=$((CACHE_MISS + 1))
    docker build $BUILD_ARGS --target base -t "$BASE_TAG" -f "services/$SERVICE/Dockerfile.layered" .
    update_layer_cache "$SERVICE" "base" "$BASE_HASH" "$BASE_TAG"
elif image_exists "$BASE_TAG"; then
    echo "   ✅ 使用基础层缓存"
    CACHE_HIT=$((CACHE_HIT + 1))
else
    echo "   🔨 构建基础层"
    CACHE_MISS=$((CACHE_MISS + 1))
    docker build $BUILD_ARGS --target base -t "$BASE_TAG" -f "services/$SERVICE/Dockerfile.layered" .
    update_layer_cache "$SERVICE" "base" "$BASE_HASH" "$BASE_TAG"
fi

# 构建依赖层
echo ""
echo "📦 检查依赖层缓存..."
if [[ "$FORCE_REBUILD" == "--force-rebuild" ]]; then
    echo "   🔨 强制重建依赖层"
    CACHE_MISS=$((CACHE_MISS + 1))
    docker build $BUILD_ARGS --target deps -t "$DEPS_TAG" -f "services/$SERVICE/Dockerfile.layered" .
    update_layer_cache "$SERVICE" "deps" "$DEPS_HASH" "$DEPS_TAG"
elif image_exists "$DEPS_TAG"; then
    echo "   ✅ 使用依赖层缓存"
    CACHE_HIT=$((CACHE_HIT + 1))
else
    echo "   🔨 构建依赖层"
    CACHE_MISS=$((CACHE_MISS + 1))
    docker build $BUILD_ARGS --target deps -t "$DEPS_TAG" -f "services/$SERVICE/Dockerfile.layered" .
    update_layer_cache "$SERVICE" "deps" "$DEPS_HASH" "$DEPS_TAG"
fi

# 构建构建层
echo ""
echo "📦 检查构建层缓存..."
if [[ "$FORCE_REBUILD" == "--force-rebuild" ]]; then
    echo "   🔨 强制重建构建层"
    CACHE_MISS=$((CACHE_MISS + 1))
    docker build $BUILD_ARGS --target builder -t "$BUILD_TAG" -f "services/$SERVICE/Dockerfile.layered" .
    update_layer_cache "$SERVICE" "build" "$BUILD_HASH" "$BUILD_TAG"
elif image_exists "$BUILD_TAG"; then
    echo "   ✅ 使用构建层缓存"
    CACHE_HIT=$((CACHE_HIT + 1))
else
    echo "   🔨 构建构建层"
    CACHE_MISS=$((CACHE_MISS + 1))
    docker build $BUILD_ARGS --target builder -t "$BUILD_TAG" -f "services/$SERVICE/Dockerfile.layered" .
    update_layer_cache "$SERVICE" "build" "$BUILD_HASH" "$BUILD_TAG"
fi

# 构建最终运行时镜像
echo ""
echo "📦 构建最终运行时镜像..."
docker build $BUILD_ARGS -t "$FINAL_TAG" -f "services/$SERVICE/Dockerfile.layered" .

BUILD_END_TIME=$(date +%s)
BUILD_DURATION=$((BUILD_END_TIME - BUILD_START_TIME))

# 记录构建统计
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STATS_SCRIPT="$SCRIPT_DIR/record_build_stats.sh"

if [ -x "$STATS_SCRIPT" ]; then
    # 将重建的层数组转换为逗号分隔的字符串
    LAYERS_REBUILT_STR=""
    if [ $CACHE_MISS -gt 0 ]; then
        LAYERS_REBUILT_STR="[\"base\",\"deps\",\"builder\"]"  # 简化处理
    else
        LAYERS_REBUILT_STR="[]"
    fi

    "$STATS_SCRIPT" "$SERVICE" "$ENV" "$BUILD_DURATION" "$CACHE_HIT" "$CACHE_MISS" "$LAYERS_REBUILT_STR" 2>/dev/null || true
fi

echo ""
echo "✅ 分层构建完成！"
echo "📦 最终镜像: $FINAL_TAG"
echo ""
echo "📊 构建统计:"
echo "   缓存命中: $CACHE_HIT 层"
echo "   缓存未命中: $CACHE_MISS 层"
echo "   构建时间: ${BUILD_DURATION}s"

if [ $CACHE_HIT -gt 0 ]; then
    ESTIMATED_TIME_SAVED=$((CACHE_HIT * 120))
    echo "   预估节省: ~${ESTIMATED_TIME_SAVED}s (基于平均每层2分钟)"
fi

# 显示镜像信息（最近的几个）
echo ""
echo "📊 最近构建的镜像:"
docker images "$REPO" --format "table {{.Repository}}\t{{.Tag}}\t{{.Size}}\t{{.CreatedAt}}" | head -6

# 输出最终标签供其他脚本使用
echo "$FINAL_TAG"
