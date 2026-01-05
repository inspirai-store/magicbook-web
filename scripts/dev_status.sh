#!/usr/bin/env bash
# 查看开发服务状态

set -euo pipefail

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# PID 文件目录
PIDS_DIR="debug/pids"
LOGS_DIR="debug/logs"

# 端口映射
declare -A PORTS
PORTS[api]="8080"
PORTS[h5]="5173"
PORTS[admin]="5174"

echo -e "${BLUE}📊 开发服务状态${NC}"
echo "======================================================================"
echo ""

# 检查服务状态
check_service() {
    local service=$1
    local service_name=$2
    local port=$3

    pid_file="$PIDS_DIR/${service}.pid"

    if [[ ! -f "$pid_file" ]]; then
        printf "  ${RED}✗${NC} %-15s - 未运行\n" "$service_name"
        return 1
    fi

    pid=$(cat "$pid_file")

    if ! ps -p "$pid" > /dev/null 2>&1; then
        printf "  ${RED}✗${NC} %-15s - 已停止 (PID 文件过期)\n" "$service_name"
        return 1
    fi

    # 检查端口是否监听
    if command -v lsof >/dev/null 2>&1; then
        if lsof -ti ":$port" >/dev/null 2>&1; then
            printf "  ${GREEN}✓${NC} %-15s - ${GREEN}运行中${NC} (PID: $pid, 端口: $port)\n" "$service_name"
        else
            printf "  ${YELLOW}⚠${NC} %-15s - ${YELLOW}启动中${NC} (PID: $pid)\n" "$service_name"
        fi
    else
        printf "  ${GREEN}✓${NC} %-15s - ${GREEN}运行中${NC} (PID: $pid)\n" "$service_name"
    fi

    return 0
}

# 统计信息
running=0
total=3

check_service "api" "Go API" "8080" && ((running++)) || true
check_service "h5" "H5 前端" "5173" && ((running++)) || true
check_service "admin" "Admin 后台" "5174" && ((running++)) || true

echo ""
echo "======================================================================"
echo "总状态: $running / $total 个服务运行中"
echo ""

if [ $running -eq $total ]; then
    echo -e "${GREEN}✅ 所有服务正常运行${NC}"
    echo ""
    echo "🌐 访问地址："
    echo "   • API:   http://localhost:8080"
    echo "   • H5:    http://localhost:5173"
    echo "   • Admin: http://localhost:5174"
elif [ $running -eq 0 ]; then
    echo -e "${RED}❌ 没有服务运行${NC}"
    echo ""
    echo "💡 提示："
    echo "   • 使用 'just dev-start' 启动所有服务"
else
    echo -e "${YELLOW}⚠️  部分服务未运行${NC}"
    echo ""
    echo "💡 提示："
    echo "   • 使用 'just dev-start' 启动所有服务"
    echo "   • 使用 'just dev-logs SERVICE' 查看服务日志"
fi

echo ""
echo "📝 日志文件："
for service in api h5 admin; do
    log_file="$LOGS_DIR/${service}.log"
    if [[ -f "$log_file" ]]; then
        size=$(du -h "$log_file" | cut -f1)
        echo "   • ${service}: $log_file ($size)"
    else
        echo "   • ${service}: $log_file (不存在)"
    fi
done

echo ""
echo "======================================================================"
