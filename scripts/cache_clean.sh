#!/usr/bin/env bash

# cache_clean.sh
# 清理过期的层级缓存，支持保留策略

set -euo pipefail

# 默认保留最近 10 个缓存镜像
DEFAULT_KEEP_COUNT=10

# 显示帮助信息
show_help() {
    echo "用法: $0 [SERVICE] [OPTIONS]"
    echo ""
    echo "清理过期的 Docker 层级缓存镜像，支持保留策略"
    echo ""
    echo "参数:"
    echo "  SERVICE           要清理的服务 (api/h5/admin/all)，默认为 all"
    echo ""
    echo "选项:"
    echo "  --keep N          保留最近 N 个缓存镜像，默认 ${DEFAULT_KEEP_COUNT}"
    echo "  --older-than DAYS 清理超过 N 天的缓存"
    echo "  --dry-run         仅显示将要删除的镜像，不实际删除"
    echo "  --help, -h        显示此帮助信息"
    echo ""
    echo "示例:"
    echo "  $0                    # 清理所有服务，保留最近 ${DEFAULT_KEEP_COUNT} 个"
    echo "  $0 api                # 清理 api 服务，保留最近 ${DEFAULT_KEEP_COUNT} 个"
    echo "  $0 api --keep 5       # 清理 api 服务，保留最近 5 个"
    echo "  $0 --older-than 7     # 清理所有超过 7 天的缓存"
    echo "  $0 --dry-run          # 预览将要删除的镜像"
}

DRY_RUN=""
KEEP_COUNT=$DEFAULT_KEEP_COUNT
OLDER_THAN=""
SERVICES=()

# 解析参数
while [[ $# -gt 0 ]]; do
    case "$1" in
        --help|-h)
            show_help
            exit 0
            ;;
        --dry-run)
            DRY_RUN="--dry-run"
            shift
            ;;
        --keep)
            if [[ -n "${2:-}" ]] && [[ "$2" =~ ^[0-9]+$ ]]; then
                KEEP_COUNT="$2"
                shift 2
            else
                echo "错误：--keep 需要一个数字参数" >&2
                exit 1
            fi
            ;;
        --older-than)
            if [[ -n "${2:-}" ]] && [[ "$2" =~ ^[0-9]+$ ]]; then
                OLDER_THAN="$2"
                shift 2
            else
                echo "错误：--older-than 需要一个数字参数（天数）" >&2
                exit 1
            fi
            ;;
        api|h5|admin|all)
            if [[ "$1" == "all" ]]; then
                SERVICES=(api h5 admin)
            else
                SERVICES+=("$1")
            fi
            shift
            ;;
        *)
            echo "错误：未知参数 '$1'" >&2
            show_help
            exit 1
            ;;
    esac
done

# 如果没有指定服务，则处理所有服务
if [ ${#SERVICES[@]} -eq 0 ]; then
    SERVICES=(api h5 admin)
fi

echo "🧹 清理 Docker 层级缓存"
echo "=========================="

if [ -n "$OLDER_THAN" ]; then
    echo "策略: 清理超过 $OLDER_THAN 天的缓存"
else
    echo "策略: 保留最近 $KEEP_COUNT 个缓存镜像"
fi

if [ "$DRY_RUN" == "--dry-run" ]; then
    echo "模式: 预览（不实际删除）"
fi

DELETED_COUNT=0
KEPT_COUNT=0

for service in "${SERVICES[@]}"; do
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
    echo "处理 $service 服务..."

    # 获取所有层级缓存镜像及其创建时间
    # 格式: "TAG CREATED_AT_SECONDS SIZE"
    LAYER_INFO=$(docker images "$REPO" --format "{{.Tag}} {{.CreatedAt}} {{.Size}}" | grep -E "^(base-|deps-|build-)" || true)

    if [ -z "$LAYER_INFO" ]; then
        echo "  ✅ 无缓存镜像需要清理"
        continue
    fi

    # 转换为可处理的格式并排序
    declare -a TAGS_TO_DELETE
    declare -a TAGS_TO_KEEP

    while IFS= read -r line; do
        tag=$(echo "$line" | awk '{print $1}')
        created_str=$(echo "$line" | awk '{print $2, $3, $4, $5, $6}')
        size=$(echo "$line" | awk '{print $7}')

        # 转换创建时间为秒数
        if date -j -f "%Y-%m-%d %H:%M:%S %z" "$created_str" "+%s" >/dev/null 2>&1; then
            # macOS
            created_sec=$(date -j -f "%Y-%m-%d %H:%M:%S %z" "$created_str" "+%s" 2>/dev/null || echo "0")
        else
            # Linux
            created_sec=$(date -d "$created_str" "+%s" 2>/dev/null || echo "0")
        fi

        # 检查是否超过指定天数
        if [ -n "$OLDER_THAN" ] && [ "$created_sec" != "0" ]; then
            current_sec=$(date "+%s")
            age_days=$(( (current_sec - created_sec) / 86400 ))

            if [ $age_days -gt $OLDER_THAN ]; then
                TAGS_TO_DELETE+=("$tag ($size)")
                continue
            fi
        fi

        TAGS_TO_KEEP+=("$tag ($size)")
    done <<< "$LAYER_INFO"

    # 如果使用保留数量策略
    if [ -z "$OLDER_THAN" ]; then
        total_count=${#TAGS_TO_KEEP[@]}
        if [ $total_count -gt $KEEP_COUNT ]; then
            # 保留最近的，删除较早的
            delete_count=$((total_count - KEEP_COUNT))
            for ((i=0; i<delete_count; i++)); do
                TAGS_TO_DELETE+=("${TAGS_TO_KEEP[$i]}")
            done
            # 更新保留列表
            TAGS_TO_KEEP=("${TAGS_TO_KEEP:$delete_count}")
        fi
    fi

    # 执行清理
    if [ ${#TAGS_TO_DELETE[@]} -eq 0 ]; then
        echo "  ✅ 无需清理的缓存镜像"
        KEPT_COUNT=$((KEPT_COUNT + ${#TAGS_TO_KEEP[@]}))
    else
        echo "  将删除 ${#TAGS_TO_DELETE[@]} 个缓存镜像："
        for tag_info in "${TAGS_TO_DELETE[@]}"; do
            tag=$(echo "$tag_info" | awk '{print $1}')
            size=$(echo "$tag_info" | cut -d' ' -f2-)
            echo "    - $REPO:$tag ($size)"

            if [ "$DRY_RUN" != "--dry-run" ]; then
                if docker rmi "$REPO:$tag" >/dev/null 2>&1; then
                    DELETED_COUNT=$((DELETED_COUNT + 1))
                else
                    echo "      ⚠️  删除失败（可能被其他镜像引用）"
                fi
            fi
        done

        echo "  保留 ${#TAGS_TO_KEEP[@]} 个缓存镜像"
        KEPT_COUNT=$((KEPT_COUNT + ${#TAGS_TO_KEEP[@]}))
    fi
done

echo ""
echo "=========================="
if [ "$DRY_RUN" == "--dry-run" ]; then
    echo "🔍 预览完成"
    echo "将删除: $DELETED_COUNT 个缓存镜像"
    echo "将保留: $KEPT_COUNT 个缓存镜像"
    echo ""
    echo "运行 '$0 ${SERVICES[*]}' 执行实际清理"
else
    if [ $DELETED_COUNT -eq 0 ]; then
        echo "✅ 清理完成，未删除任何镜像"
    else
        echo "✅ 清理完成！"
        echo "删除: $DELETED_COUNT 个缓存镜像"
        echo "保留: $KEPT_COUNT 个缓存镜像"
    fi
fi

