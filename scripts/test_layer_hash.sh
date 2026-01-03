#!/usr/bin/env bash

# test_layer_hash.sh
# 测试版本的层级 hash 计算脚本
# 用于验证镜像库叠加构建的核心概念

set -euo pipefail

# 检查参数
if [ $# -ne 2 ]; then
    echo "用法: $0 SERVICE LAYER_TYPE" >&2
    echo "服务: api, h5, admin" >&2
    echo "层级: base, deps, build" >&2
    echo "示例: $0 api deps" >&2
    exit 1
fi

SERVICE="$1"
LAYER_TYPE="$2"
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

# 根据层级类型计算不同的 hash
case "$LAYER_TYPE" in
    base)
        # 基础层：基于 Dockerfile 中的基础部分
        if [ -f "$SERVICE_DIR/Dockerfile" ]; then
            # 提取 Dockerfile 中基础层相关的内容
            # 这里简化为整个 Dockerfile 的 hash，实际应该只包含基础层部分
            hash=$(cat "$SERVICE_DIR/Dockerfile" | git hash-object --stdin)
        else
            echo "错误：找不到 Dockerfile: $SERVICE_DIR/Dockerfile" >&2
            exit 1
        fi
        ;;
    deps)
        # 依赖层：基于依赖文件
        if [[ "$SERVICE" == "api" ]]; then
            # Go 服务：基于 go.mod 和 go.sum
            if [ -f "$SERVICE_DIR/go.mod" ] && [ -f "$SERVICE_DIR/go.sum" ]; then
                hash=$(cat "$SERVICE_DIR/go.mod" "$SERVICE_DIR/go.sum" | git hash-object --stdin)
            else
                echo "错误：找不到 Go 依赖文件: $SERVICE_DIR/go.mod 或 $SERVICE_DIR/go.sum" >&2
                exit 1
            fi
        else
            # 前端服务：基于 package.json 和 yarn.lock
            if [ -f "$SERVICE_DIR/package.json" ]; then
                files_to_hash="$SERVICE_DIR/package.json"
                if [ -f "$SERVICE_DIR/yarn.lock" ]; then
                    files_to_hash="$files_to_hash $SERVICE_DIR/yarn.lock"
                fi
                hash=$(cat $files_to_hash | git hash-object --stdin)
            else
                echo "错误：找不到前端依赖文件: $SERVICE_DIR/package.json" >&2
                exit 1
            fi
        fi
        ;;
    build)
        # 构建层：复用现有的 service_hash.sh 逻辑
        SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
        SERVICE_HASH_SCRIPT="$SCRIPT_DIR/service_hash.sh"
        
        if [ -x "$SERVICE_HASH_SCRIPT" ]; then
            hash=$("$SERVICE_HASH_SCRIPT" "$SERVICE")
        else
            echo "错误：找不到 service_hash.sh 脚本" >&2
            exit 1
        fi
        ;;
    *)
        echo "错误：无效的层级类型 '$LAYER_TYPE'" >&2
        echo "支持的层级类型：base, deps, build" >&2
        exit 1
        ;;
esac

# 输出 hash（截取前12位用于标签）
echo "${hash:0:12}"