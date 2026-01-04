#!/usr/bin/env bash

# get_git_version.sh
# 从 Git tag 获取当前项目版本号
# 如果没有 tag，返回 "0.0.1"
# 去除 "v" 前缀（如果存在）

set -euo pipefail

# 检查是否在 Git 仓库中
if ! git rev-parse --git-dir > /dev/null 2>&1; then
    echo "错误：不在 Git 仓库中" >&2
    exit 1
fi

# 获取最近的 Git tag
tag=$(git describe --tags --abbrev=0 2>/dev/null || echo "")

# 如果没有 tag，返回 0.0.0
if [ -z "$tag" ]; then
    echo "0.0.0"
    exit 0
fi

# 去除 "v" 前缀（如果存在）
version="${tag#v}"

echo "$version"
