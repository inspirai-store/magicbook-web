#!/usr/bin/env bash

# service_hash.sh
# 计算服务目录的内容 hash（基于文件内容，不依赖 git commit）
# 排除构建产物和依赖目录，只计算源代码的 hash

set -euo pipefail

# 检查参数
if [ $# -ne 1 ]; then
    echo "用法: $0 SERVICE" >&2
    echo "示例: $0 api" >&2
    exit 1
fi

SERVICE="$1"
SERVICE_DIR="services/$SERVICE"

# 检查服务目录是否存在
if [ ! -d "$SERVICE_DIR" ]; then
    echo "错误：服务目录不存在: $SERVICE_DIR" >&2
    exit 1
fi

# 排除的目录和文件模式
EXCLUDES=(
    "node_modules"
    "dist"
    ".turbo"
    ".next"
    "*.log"
    ".DS_Store"
    "coverage"
    ".nyc_output"
)

# 构建 find 排除参数
FIND_EXCLUDES=""
for pattern in "${EXCLUDES[@]}"; do
    FIND_EXCLUDES="$FIND_EXCLUDES -name '$pattern' -prune -o"
done

# 计算所有源文件的内容 hash
# 1. 找到所有文件（排除构建产物）
# 2. 按文件名排序（保证顺序一致）
# 3. 计算每个文件的 sha256
# 4. 合并所有 hash 再计算一次
hash=$(eval "find '$SERVICE_DIR' $FIND_EXCLUDES -type f -print" 2>/dev/null | \
       sort | \
       xargs -I{} shasum -a 256 {} 2>/dev/null | \
       shasum -a 256 | \
       awk '{print $1}')

# 如果 hash 为空，报错
if [ -z "$hash" ]; then
    echo "错误：无法计算 hash，服务目录可能为空" >&2
    exit 1
fi

echo "$hash"
