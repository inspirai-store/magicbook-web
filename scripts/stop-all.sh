#!/bin/bash
# 停止所有服务

set -e

echo "🛑 停止 Magic Book 所有服务..."

cd "$(dirname "$0")/.."

# 从 PID 文件读取并停止进程
if [ -f debug/log/go-backend.pid ]; then
  GO_PID=$(cat debug/log/go-backend.pid)
  if ps -p "$GO_PID" > /dev/null 2>&1; then
    echo "停止 Go 后端 (PID: $GO_PID)..."
    kill "$GO_PID" 2>/dev/null || true
  fi
  rm debug/log/go-backend.pid
fi

if [ -f debug/log/book-frontend.pid ]; then
  BOOK_PID=$(cat debug/log/book-frontend.pid)
  if ps -p "$BOOK_PID" > /dev/null 2>&1; then
    echo "停止 Book 前端 (PID: $BOOK_PID)..."
    kill "$BOOK_PID" 2>/dev/null || true
  fi
  rm debug/log/book-frontend.pid
fi

if [ -f debug/log/admin-frontend.pid ]; then
  ADMIN_PID=$(cat debug/log/admin-frontend.pid)
  if ps -p "$ADMIN_PID" > /dev/null 2>&1; then
    echo "停止 Admin 后台 (PID: $ADMIN_PID)..."
    kill "$ADMIN_PID" 2>/dev/null || true
  fi
  rm debug/log/admin-frontend.pid
fi

# 额外清理可能残留的进程
echo "清理残留进程..."
lsof -ti:13000 2>/dev/null | xargs kill -9 2>/dev/null || true
lsof -ti:13001 2>/dev/null | xargs kill -9 2>/dev/null || true
lsof -ti:13002 2>/dev/null | xargs kill -9 2>/dev/null || true

echo "✅ 所有服务已停止"

