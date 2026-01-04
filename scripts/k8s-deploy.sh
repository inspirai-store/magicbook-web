#!/usr/bin/env bash
set -euo pipefail

# K8s 部署脚本（Helm 版本）
#
# 用法：
#   ./scripts/k8s-deploy.sh <test|uat|prd> <apply|status|logs|validate|rollback|history|logs-migrate>
#   兼容旧命令：
#   ./scripts/k8s-deploy.sh <dev|staging|prod> <apply|status|logs|validate|rollback|history|logs-migrate>
#
# 说明：
#   - 该脚本面向 helm/magic-book Chart
#   - 集群 context 映射：
#     test -> inner (yuni-ai-test)
#     uat -> aliyun (yuni-ai-uat)
#     prd -> aliyun (yuni-ai)
#   - 使用 --context 参数指定集群，不会改变当前的 kubectl context

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
VERSIONING="${PROJECT_ROOT}/scripts/versioning.sh"
HELM_CHART_DIR="${PROJECT_ROOT}/helm/magic-book"

# 默认镜像仓库（与 Makefile 对齐）
: "${API_IMAGE_REPO:=yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api}"
: "${H5_IMAGE_REPO:=yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-h5}"
: "${ADMIN_IMAGE_REPO:=yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-admin}"

print_info() { echo "[INFO] $1"; }
print_error() { echo "[ERROR] $1" >&2; }
print_warn() { echo "[WARN] $1" >&2; }

env="${1:-}"
cmd="${2:-}"

if [[ -z "$env" || -z "$cmd" ]]; then
  print_error "参数不足：需要 <env> <cmd>"
  echo "用法: $0 <test|uat|prd> <apply|status|logs|validate|rollback|history|logs-migrate>"
  exit 1
fi

# 兼容旧环境名
case "$env" in
  dev) env="test" ;;
  staging)  env="uat" ;;
  prod) env="prd" ;;
esac

case "$env" in
  test|uat|prd) ;;
  *) print_error "无效 env：$env（支持 test/uat/prd；兼容 dev/staging/prod）"; exit 1 ;;
esac

case "$cmd" in
  apply|status|logs|validate|rollback|history|logs-migrate) ;;
  *) print_error "无效 cmd：$cmd（支持 apply/status/logs/validate/rollback/history/logs-migrate）"; exit 1 ;;
esac

# 集群和命名空间映射（设置默认值）
context=""
namespace=""
case "$env" in
  test)
    context="inner"
    namespace="yuni-ai-test"
    ;;
  uat)
    context="aliyun"
    namespace="yuni-ai-uat"
    ;;
  prd)
    context="aliyun"
    namespace="yuni-ai"
    ;;
esac

# 验证必需变量
if [[ -z "$namespace" ]]; then
  print_error "namespace 变量未设置（env=$env）"
  exit 1
fi

if [[ -z "${context:-}" ]]; then
  print_error "context 变量未设置（env=$env）"
  exit 1
fi

# Helm Release 名称
release_name="magic-book-${env}"

# Values 文件路径（使用 config/helm 目录）
values_file="${PROJECT_ROOT}/config/helm/values-${env}.yaml"
if [[ ! -f "$values_file" ]]; then
  print_error "Values 文件不存在：$values_file"
  exit 1
fi

# 调试输出
if [[ "${DEBUG:-}" == "1" ]]; then
  print_info "=== 环境配置 ==="
  print_info "env: $env"
  print_info "cmd: $cmd"
  print_info "context: $context"
  print_info "namespace: $namespace"
  print_info "release_name: $release_name"
  print_info "values_file: $values_file"
fi

command -v kubectl >/dev/null 2>&1 || { print_error "未找到 kubectl"; exit 1; }
command -v helm >/dev/null 2>&1 || { print_error "未找到 helm"; exit 1; }

