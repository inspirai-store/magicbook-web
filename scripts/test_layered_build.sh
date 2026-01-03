#!/usr/bin/env bash

# test_layered_build.sh
# 测试版本的分层构建脚本
# 用于验证镜像库叠加构建的核心概念

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAYER_HASH_SCRIPT="$SCRIPT_DIR/test_layer_hash.sh"
SERVICE_TAG_SCRIPT="$SCRIPT_DIR/update_service_tag.sh"
GIT_VERSION_SCRIPT="$SCRIPT_DIR/get_git_version.sh"

# 检查参数
if [ $# -lt 2 ]; then
    echo "用法: $0 SERVICE ENV [--force-rebuild]" >&2
    echo "示例: $0 api test" >&2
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

# 检查必要的脚本
for script in "$LAYER_HASH_SCRIPT" "$SERVICE_TAG_SCRIPT" "$GIT_VERSION_SCRIPT"; do
    if [ ! -x "$script" ]; then
        echo "错误：找不到脚本 $script" >&2
        exit 1
    fi
done

echo "🚀 开始分层构建测试 $SERVICE 服务 (环境: $ENV)"

# 获取 Git 版本号
GIT_VERSION=$("$GIT_VERSION_SCRIPT")
echo "📌 Git 版本: $GIT_VERSION"

# 更新服务版本号
SERVICE_TAG=$("$SERVICE_TAG_SCRIPT" "$SERVICE")
echo "📌 服务版本: $SERVICE_TAG"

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

# 最终镜像标签
FINAL_TAG="${REPO}:${GIT_VERSION}-${ENV}-${SERVICE_TAG}"
echo "🏷️  最终镜像标签: $FINAL_TAG"

# 计算各层级的 hash
echo "🔍 计算层级 hash..."
BASE_HASH=$("$LAYER_HASH_SCRIPT" "$SERVICE" "base")
DEPS_HASH=$("$LAYER_HASH_SCRIPT" "$SERVICE" "deps")
BUILD_HASH=$("$LAYER_HASH_SCRIPT" "$SERVICE" "build")

echo "   基础层 hash: $BASE_HASH"
echo "   依赖层 hash: $DEPS_HASH"
echo "   构建层 hash: $BUILD_HASH"

# 生成层级缓存标签
BASE_TAG="${REPO}:base-${BASE_HASH}"
DEPS_TAG="${REPO}:deps-${DEPS_HASH}"
BUILD_TAG="${REPO}:build-${BUILD_HASH}"

echo "🏷️  层级缓存标签:"
echo "   基础层: $BASE_TAG"
echo "   依赖层: $DEPS_TAG"
echo "   构建层: $BUILD_TAG"

# 启用 Docker BuildKit
export DOCKER_BUILDKIT=1

# 检查缓存并构建各层级
echo "🔨 开始分层构建..."

# 构建基础层
echo "📦 构建基础层..."
if [[ "$FORCE_REBUILD" == "--force-rebuild" ]] || ! docker manifest inspect "$BASE_TAG" >/dev/null 2>&1; then
    echo "   重建基础层"
    docker build --target base -t "$BASE_TAG" -f services/$SERVICE/Dockerfile.layered .
else
    echo "   ✅ 使用基础层缓存"
fi

# 构建依赖层
echo "📦 构建依赖层..."
if [[ "$FORCE_REBUILD" == "--force-rebuild" ]] || ! docker manifest inspect "$DEPS_TAG" >/dev/null 2>&1; then
    echo "   重建依赖层"
    docker build --target deps -t "$DEPS_TAG" -f services/$SERVICE/Dockerfile.layered .
else
    echo "   ✅ 使用依赖层缓存"
fi

# 构建构建层
echo "📦 构建构建层..."
if [[ "$FORCE_REBUILD" == "--force-rebuild" ]] || ! docker manifest inspect "$BUILD_TAG" >/dev/null 2>&1; then
    echo "   重建构建层"
    docker build --target builder -t "$BUILD_TAG" -f services/$SERVICE/Dockerfile.layered .
else
    echo "   ✅ 使用构建层缓存"
fi

# 构建最终运行时镜像
echo "📦 构建运行时层..."
docker build --target runtime -t "$FINAL_TAG" -f services/$SERVICE/Dockerfile.layered .

echo "✅ 分层构建完成！"
echo "📦 最终镜像: $FINAL_TAG"

# 显示镜像信息
echo "📊 镜像信息:"
docker images "$REPO" --format "table {{.Repository}}\t{{.Tag}}\t{{.Size}}\t{{.CreatedAt}}" | head -5

# 输出最终标签供其他脚本使用
echo "$FINAL_TAG"