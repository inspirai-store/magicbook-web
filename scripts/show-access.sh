#!/bin/bash
# 显示服务访问信息和二维码（如果安装了 qrencode）

set -e

# 获取本机局域网 IP
get_local_ip() {
  IP=$(ifconfig en0 2>/dev/null | grep 'inet ' | awk '{print $2}' | head -n1)
  if [ -z "$IP" ]; then
    IP=$(ifconfig | grep 'inet ' | grep -v '127.0.0.1' | awk '{print $2}' | head -n1)
  fi
  echo "$IP"
}

LOCAL_IP=$(get_local_ip)

echo "=========================================="
echo "Magic Book - 服务访问信息"
echo "=========================================="
echo ""
echo "📍 本机局域网 IP: $LOCAL_IP"
echo ""
echo "🌐 本机访问："
echo "  - Go 后端:     http://localhost:13000"
echo "  - Book 前端:   http://localhost:13001"
echo "  - Admin 后台:  http://localhost:13002"
echo ""
echo "📱 局域网访问（手机/其他设备）："
echo "  - Go 后端:     http://$LOCAL_IP:13000"
echo "  - Book 前端:   http://$LOCAL_IP:13001"
echo "  - Admin 后台:  http://$LOCAL_IP:13002"
echo ""

# 检查是否安装了 qrencode
if command -v qrencode &> /dev/null; then
  echo "📲 扫码访问（Book 前端）："
  echo ""
  qrencode -t ANSIUTF8 "http://$LOCAL_IP:13001"
  echo ""
  echo "提示: 使用手机微信/相机扫描上方二维码访问 Book 前端"
  echo ""
else
  echo "💡 提示: 安装 qrencode 可生成二维码"
  echo "   macOS: brew install qrencode"
  echo "   Ubuntu: sudo apt install qrencode"
  echo ""
fi

echo "=========================================="