# 监控函数：等待所有 Deployment 就绪
wait_for_deployments() {
  local namespace="$1"
  local context="$2"
  local release_name="$3"
  local timeout="${4:-300}"  # 默认 5 分钟超时
  local start_time=$(date +%s)

  print_info "开始监控部署进度..."
  echo ""

  # 获取期望的副本数
  local api_replicas=2
  local h5_replicas=2
  local admin_replicas=1

  # 从 values 文件读取副本数（如果可能）
  if [[ -f "$values_file" ]]; then
    api_replicas=$(grep -A1 "^replicas:" "$values_file" | grep "api:" | awk '{print $2}' || echo "2")
    h5_replicas=$(grep -A1 "^replicas:" "$values_file" | grep "h5:" | awk '{print $2}' || echo "2")
    admin_replicas=$(grep -A1 "^replicas:" "$values_file" | grep "admin:" | awk '{print $2}' || echo "1")
  fi

  local total_expected=$((api_replicas + h5_replicas + admin_replicas))

  while true; do
    local current_time=$(date +%s)
    local elapsed=$((current_time - start_time))

    if [[ $elapsed -ge $timeout ]]; then
      print_error "等待超时（${timeout}秒），部署可能失败"
      echo ""
      print_info "当前状态："
      kubectl --context "$context" -n "$namespace" get pods -l "app.kubernetes.io/instance=$release_name" || true
      return 1
    fi

    # 获取 Deployment 状态
    local api_ready=$(kubectl --context "$context" -n "$namespace" get deployment "${release_name}-api" -o jsonpath='{.status.readyReplicas}' 2>/dev/null || echo "0")
    local h5_ready=$(kubectl --context "$context" -n "$namespace" get deployment "${release_name}-h5" -o jsonpath='{.status.readyReplicas}' 2>/dev/null || echo "0")
    local admin_ready=$(kubectl --context "$context" -n "$namespace" get deployment "${release_name}-admin" -o jsonpath='{.status.readyReplicas}' 2>/dev/null || echo "0")

    local total_ready=$((api_ready + h5_ready + admin_ready))
    local progress=$((total_ready * 100 / total_expected))

    # 获取所有 Pod 状态
    local pod_output=$(kubectl --context "$context" -n "$namespace" get pods -l "app.kubernetes.io/instance=$release_name" --no-headers 2>/dev/null || true)

    # 清除当前行并显示进度
    printf "\r[${elapsed}s] 进度: ${total_ready}/${total_expected} (${progress}%%) - API:${api_ready} H5:${h5_ready} Admin:${admin_ready} "

    # 检查是否所有 Pod 都就绪
    if [[ $total_ready -eq $total_expected ]]; then
      # 额外检查所有 Pod 状态是否为 Running
      local not_running=$(echo "$pod_output" | grep -v "Running" | grep -v "Completed" || true)
      if [[ -z "$not_running" ]]; then
        echo ""
        print_info "✓ 所有组件已就绪"
        echo ""
        print_info "Pod 状态："
        echo "$pod_output"
        return 0
      fi
    fi

    sleep 2
  done
}

# 验证 kubectl context 存在（不切换，使用 --context 参数）
if [[ "$cmd" != "validate" && "$cmd" != "lint" ]]; then
  print_info "使用 kubectl context：${context:-}（不切换当前 context）"
  if ! kubectl config get-contexts "${context:-}" &>/dev/null; then
    print_error "kubectl context 不存在：${context:-}"
    exit 1
  fi
fi

case "$cmd" in
  apply)
    # 计算默认 tag
    is_env_tag() {
      local tag="$1"
      [[ -z "$tag" || "$tag" == "dev" || "$tag" == "staging" || "$tag" == "prod" || "$tag" == "test" || "$tag" == "uat" || "$tag" == "latest" ]]
    }

    if [[ -x "$VERSIONING" ]]; then
      computed_api_tag="$("$VERSIONING" tag api "$env" 2>/dev/null || true)"
      computed_h5_tag="$("$VERSIONING" tag h5 "$env" 2>/dev/null || true)"
      computed_admin_tag="$("$VERSIONING" tag admin "$env" 2>/dev/null || true)"

