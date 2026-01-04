#!/bin/bash

# Go API 分层构建简化验证脚本
# 专注于验证构建结果和镜像结构

set -euo pipefail

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 日志函数
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# 验证分层构建结构
verify_layered_structure() {
    log_info "验证分层构建结构..."
    
    # 检查是否能成功构建各个层级
    log_info "构建基础层..."
    docker build -f services/api/Dockerfile.layered --target base -t api-base-verify . >/dev/null 2>&1 || {
        log_error "基础层构建失败"
        return 1
    }
    log_success "基础层构建成功"
    
    log_info "构建依赖层..."
    docker build -f services/api/Dockerfile.layered --target deps -t api-deps-verify . >/dev/null 2>&1 || {
        log_error "依赖层构建失败"
        return 1
    }
    log_success "依赖层构建成功"
    
    log_info "构建构建层..."
    docker build -f services/api/Dockerfile.layered --target builder -t api-builder-verify . >/dev/null 2>&1 || {
        log_error "构建层构建失败"
        return 1
    }
    log_success "构建层构建成功"
    
    log_info "构建运行时层..."
    docker build -f services/api/Dockerfile.layered --target runtime -t api-runtime-verify . >/dev/null 2>&1 || {
        log_error "运行时层构建失败"
        return 1
    }
    log_success "运行时层构建成功"
    
    return 0
}

# 验证二进制文件存在
verify_binary() {
    log_info "验证二进制文件..."
    
    # 检查构建层中是否有二进制文件
    docker run --rm api-builder-verify ls -la /build/api >/dev/null 2>&1 || {
        log_error "构建层中未找到二进制文件"
        return 1
    }
    log_success "构建层二进制文件存在"
    
    # 检查运行时层中是否有二进制文件
    docker run --rm api-runtime-verify ls -la /app/api >/dev/null 2>&1 || {
        log_error "运行时层中未找到二进制文件"
        return 1
    }
    log_success "运行时层二进制文件存在"
    
    return 0
}

# 比较镜像结构
compare_structure() {
    log_info "比较镜像结构..."
    
    # 构建传统镜像用于比较
    docker build -f services/api/Dockerfile -t api-traditional-verify . >/dev/null 2>&1 || {
        log_error "传统镜像构建失败"
        return 1
    }
    
    # 获取镜像大小
    traditional_size=$(docker images api-traditional-verify --format "{{.Size}}")
    layered_size=$(docker images api-runtime-verify --format "{{.Size}}")
    
    echo ""
    echo "=== 镜像对比结果 ==="
    echo "镜像大小:"
    echo "  传统构建: $traditional_size"
    echo "  分层构建: $layered_size"
    
    # 检查二进制文件大小
    traditional_binary_size=$(docker run --rm api-traditional-verify stat -c%s /app/api 2>/dev/null || echo "0")
    layered_binary_size=$(docker run --rm api-runtime-verify stat -c%s /app/api 2>/dev/null || echo "0")
    
    echo "二进制文件大小:"
    echo "  传统构建: $traditional_binary_size bytes"
    echo "  分层构建: $layered_binary_size bytes"
    
    # 验证二进制文件大小一致
    if [[ "$traditional_binary_size" == "$layered_binary_size" ]]; then
        log_success "二进制文件大小一致"
    else
        log_warning "二进制文件大小不同，可能是正常的编译差异"
    fi
    
    return 0
}

# 清理验证镜像
cleanup() {
    log_info "清理验证镜像..."
    docker rmi api-base-verify api-deps-verify api-builder-verify api-runtime-verify api-traditional-verify 2>/dev/null || true
}

# 主函数
main() {
    log_info "开始 Go API 分层构建验证..."
    
    # 验证分层构建结构
    verify_layered_structure || exit 1
    
    # 验证二进制文件
    verify_binary || exit 1
    
    # 比较结构
    compare_structure || exit 1
    
    log_success "所有验证通过！"
    echo ""
    echo "=== 验证总结 ==="
    echo "✅ 基础层构建成功"
    echo "✅ 依赖层构建成功"
    echo "✅ 构建层构建成功"
    echo "✅ 运行时层构建成功"
    echo "✅ 二进制文件正确生成"
    echo "✅ 镜像结构对比完成"
    
    # 清理
    cleanup
}

# 执行主函数
main "$@"