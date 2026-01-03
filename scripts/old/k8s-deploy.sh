#!/usr/bin/env bash
set -euo pipefail

# K8s 部署脚本（Helm 版本）
#
# 用法：
#   ./scripts/k8s-deploy.sh <dev|staging|prod> <apply|status|logs|validate|rollback|history|logs-migrate>
#   兼容旧命令：
#   ./scripts/k8s-deploy.sh <test|uat> <apply|status|logs|validate|rollback|history|logs-migrate>
#
# 说明：
#   - 该脚本面向 helm/magic-book Chart
#   - 集群 context 映射：
#     test/dev -> inner (yuni-ai-test)
#     uat/staging -> k8s-inspirai-admin (yuni-ai-uat)
#     prod -> K8S_CONTEXT_PROD (yuni-ai-prod)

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
  echo "用法: $0 <dev|staging|prod> <apply|status|logs|validate|rollback|history|logs-migrate>"
  exit 1
fi

# 兼容旧环境名
case "$env" in
  test) env="dev" ;;
  uat)  env="staging" ;;
esac

case "$env" in
  dev|staging|prod) ;;
  *) print_error "无效 env：$env（支持 dev/staging/prod；兼容 test/uat）"; exit 1 ;;
esac

case "$cmd" in
  apply|status|logs|validate|rollback|history|logs-migrate) ;;
  *) print_error "无效 cmd：$cmd（支持 apply/status/logs/validate/rollback/history/logs-migrate）"; exit 1 ;;
esac

# 集群和命名空间映射（设置默认值）
context=""
namespace=""
case "$env" in
  dev)
    context="inner"
    namespace="yuni-ai-test"
    ;;
  staging)
    context="k8s-inspirai-admin"
    namespace="yuni-ai-uat"
    ;;
  prod)
    context="${K8S_CONTEXT_PROD:-}"
    namespace="${K8S_NAMESPACE_PROD:-yuni-ai-prod}"
    ;;
esac

# 验证必需变量
if [[ -z "$namespace" ]]; then
  print_error "namespace 变量未设置（env=$env）"
  exit 1
fi

if [[ "$env" == "prod" && -z "${context:-}" ]]; then
  print_error "prod 未配置 K8S_CONTEXT_PROD（已中止）"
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

# 切换 kubectl context（logs 等命令需要）
if [[ "$cmd" != "validate" && "$cmd" != "lint" ]]; then
  print_info "切换 kubectl context：$context"
  if kubectl config get-contexts "$context" &>/dev/null; then
    kubectl config use-context "$context" >/dev/null
  else
    print_error "kubectl context 不存在：$context"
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

    print_info "开始 Helm 部署..."

    # 使用 helm upgrade --install 部署
    if helm upgrade --install "$release_name" "$HELM_CHART_DIR" \
      --namespace "$namespace" \
      --create-namespace \
      -f "$values_file" \
      --set image.api.tag="$API_TAG" \
      --set image.h5.tag="$H5_TAG" \
      --set image.admin.tag="$ADMIN_TAG" \
      --timeout 15m \
      --wait \
      --wait-for-jobs; then
      echo ""
      print_info "✓ 部署成功"
      echo ""
      print_info "Helm Release 状态："
      helm status "$release_name" -n "$namespace" || true
      echo ""
      print_info "Pod 状态："
      kubectl -n "$namespace" get pods -l "app.kubernetes.io/instance=$release_name" || true
      echo ""
      print_info "后续操作："
      print_info "  查看日志: make logs ENV=$env"
      print_info "  查看状态: make status ENV=$env"
      print_info "  查看历史: make history ENV=$env"
      print_info "  回滚:     make rollback ENV=$env"
    else
      echo ""
      print_error "部署失败，请检查日志"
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
    helm status "$release_name" -n "$namespace"
    echo ""
    print_info "Pod 状态："
    kubectl -n "$namespace" get pods -l "app.kubernetes.io/instance=$release_name"
    echo ""
    print_info "Service 状态："
    kubectl -n "$namespace" get svc -l "app.kubernetes.io/instance=$release_name"
    echo ""
    print_info "Ingress 状态："
    kubectl -n "$namespace" get ingress -l "app.kubernetes.io/instance=$release_name" || true
    ;;

  logs)
    # 默认看 API 服务日志
    print_info "查看 API 服务日志（使用 -f 跟踪）："
    kubectl -n "$namespace" logs -l "app.kubernetes.io/name=magic-book-api,app.kubernetes.io/instance=$release_name" --tail=200 -f "${@:-}"
    ;;

  logs-migrate)
    # 查看迁移 Job 日志
    print_info "查找最新的 migration Job..."
    job_name=$(kubectl -n "$namespace" get jobs -l "app=magic-book-migrate,app.kubernetes.io/instance=$release_name" -o name 2>/dev/null | head -1 || true)

    if [[ -z "$job_name" ]]; then
      print_warn "未找到 migration Job"
      print_info "提示：Job 可能在 helm hook 阶段已被清理"
      print_info "使用以下命令查看历史："
      echo "  kubectl -n $namespace get jobs -l app=magic-book-migrate"
      exit 1
    fi

    print_info "查看 $job_name 日志："
    kubectl -n "$namespace" logs "$job_name" --tail=200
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
      helm rollback "$release_name" "$revision" -n "$namespace"
    else
      helm rollback "$release_name" -n "$namespace"
    fi
    print_info "✓ 回滚成功"
    ;;

  history)
    print_info "部署历史："
    helm history "$release_name" -n "$namespace"
    ;;

esac
