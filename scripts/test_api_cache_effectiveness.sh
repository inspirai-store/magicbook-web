#!/bin/bash

# Go API 分层构建缓存效果测试脚本
# 测试不同场景下的缓存使用情况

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

# 清理函数
cleanup() {
    log_info "清理测试镜像..."
    docker rmi api-cache-test-1 api-cache-test-2 api-cache-test-3 2>/dev/null || true
}

# 测试首次构建
test_initial_build() {
    log_info "测试首次构建（无缓存）..."
    
    # 清理可能存在的缓存
    docker system prune -f >/dev/null 2>&1 || true
    
    start_time=$(date +%s)
    docker build -f services/api/Dockerfile.layered -t api-cache-test-1 . >/dev/null 2>&1 || {
        log_error "首次构建失败"
        return 1
    }
    end_time=$(date +%s)
    
    initial_build_time=$((end_time - start_time))
    log_success "首次构建完成，耗时: ${initial_build_time}s"
    
    return 0
}

# 测试无变更重建
test_no_change_rebuild() {
    log_info "测试无变更重建（全缓存）..."
    
    start_time=$(date +%s)
    docker build -f services/api/Dockerfile.layered -t api-cache-test-2 . >/dev/null 2>&1 || {
        log_error "无变更重建失败"
        return 1
    }
    end_time=$(date +%s)
    
    cached_build_time=$((end_time - start_time))
    log_success "无变更重建完成，耗时: ${cached_build_time}s"
    
    return 0
}

# 测试代码变更重建
test_code_change_rebuild() {
    log_info "测试代码变更重建（部分缓存）..."
    
    # 创建一个临时的代码变更
    echo "// Test change $(date)" >> services/api/cmd/api/main.go
    
    start_time=$(date +%s)
    docker build -f services/api/Dockerfile.layered -t api-cache-test-3 . >/dev/null 2>&1 || {
        log_error "代码变更重建失败"
        # 恢复文件
        git checkout services/api/cmd/api/main.go 2>/dev/null || true
        return 1
    }
    end_time=$(date +%s)
    
    # 恢复文件
    git checkout services/api/cmd/api/main.go 2>/dev/null || true
    
    partial_build_time=$((end_time - start_time))
    log_success "代码变更重建完成，耗时: ${partial_build_time}s"
    
    return 0
}

# 主函数
main() {
    log_info "开始 Go API 缓存效果测试..."
    
    # 清理之前的测试镜像
    cleanup
    
    # 执行测试并记录时间
    log_info "执行首次构建测试..."
    start_time=$(date +%s)
    test_initial_build || exit 1
    end_time=$(date +%s)
    initial_time=$((end_time - start_time))
    
    log_info "执行无变更重建测试..."
    start_time=$(date +%s)
    test_no_change_rebuild || exit 1
    end_time=$(date +%s)
    cached_time=$((end_time - start_time))
    
    log_info "执行代码变更重建测试..."
    start_time=$(date +%s)
    test_code_change_rebuild || exit 1
    end_time=$(date +%s)
    partial_time=$((end_time - start_time))
    
    # 计算缓存效果
    echo ""
    log_success "缓存效果测试完成！"
    echo ""
    echo "=== 构建时间对比 ==="
    echo "首次构建（无缓存）: ${initial_time}s"
    echo "无变更重建（全缓存）: ${cached_time}s"
    echo "代码变更重建（部分缓存）: ${partial_time}s"
    echo ""
    
    # 计算缓存节省时间
    if [[ $cached_time -lt $initial_time ]]; then
        cache_saved=$((initial_time - cached_time))
        cache_percentage=$(( (cache_saved * 100) / initial_time ))
        log_success "全缓存节省时间: ${cache_saved}s (${cache_percentage}%)"
    fi
    
    if [[ $partial_time -lt $initial_time ]]; then
        partial_saved=$((initial_time - partial_time))
        partial_percentage=$(( (partial_saved * 100) / initial_time ))
        log_success "部分缓存节省时间: ${partial_saved}s (${partial_percentage}%)"
    fi
    
    # 清理测试镜像
    cleanup
}

# 执行主函数
main "$@"