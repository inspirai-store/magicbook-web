#!/usr/bin/env bash

# update_service_tag.sh
# 更新服务版本号（仅在内容变化时）
# 1. 调用 service_hash.sh 计算当前 hash
# 2. 从 .service-tags.json 读取上次的 hash 和版本号
# 3. 比较 hash，决定是否递增版本号
# 4. 更新 .service-tags.json 文件
# 5. 将版本号写入 .tags/$SERVICE 文件

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVICE_HASH_SCRIPT="$SCRIPT_DIR/service_hash.sh"
SERVICE_TAGS_FILE=".service-tags.json"
TAGS_DIR=".tags"

# 检查参数
if [ $# -ne 1 ]; then
    echo "用法: $0 SERVICE" >&2
    echo "示例: $0 api" >&2
    exit 1
fi

SERVICE="$1"

# 检查 jq 是否安装
if ! command -v jq &> /dev/null; then
    echo "错误：未找到 jq，请先安装" >&2
    exit 1
fi

# 检查 service_hash.sh 是否存在
if [ ! -x "$SERVICE_HASH_SCRIPT" ]; then
    echo "错误：找不到 service_hash.sh 脚本" >&2
    exit 1
fi

# 计算当前 hash
current_hash=$("$SERVICE_HASH_SCRIPT" "$SERVICE")

# 初始化 .service-tags.json（如果不存在）
if [ ! -f "$SERVICE_TAGS_FILE" ]; then
    echo "{}" > "$SERVICE_TAGS_FILE"
fi

# 从 .service-tags.json 读取上次的 hash 和版本号
last_hash=$(jq -r ".\"$SERVICE\".last_hash // \"\"" "$SERVICE_TAGS_FILE")
last_version=$(jq -r ".\"$SERVICE\".version // 0" "$SERVICE_TAGS_FILE")

# 比较 hash，决定是否递增版本号
if [ "$current_hash" = "$last_hash" ]; then
    # Hash 相同，保持版本号不变
    new_version=$last_version
else
    # Hash 不同，版本号 +1
    new_version=$((last_version + 1))
fi

# 更新 .service-tags.json
jq ".\"$SERVICE\" = {\"last_hash\": \"$current_hash\", \"version\": $new_version}" \
   "$SERVICE_TAGS_FILE" > "$SERVICE_TAGS_FILE.tmp"
mv "$SERVICE_TAGS_FILE.tmp" "$SERVICE_TAGS_FILE"

# 创建 .tags 目录（如果不存在）
mkdir -p "$TAGS_DIR"

# 将版本号写入 .tags/$SERVICE 文件
echo "$new_version" > "$TAGS_DIR/$SERVICE"

# 输出版本号
echo "$new_version"