if is_env_tag "${API_TAG:-}"; then API_TAG="$computed_api_tag"; fi
      if is_env_tag "${H5_TAG:-}"; then H5_TAG="$computed_h5_tag"; fi
      if is_env_tag "${ADMIN_TAG:-}"; then ADMIN_TAG="$computed_admin_tag"; fi

      print_info "Computed tags: API=${API_TAG} H5=${H5_TAG} ADMIN=${ADMIN_TAG}"

      if [[ -z "$API_TAG" || -z "$H5_TAG" || -z "$ADMIN_TAG" ]]; then
        print_error "无法计算某些组件的版本号 tag，已中止 apply：请通过 Makefile 发布流程或检查 scripts/versioning.sh"
        exit 1
      fi
    else
      print_error "无法找到 versioning 脚本（$VERSIONING），已中止 apply：请通过 Makefile 发布流程"
      exit 1
    fi

    print_info "Helm Release: $release_name"
    print_info "镜像版本：API=$API_TAG, H5=$H5_TAG, ADMIN=$ADMIN_TAG"
    echo ""

    print_info "开始 Helm 部署（异步模式）..."

    # 使用 helm upgrade --install 异步部署（不等待）
    if helm upgrade --install "$release_name" "$HELM_CHART_DIR" \
      --kube-context "$context" \
      --namespace "$namespace" \
      --create-namespace \
      -f "$values_file" \
      --set image.api.tag="$API_TAG" \
      --set image.h5.tag="$H5_TAG" \
      --set image.admin.tag="$ADMIN_TAG" \
      --timeout 5m \
      --wait --no-hooks; then
      echo ""
      # 等待所有组件就绪
      if wait_for_deployments "$namespace" "$context" "$release_name" 300; then
        echo ""
        print_info "✓ 部署完成，所有组件已就绪"
        echo ""
        print_info "Helm Release 状态："
        helm status "$release_name" -n "$namespace" --kube-context "$context" 2>/dev/null || true
        echo ""
        print_info "后续操作："
        print_info "  查看日志: make logs ENV=$env"
        print_info "  查看状态: make status ENV=$env"
        print_info "  查看历史: make history ENV=$env"
        print_info "  回滚:     make rollback ENV=$env"
      else
        echo ""
        print_error "部署超时或失败"
        print_info "查看失败原因："
        print_info "  helm history $release_name -n $namespace"
        print_info "  kubectl get pods -n $namespace -l app.kubernetes.io/instance=$release_name"
        print_info "  kubectl describe pod -n $namespace -l app.kubernetes.io/instance=$release_name"
        print_info "  kubectl logs -n $namespace -l app.kubernetes.io/instance=$release_name --tail=50"
        exit 1
      fi
    else
      echo ""
      print_error "Helm 部署失败，请检查日志"
      print_info "查看失败原因："
      print_info "  helm history $release_name -n $namespace"
      print_info "  kubectl get pods -n $namespace -l app.kubernetes.io/instance=$release_name"
      print_info "  kubectl describe pod -n $namespace -l app.kubernetes.io/instance=$release_name"
      print_info "  kubectl logs -n $namespace -l app.kubernetes.io/instance=$release_name --tail=50"
      exit 1
    fi
    ;;

  status)
    print_info "Helm Release 状态："
    helm status "$release_name" -n "$namespace" --kube-context "$context"
    echo ""
    print_info "Pod 状态："
    kubectl --context "$context" -n "$namespace" get pods -l "app.kubernetes.io/instance=$release_name"
    echo ""
    print_info "Service 状态："
    kubectl --context "$context" -n "$namespace" get svc -l "app.kubernetes.io/instance=$release_name"
    echo ""
    print_info "Ingress 状态："
    kubectl --context "$context" -n "$namespace" get ingress -l "app.kubernetes.io/instance=$release_name" || true
    ;;

  logs)
    # 默认看 API 服务日志
    print_info "查看 API 服务日志（使用 -f 跟踪）："
    kubectl --context "$context" -n "$namespace" logs -l "app.kubernetes.io/name=magic-book-api,app.kubernetes.io/instance=$release_name" --tail=200 -f "${@:-}"
    ;;

  logs-migrate)
    # 查看迁移 Job 日志
    print_info "查找最新的 migration Job..."
    job_name=$(kubectl --context "$context" -n "$namespace" get jobs -l "app=magic-book-migrate,app.kubernetes.io/instance=$release_name" -o name 2>/dev/null | head -1 || true)

    if [[ -z "$job_name" ]]; then
      print_warn "未找到 migration Job"
      print_info "提示：Job 可能在 helm hook 阶段已被清理"
      print_info "使用以下命令查看历史："
      echo "  kubectl --context $context -n $namespace get jobs -l app=magic-book-migrate"
      exit 1
    fi

    print_info "查看 $job_name 日志："
    kubectl --context "$context" -n "$namespace" logs "$job_name" --tail=200
    ;;

  validate)
    print_info "Helm lint 检查..."
    helm lint "$HELM_CHART_DIR" -f "$values_file"
    print_info "Helm template 渲染测试..."
    helm template test "$HELM_CHART_DIR" -f "$values_file" --debug > /dev/null
    print_info "✓ validate OK"
    ;;

  rollback)
    revision="${3:-}"
    print_info "回滚 $release_name 到上一版本..."
    if [[ -n "$revision" ]]; then
      helm rollback "$release_name" "$revision" -n "$namespace" --kube-context "$context"
    else
      helm rollback "$release_name" -n "$namespace" --kube-context "$context"
    fi
    print_info "✓ 回滚成功"
    ;;

  history)
    print_info "部署历史："
    helm history "$release_name" -n "$namespace" --kube-context "$context"
    ;;

esac
