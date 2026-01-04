#!/usr/bin/env bash
set -euo pipefail

# Test 环境部署前检查脚本
#
# 用法：./scripts/preflight-check-test.sh
#
# 检查项：
# 1. kubectl context 是否可用
# 2. namespace 是否存在
# 3. docker-registry-secret 是否存在
# 4. magic-book-test secret 是否存在
# 5. Helm Chart 是否有效
# 6. 镜像是否存在（远端）

CONTEXT="inner"
NAMESPACE="yuni-ai-test"
SECRET_NAME="magic-book-test"
REGISTRY_SECRET="docker-registry-secret"

print_info() { echo "[INFO] $1"; }
print_error() { echo "[ERROR] $1" >&2; }
print_ok() { echo "[OK] ✓ $1"; }
print_fail() { echo "[FAIL] ✗ $1"; }

errors=0

echo "========================================="
echo "Test 环境部署前检查"
echo "========================================="
echo ""

# 检查 1: kubectl context
print_info "检查 kubectl context: $CONTEXT"
if kubectl config get-contexts "$CONTEXT" &>/dev/null; then
  print_ok "kubectl context $CONTEXT 存在"
else
  print_fail "kubectl context $CONTEXT 不存在"
  errors=$((errors+1))
fi
echo ""

# 检查 2: namespace
print_info "检查 namespace: $NAMESPACE"
if kubectl --context "$CONTEXT" get namespace "$NAMESPACE" &>/dev/null; then
  print_ok "namespace $NAMESPACE 存在"
else
  print_fail "namespace $NAMESPACE 不存在"
  errors=$((errors+1))
fi
echo ""

# 检查 3: docker-registry-secret
print_info "检查镜像仓库 secret: $REGISTRY_SECRET"
if kubectl --context "$CONTEXT" -n "$NAMESPACE" get secret "$REGISTRY_SECRET" &>/dev/null; then
  print_ok "镜像仓库 secret $REGISTRY_SECRET 存在"
else
  print_fail "镜像仓库 secret $REGISTRY_SECRET 不存在"
  print_info "请联系集群管理员创建镜像仓库访问凭证"
  errors=$((errors+1))
fi
echo ""

# 检查 4: magic-book-test secret
print_info "检查应用 secret: $SECRET_NAME"
if kubectl --context "$CONTEXT" -n "$NAMESPACE" get secret "$SECRET_NAME" &>/dev/null; then
  print_ok "应用 secret $SECRET_NAME 存在"
  
  # 检查 secret 包含的键
  keys=$(kubectl --context "$CONTEXT" -n "$NAMESPACE" get secret "$SECRET_NAME" -o jsonpath='{.data}' | jq -r 'keys[]' 2>/dev/null || echo "")
  if [[ -n "$keys" ]]; then
    print_info "Secret 包含的键: $(echo $keys | tr '\n' ' ')"
  fi
else
  print_fail "应用 secret $SECRET_NAME 不存在"
  print_info "请运行: make secret-test"
  errors=$((errors+1))
fi
echo ""

# 检查 5: Helm Chart
print_info "检查 Helm Chart 配置"
if helm lint ./helm/magic-book -f ./config/helm/values-test.yaml &>/dev/null; then
  print_ok "Helm Chart 配置有效"
else
  print_fail "Helm Chart 配置无效"
  print_info "请运行: make validate ENV=test"
  errors=$((errors+1))
fi
echo ""

# 检查 6: 镜像（仅检查 API，其他镜像同理）
print_info "检查远端镜像是否存在"
api_tag=$(./scripts/versioning.sh tag api test 2>/dev/null || echo "")
if [[ -n "$api_tag" ]]; then
  api_image="yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api:$api_tag"
  print_info "检查镜像: $api_image"
  
  if docker manifest inspect "$api_image" &>/dev/null; then
    print_ok "镜像 $api_image 存在"
  else
    print_fail "镜像 $api_image 不存在"
    print_info "需要先构建并推送镜像，或运行: make test"
    errors=$((errors+1))
  fi
else
  print_fail "无法获取镜像版本号"
  errors=$((errors+1))
fi
echo ""

# 检查 7: 检查是否有旧的 dev release
print_info "检查是否存在旧的 dev release"
if helm --kube-context "$CONTEXT" -n "$NAMESPACE" list -q | grep -q "magic-book-dev"; then
  print_fail "存在旧的 magic-book-dev release"
  print_info "请运行: helm --kube-context $CONTEXT -n $NAMESPACE uninstall magic-book-dev"
  errors=$((errors+1))
else
  print_ok "无旧的 dev release"
fi
echo ""

# 总结
echo "========================================="
if [[ $errors -eq 0 ]]; then
  print_ok "所有检查通过！可以执行: make test"
  echo "========================================="
  exit 0
else
  print_fail "发现 $errors 个问题，请修复后再部署"
  echo "========================================="
  exit 1
fi
