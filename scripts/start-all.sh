#!/bin/bash
# 启动所有服务（前后端）并支持局域网访问

set -e

# 获取本机局域网 IP
get_local_ip() {
  # macOS 优先使用 en0
  IP=$(ifconfig en0 2>/dev/null | grep 'inet ' | awk '{print $2}' | head -n1)
  if [ -z "$IP" ]; then
    # 尝试其他网卡
    IP=$(ifconfig | grep 'inet ' | grep -v '127.0.0.1' | awk '{print $2}' | head -n1)
  fi
  echo "$IP"
}

LOCAL_IP=$(get_local_ip)

echo "=========================================="
echo "Magic Book - 启动本地开发环境"
echo "=========================================="
echo ""
echo "📍 本机局域网 IP: $LOCAL_IP"
echo ""
echo "准备启动以下服务："
echo "  - Go 后端: http://$LOCAL_IP:13000"
echo "  - H5 前端: http://$LOCAL_IP:13001"
echo "  - Admin 后台: http://$LOCAL_IP:13002"
echo ""
echo "=========================================="
echo ""

# 检查依赖
if ! command -v go &> /dev/null; then
  echo "❌ 错误: 未找到 Go 环境"
  exit 1
fi

if ! command -v node &> /dev/null; then
  echo "❌ 错误: 未找到 Node.js 环境"
  exit 1
fi

# 检查 MySQL
if ! nc -z localhost 3306 2>/dev/null; then
  echo "⚠️  警告: MySQL (localhost:3306) 似乎未运行"
  echo "   请确保本地 MySQL 已启动"
fi

# 检查 Redis
if ! nc -z localhost 6379 2>/dev/null; then
  echo "⚠️  警告: Redis (localhost:6379) 似乎未运行"
  echo "   请确保本地 Redis 已启动"
fi

echo ""
echo "🚀 启动服务中..."
echo ""

# 返回项目根目录
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

# 启动 Go 后端（后台运行）
echo "启动 Go 后端..."
cd services/api
MYSQL_DSN="${MYSQL_DSN:-root:root123@tcp(127.0.0.1:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local}" \
REDIS_ADDR="${REDIS_ADDR:-localhost:6379}" \
REDIS_PASSWORD="${REDIS_PASSWORD:-}" \
MINIO_ENDPOINT="${MINIO_ENDPOINT:-localhost:9000}" \
MINIO_ACCESS_KEY="${MINIO_ACCESS_KEY:-minioadmin}" \
MINIO_SECRET_KEY="${MINIO_SECRET_KEY:-minioadmin123}" \
MINIO_BUCKET="${MINIO_BUCKET:-magicbook}" \
PORT=13000 \
go run cmd/api/main.go > "$ROOT_DIR/debug/log/go-backend.log" 2>&1 &
GO_PID=$!
echo "✅ Go 后端已启动 (PID: $GO_PID)"
cd "$ROOT_DIR"

# 等待后端启动
sleep 3

# 启动 H5 前端（后台运行）
echo "启动 H5 前端..."
cd services/h5
yarn dev > "$ROOT_DIR/debug/log/h5-frontend.log" 2>&1 &
H5_PID=$!
echo "✅ H5 前端已启动 (PID: $H5_PID)"
cd "$ROOT_DIR"

# 启动 Admin 后台（后台运行）
echo "启动 Admin 后台..."
cd services/admin
yarn dev > "$ROOT_DIR/debug/log/admin-frontend.log" 2>&1 &
ADMIN_PID=$!
echo "✅ Admin 后台已启动 (PID: $ADMIN_PID)"
cd "$ROOT_DIR"

# 保存 PID 到文件
mkdir -p debug/log
echo "$GO_PID" > debug/log/go-backend.pid
echo "$H5_PID" > debug/log/h5-frontend.pid
echo "$ADMIN_PID" > debug/log/admin-frontend.pid

echo ""
echo "=========================================="
echo "✅ 所有服务已启动！"
echo "=========================================="
echo ""
echo "🌐 本机访问："
echo "  - Go 后端:     http://localhost:13000"
echo "  - H5 前端:     http://localhost:13001"
echo "  - Admin 后台:  http://localhost:13002"
echo ""
echo "📱 局域网访问（手机/其他设备）："
echo "  - Go 后端:     http://$LOCAL_IP:13000"
echo "  - H5 前端:     http://$LOCAL_IP:13001"
echo "  - Admin 后台:  http://$LOCAL_IP:13002"
echo ""
echo "📋 日志文件："
echo "  - Go 后端:     debug/log/go-backend.log"
echo "  - H5 前端:     debug/log/h5-frontend.log"
echo "  - Admin 后台:  debug/log/admin-frontend.log"
echo ""
echo "🛑 停止服务: ./scripts/stop-all.sh"
echo "=========================================="

