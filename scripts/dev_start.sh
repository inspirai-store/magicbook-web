#!/usr/bin/env bash
# 启动所有开发服务到后台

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

# 创建必要的目录
mkdir -p "$PIDS_DIR"
mkdir -p "$LOGS_DIR"

# 服务列表（启动顺序）
declare -A SERVICES
SERVICES[api]="services/api"
SERVICES[h5]="services/h5"
SERVICES[admin]="services/admin"

# 端口映射（与 config.ts 保持一致）
declare -A PORTS
PORTS[api]="13000"
PORTS[h5]="13001"
PORTS[admin]="13002"

echo "🚀 启动所有开发服务到后台..."
echo "======================================================================"
echo ""

# 检查是否已经在运行
for service in "${!SERVICES[@]}"; do
    pid_file="$PIDS_DIR/${service}.pid"
    if [[ -f "$pid_file" ]]; then
        pid=$(cat "$pid_file")
        if ps -p "$pid" > /dev/null 2>&1; then
            echo -e "${YELLOW}⚠️  警告：${service} 服务已经在运行 (PID: $pid)${NC}"
            echo -e "${YELLOW}   请先使用 'just dev-stop' 停止现有服务${NC}"
            exit 1
        else
            # 清理无效的 PID 文件
            rm -f "$pid_file"
        fi
    fi
done

# 启动每个服务
for service in "${!SERVICES[@]}"; do
    service_dir="${SERVICES[$service]}"
    port="${PORTS[$service]}"
    pid_file="$PIDS_DIR/${service}.pid"
    log_file="$LOGS_DIR/${service}.log"

    echo -e "${BLUE}🔨 启动 ${service} 服务...${NC}"

    case "$service" in
        api)
            # Go API 服务
            cd "$service_dir"
            export MYSQL_DSN="${MYSQL_DSN:-root:root123@tcp(127.0.0.1:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local}"
            export REDIS_ADDR="${REDIS_ADDR:-localhost:6379}"
            export REDIS_PASSWORD="${REDIS_PASSWORD:-}"
            export REDIS_DB="${REDIS_DB:-0}"
            export MINIO_ENDPOINT="${MINIO_ENDPOINT:-localhost:9000}"
            export MINIO_ACCESS_KEY="${MINIO_ACCESS_KEY:-minioadmin}"
            export MINIO_SECRET_KEY="${MINIO_SECRET_KEY:-minioadmin123}"
            export MINIO_USE_SSL="${MINIO_USE_SSL:-false}"
            export MINIO_BUCKET="${MINIO_BUCKET:-magicbook}"
            export JWT_SECRET="${JWT_SECRET:-your-secret-key-change-in-production}"
            export ENV="${ENV:-development}"
            export PORT="${PORT:-13000}"

            nohup go run cmd/api/main.go > "../../$log_file" 2>&1 &
            API_PID=$!
            echo "$API_PID" > "../../$pid_file"
            cd ../..

            echo -e "${GREEN}   ✓ API 服务已启动 (PID: $API_PID)${NC}"
            echo -e "${GREEN}   ✓ 日志文件: $log_file${NC}"
            ;;

        h5)
            # H5 前端服务
            cd "$service_dir"
            export VITE_API_URL="${VITE_API_URL:-http://localhost:13000}"

            if [[ ! -d "node_modules" ]]; then
                echo -e "${YELLOW}   📦 首次启动，安装依赖...${NC}"
                yarn install --frozen-lockfile > /dev/null 2>&1
            fi

            nohup yarn dev --port 13001 > "../../$log_file" 2>&1 &
            H5_PID=$!
            echo "$H5_PID" > "../../$pid_file"
            cd ../..

            echo -e "${GREEN}   ✓ H5 服务已启动 (PID: $H5_PID)${NC}"
            echo -e "${GREEN}   ✓ 日志文件: $log_file${NC}"
            ;;

        admin)
            # Admin 后台服务
            cd "$service_dir"
            export VITE_API_URL="${VITE_API_URL:-http://localhost:13000}"

            if [[ ! -d "node_modules" ]]; then
                echo -e "${YELLOW}   📦 首次启动，安装依赖...${NC}"
                yarn install --frozen-lockfile > /dev/null 2>&1
            fi

            nohup yarn dev --port 13002 > "../../$log_file" 2>&1 &
            ADMIN_PID=$!
            echo "$ADMIN_PID" > "../../$pid_file"
            cd ../..

            echo -e "${GREEN}   ✓ Admin 服务已启动 (PID: $ADMIN_PID)${NC}"
            echo -e "${GREEN}   ✓ 日志文件: $log_file${NC}"
            ;;
    esac

    echo ""
done

# 等待服务启动
echo "⏳ 等待服务启动..."
sleep 5

echo ""
echo "======================================================================"
echo -e "${GREEN}✅ 所有服务已启动！${NC}"
echo ""
echo "📊 服务状态："
for service in "${!SERVICES[@]}"; do
    pid_file="$PIDS_DIR/${service}.pid"
    if [[ -f "$pid_file" ]]; then
        pid=$(cat "$pid_file")
        if ps -p "$pid" > /dev/null 2>&1; then
            port="${PORTS[$service]}"
            echo -e "   ${GREEN}✓${NC} ${service} (PID: $pid) - http://localhost:$port"
        else
            echo -e "   ${RED}✗${NC} ${service} 启动失败"
        fi
    fi
done

echo ""
echo "🌐 访问地址："
echo "   • API:   http://localhost:13000"
echo "   • H5:    http://localhost:13001"
echo "   • Admin: http://localhost:13002"
echo ""
echo "💡 常用命令："
echo "   • just dev-stop           - 停止所有服务"
echo "   • just dev-logs SERVICE   - 查看服务日志 (api/h5/admin)"
echo "   • just dev-status         - 查看服务状态"
echo ""
echo "📝 日志文件："
for service in "${!SERVICES[@]}"; do
    log_file="$LOGS_DIR/${service}.log"
    echo "   • ${service}: $log_file"
done
echo ""
echo "======================================================================"
