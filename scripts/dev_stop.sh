#!/usr/bin/env bash
# 停止所有开发服务

set -euo pipefail

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# PID 文件目录
PIDS_DIR="debug/pids"

# 服务列表
declare -A SERVICES
SERVICES[api]="Go API"
SERVICES[h5]="H5 前端"
SERVICES[admin]="Admin 后台"

echo -e "${BLUE}🛑 停止所有开发服务...${NC}"
echo "======================================================================"
echo ""

stopped_count=0
failed_count=0

# 停止每个服务
for service in "${!SERVICES[@]}"; do
    service_name="${SERVICES[$service]}"
    pid_file="$PIDS_DIR/${service}.pid"

    if [[ ! -f "$pid_file" ]]; then
        echo -e "${YELLOW}○ ${service_name} 服务未运行（无 PID 文件）${NC}"
        continue
    fi

    pid=$(cat "$pid_file")

    if ! ps -p "$pid" > /dev/null 2>&1; then
        echo -e "${YELLOW}○ ${service_name} 服务已停止（清理 PID 文件）${NC}"
        rm -f "$pid_file"
        continue
    fi

    echo -e "${BLUE}🔨 停止 ${service_name} 服务 (PID: $pid)...${NC}"

    # 尝试优雅停止
    if kill "$pid" 2>/dev/null; then
        # 等待进程结束（最多 5 秒）
        for i in {1..10}; do
            if ! ps -p "$pid" > /dev/null 2>&1; then
                echo -e "${GREEN}   ✓ ${service_name} 已停止${NC}"
                rm -f "$pid_file"
                stopped_count=$((stopped_count + 1))
                break
            fi
            sleep 0.5
        done

        # 如果还在运行，强制停止
        if ps -p "$pid" > /dev/null 2>&1; then
            echo -e "${YELLOW}   ⚠️  强制停止 ${service_name}...${NC}"
            kill -9 "$pid" 2>/dev/null || true
            rm -f "$pid_file"
            echo -e "${GREEN}   ✓ ${service_name} 已强制停止${NC}"
            stopped_count=$((stopped_count + 1))
        fi
    else
        echo -e "${RED}   ✗ 无法停止 ${service_name} (PID: $pid)${NC}"
        failed_count=$((failed_count + 1))
    fi

    echo ""
done

echo "======================================================================"
echo -e "${GREEN}✅ 停止操作完成！${NC}"
echo ""
echo "📊 统计："
echo "   • 已停止: $stopped_count 个服务"
if [ $failed_count -gt 0 ]; then
    echo -e "   ${RED}   • 失败: $failed_count 个服务${NC}"
fi
echo ""
echo "💡 提示："
echo "   • 使用 'just dev-start' 重新启动所有服务"
echo "   • 使用 'just dev-status' 查看服务状态"
echo ""
echo "======================================================================"
