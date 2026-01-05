#!/usr/bin/env bash

# record_build_stats.sh
# 记录构建性能统计数据

set -euo pipefail

SERVICE="$1"
ENV="$2"
BUILD_TIME="$3"
CACHE_HIT="$4"
CACHE_MISS="$5"
LAYERS_REBUILT="$6"

STATS_FILE="$(pwd)/.build-stats.json"

# 初始化统计文件
if [ ! -f "$STATS_FILE" ]; then
    echo '{"builds":[]}' > "$STATS_FILE"
fi

# 检查 jq
if ! command -v jq >/dev/null 2>&1; then
    echo "警告：未安装 jq，无法记录构建统计" >&2
    exit 0
fi

# 记录构建数据
BUILD_ID=$(date +%s)
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
CACHE_TOTAL=$((CACHE_HIT + CACHE_MISS))
CACHE_HIT_RATE=0

if [ $CACHE_TOTAL -gt 0 ]; then
    CACHE_HIT_RATE=$((CACHE_HIT * 100 / CACHE_TOTAL))
fi

# 估算节省的时间（假设每层平均节省 2 分钟）
TIME_SAVED=$((CACHE_HIT * 120))

# 添加新记录
temp_file="${STATS_FILE}.tmp"
jq --arg service "$SERVICE" \
   --arg env "$ENV" \
   --arg build_id "$BUILD_ID" \
   --arg timestamp "$TIMESTAMP" \
   --argjson build_time "$BUILD_TIME" \
   --argjson cache_hit "$CACHE_HIT" \
   --argjson cache_miss "$CACHE_MISS" \
   --argjson cache_hit_rate "$CACHE_HIT_RATE" \
   --argjson time_saved "$TIME_SAVED" \
   --argjson layers_rebuilt "$LAYERS_REBUILT" \
   '.builds += [{
       service: $service,
       env: $env,
       build_id: $build_id,
       timestamp: $timestamp,
       build_time: $build_time,
       cache_hit: $cache_hit,
       cache_miss: $cache_miss,
       cache_hit_rate: $cache_hit_rate,
       time_saved: $time_saved,
       layers_rebuilt: $layers_rebuilt
   }]' \
   "$STATS_FILE" > "$temp_file" && mv "$temp_file" "$STATS_FILE"

# 只保留最近 100 条记录
jq '.builds = (.builds[-100:] | unique_by(.build_id))' "$STATS_FILE" > "${temp_file}" && mv "$temp_file" "$STATS_FILE"
