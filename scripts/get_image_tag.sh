#!/usr/bin/env bash

# get_image_tag.sh
# 生成基于内容 hash 的镜像标签（类似 Bazel 的 content-addressable 方式）
# 格式: {ver}-{env}-{date}-{content_hash[:8]}
# 示例: 0.1.0-test-20260114-a6a0995c
#
# 特点：
# - 无状态：完全基于内容计算，不依赖外部状态文件
# - 幂等性：相同输入 → 相同 hash → 相同 tag
# - 可追溯：hash 直接对应构建输入内容

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVICE_HASH_SCRIPT="$SCRIPT_DIR/service_hash.sh"
GIT_VERSION_SCRIPT="$SCRIPT_DIR/get_git_version.sh"

# 检查参数
if [ $# -lt 2 ]; then
    echo "用法: $0 SERVICE ENV" >&2
    echo "示例: $0 api test" >&2
    echo "" >&2
    echo "输出格式: {ver}-{env}-{date}-{content_hash[:8]}" >&2
    echo "示例输出: 0.1.0-test-20260114-a6a0995c" >&2
    exit 1
fi

SERVICE="$1"
ENV="$2"

# 验证参数
if [[ ! "$SERVICE" =~ ^(api|h5|admin)$ ]]; then
    echo "错误：无效的服务参数 '$SERVICE'" >&2
    echo "支持的服务: api, h5, admin" >&2
    exit 1
fi

if [[ ! "$ENV" =~ ^(test|uat|prod)$ ]]; then
    echo "错误：无效的环境参数 '$ENV'" >&2
    echo "支持的环境: test, uat, prod" >&2
    exit 1
fi

# 检查必要脚本
for script in "$SERVICE_HASH_SCRIPT" "$GIT_VERSION_SCRIPT"; do
    if [ ! -x "$script" ]; then
        echo "错误：找不到或无法执行脚本 $script" >&2
        exit 1
    fi
done

# 获取各组件
GIT_VERSION=$("$GIT_VERSION_SCRIPT")
DATE_STR=$(date +%Y%m%d)
CONTENT_HASH=$("$SERVICE_HASH_SCRIPT" "$SERVICE")
SHORT_HASH="${CONTENT_HASH:0:8}"

# 输出最终 tag
echo "${GIT_VERSION}-${ENV}-${DATE_STR}-${SHORT_HASH}"
