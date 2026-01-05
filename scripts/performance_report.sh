#!/usr/bin/env bash

# performance_report.sh
# 生成构建性能分析报告

set -euo pipefail

STATS_FILE="$(pwd)/.build-stats.json"

echo "📊 Docker 分层构建性能报告"
echo "========================================"

# 检查统计文件
if [ ! -f "$STATS_FILE" ]; then
    echo "⚠️  暂无构建统计数据"
    echo "提示：运行构建后会自动生成统计数据"
    exit 0
fi

# 检查 jq
if ! command -v jq >/dev/null 2>&1; then
    echo "⚠️  未安装 jq，无法生成报告"
    exit 1
fi

# 统计总览
TOTAL_BUILDS=$(jq '.builds | length' "$STATS_FILE")
if [ "$TOTAL_BUILDS" -eq 0 ]; then
    echo "⚠️  暂无构建记录"
    exit 0
fi

echo ""
echo "📈 统计总览"
echo "----------------------------------------------"
echo "总构建次数: $TOTAL_BUILDS"

# 按服务统计
echo ""
echo "🔧 按服务统计"
echo "----------------------------------------------"

for service in api h5 admin; do
    count=$(jq -r ".builds[] | select(.service==\"$service\") | .service" "$STATS_FILE" | wc -l | tr -d ' ')

    if [ "$count" -gt 0 ]; then
        avg_time=$(jq -r "[.builds[] | select(.service==\"$service\")] | .build_time | add / length" "$STATS_FILE")
        avg_cache_rate=$(jq -r "[.builds[] | select(.service==\"$service\")] | .cache_hit_rate | add / length" "$STATS_FILE")
        total_saved=$(jq -r "[.builds[] | select(.service==\"$service\")] | .time_saved | add" "$STATS_FILE")

        printf "%s 服务:\n" "$service"
        printf "  构建次数: %d\n" "$count"
        printf "  平均构建时间: %.1fs\n" "$avg_time"
        printf "  平均缓存命中率: %.1f%%\n" "$avg_cache_rate"
        printf "  累计节省时间: %.0fs (%.1fmin)\n" "$total_saved" "$(echo "$total_saved / 60" | bc -l)"
        echo ""
    fi
done

# 缓存效率分析
echo "💾 缓存效率分析"
echo "----------------------------------------------"

AVG_CACHE_HIT_RATE=$(jq -r '[.builds[] | .cache_hit_rate] | add / length' "$STATS_FILE")
TOTAL_TIME_SAVED=$(jq -r '[.builds[] | .time_saved] | add' "$STATS_FILE")

printf "整体平均缓存命中率: %.1f%%\n" "$AVG_CACHE_HIT_RATE"
printf "累计节省构建时间: %.0fs (%.1fmin)\n" "$TOTAL_TIME_SAVED" "$(echo "$TOTAL_TIME_SAVED / 60" | bc -l)"

# 最近 10 次构建
echo ""
echo "🕐 最近 10 次构建"
echo "----------------------------------------------"

jq -r '.builds[-10:] | reverse | .[] |
    "\(.timestamp) | \(.service)/\(.env) | \(.build_time)s | 缓存:\(.cache_hit_rate)%"' \
    "$STATS_FILE" 2>/dev/null | while IFS='|' read -r timestamp service_env time cache; do
    printf "%s | %-15s | %6s | %s\n" "$(echo $timestamp | cut -d'T' -f1 | tr 'T' ' ')" "$service_env" "$time" "$cache"
done

echo ""
echo "========================================"
echo ""
echo "💡 优化建议:"
echo ""

# 根据缓存命中率给出建议
if (( $(echo "$AVG_CACHE_HIT_RATE < 50" | bc -l) )); then
    echo "  • 缓存命中率较低 (<50%)，建议检查代码变更频率"
    echo "  • 考虑更频繁地运行构建以利用缓存"
elif (( $(echo "$AVG_CACHE_HIT_RATE > 80" | bc -l) )); then
    echo "  • 缓存命中率高 (>80%)，缓存策略运行良好"
    echo "  • 可以考虑清理旧缓存以释放磁盘空间"
else
    echo "  • 缓存命中率中等，继续观察构建模式"
fi

echo "  • 使用 'just cache-status' 查看缓存状态"
echo "  • 使用 'just cache-clean SERVICE --keep N' 清理旧缓存"
