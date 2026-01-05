#!/usr/bin/env bash
# 查看开发服务日志

set -euo pipefail

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 日志目录
LOGS_DIR="debug/logs"

# 检查参数
if [ $# -lt 1 ]; then
    echo -e "${RED}❌ 错误：缺少服务参数${NC}"
    echo ""
    echo "📝 用法："
    echo "   just dev-logs SERVICE     - 查看服务日志"
    echo "   just dev-logs SERVICE -f  - 实时跟踪日志"
    echo ""
    echo "💡 可用服务："
    echo "   • api   - Go API 服务"
    echo "   • h5    - H5 前端服务"
    echo "   • admin - Admin 后台服务"
    echo ""
    echo "📝 示例："
    echo "   just dev-logs api     - 查看 API 日志"
    echo "   just dev-logs h5 -f   - 实时查看 H5 日志"
    exit 1
fi

SERVICE=$1
FOLLOW=${2:-}

# 验证服务参数
if [[ ! "$SERVICE" =~ ^(api|h5|admin)$ ]]; then
    echo -e "${RED}❌ 错误：无效的服务参数 '$SERVICE'${NC}"
    echo ""
    echo "💡 提示：服务参数必须是以下之一："
    echo "   • api   - Go API 服务"
    echo "   • h5    - React H5 前端服务"
    echo "   • admin - React 管理后台服务"
    exit 1
fi

log_file="$LOGS_DIR/${SERVICE}.log"

# 检查日志文件是否存在
if [[ ! -f "$log_file" ]]; then
    echo -e "${RED}❌ 错误：日志文件不存在${NC}"
    echo ""
    echo "📁 日志文件：$log_file"
    echo ""
    echo "💡 提示："
    echo "   • 服务可能还未启动"
    echo "   • 使用 'just dev-start' 启动所有服务"
    exit 1
fi

# 显示日志信息
echo -e "${BLUE}📝 查看 ${SERVICE^^} 服务日志${NC}"
echo "======================================================================"
echo "📁 日志文件: $log_file"
echo "📊 文件大小: $(du -h "$log_file" | cut -f1)"
echo "🕒 最后更新: $(ls -l "$log_file" | awk '{print $6, $7, $8}')"
echo "======================================================================"
echo ""

# 根据参数显示日志
if [[ "$FOLLOW" == "-f" ]]; then
    echo -e "${GREEN}🔍 实时跟踪模式 (Ctrl+C 退出)${NC}"
    echo ""
    tail -f "$log_file"
else
    # 显示最后 100 行
    tail -n 100 "$log_file"

    echo ""
    echo "======================================================================"
    echo "💡 提示："
    echo "   • 使用 'just dev-logs ${SERVICE} -f' 实时跟踪日志"
    echo "   • 使用 'just dev-status' 查看服务状态"
    echo "======================================================================"
fi
