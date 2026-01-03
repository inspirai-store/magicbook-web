#!/usr/bin/env bash

# service_hash.sh
# 计算服务目录的内容 hash
# 使用 git ls-tree 列出服务目录下所有文件的 Git 对象
# 提取所有文件的 hash 值并计算总 hash

set -euo pipefail

# 检查参数
if [ $# -ne 1 ]; then
    echo "用法: $0 SERVICE" >&2
    echo "示例: $0 api" >&2
    exit 1
fi

SERVICE="$1"
SERVICE_DIR="services/$SERVICE"

# 检查是否在 Git 仓库中
if ! git rev-parse --git-dir > /dev/null 2>&1; then
    echo "错误：不在 Git 仓库中" >&2
    exit 1
fi

# 检查服务目录是否存在
if [ ! -d "$SERVICE_DIR" ]; then
    echo "错误：服务目录不存在: $SERVICE_DIR" >&2
    exit 1
fi

# 使用 git ls-tree 列出服务目录下所有文件
# 提取所有文件的 hash 值
# 使用 git hash-object 计算总 hash
hash=$(git ls-tree -r HEAD "$SERVICE_DIR" 2>/dev/null | \
       awk '{print $3}' | \
       git hash-object --stdin)

# 如果 hash 为空（可能是新目录，还没有提交），使用特殊值
if [ -z "$hash" ]; then
    echo "错误：无法计算 hash，服务目录可能还没有提交到 Git" >&2
    exit 1
fi

echo "$hash"
