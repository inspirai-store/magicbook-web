#!/usr/bin/env bash
set -euo pipefail

# K8s 部署脚本（多组件聚合）
#
# 用法：
#   ./scripts/k8s-deploy.sh <test|uat> <apply|status|logs|validate>
#
# 说明：
# - 该脚本面向 deployments/k8s/overlays/<env> 的 kustomization
# - 集群 context 映射：
#   test -> k8s-inspirai-admin
#   uat  -> k8s-inspirai-admin
# - dev 环境为本地开发，不使用此脚本

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
DEPLOY_DIR="$PROJECT_ROOT/deployments/k8s/overlays"
VERSIONING="${PROJECT_ROOT}/scripts/versioning.sh"

# 默认镜像仓库（与 Makefile 对齐）
: "${API_IMAGE_REPO:=alexxiong/magic-book-api}"
: "${BOOK_IMAGE_REPO:=alexxiong/magic-book-book}"
: "${ADMIN_IMAGE_REPO:=alexxiong/magic-book-admin}"

print_info() { echo "[INFO] $1"; }
print_error() { echo "[ERROR] $1" >&2; }

# ===================================================================
# Deployment 镜像保护：避免发布失败时把镜像停留在 :latest
# ===================================================================
get_deploy_image() {
  local ns="$1"
  local deploy="$2"
  kubectl -n "$ns" get "deployment/${deploy}" -o jsonpath='{.spec.template.spec.containers[0].image}' 2>/dev/null || true
}

restore_images() {
  local ns="$1"
  local prev_api="$2"
  local prev_book="$3"
  local prev_admin="$4"

  # 仅在 deployment 存在且 prev_image 非空时恢复
  if [[ -n "$prev_api" ]]; then
    print_info "restore image (on failure): magic-book-api=${prev_api}"
    kubectl -n "$ns" set image deployment/magic-book-api api="${prev_api}" >/dev/null 2>&1 || true
  fi
  if [[ -n "$prev_book" ]]; then
    print_info "restore image (on failure): magic-book-book=${prev_book}"
    kubectl -n "$ns" set image deployment/magic-book-book book="${prev_book}" >/dev/null 2>&1 || true
  fi
  if [[ -n "$prev_admin" ]]; then
    print_info "restore image (on failure): magic-book-admin=${prev_admin}"
    kubectl -n "$ns" set image deployment/magic-book-admin admin="${prev_admin}" >/dev/null 2>&1 || true
  fi
}

env="${1:-}"
cmd="${2:-}"

if [[ -z "$env" || -z "$cmd" ]]; then
  print_error "参数不足：需要 <env> <cmd>"
  echo "用法: $0 <test|uat> <apply|status|logs|validate>"
  exit 1
fi

case "$env" in
  test|uat) ;;
  *) print_error "无效 env：$env（仅支持 test/uat，dev 为本地环境）"; exit 1 ;;
esac

case "$cmd" in
  apply|status|logs|validate) ;;
  *) print_error "无效 cmd：$cmd（支持 apply/status/logs/validate）"; exit 1 ;;
esac

# 集群和命名空间映射
case "$env" in
  test) context="k8s-inspirai-admin"; namespace="yuni-ai-test" ;;
  uat)  context="k8s-inspirai-admin"; namespace="yuni-ai-uat" ;;
esac

overlay="$DEPLOY_DIR/$env"
if [[ ! -d "$overlay" ]]; then
  print_error "环境目录不存在：$overlay"
  exit 1
fi

command -v kubectl >/dev/null 2>&1 || { print_error "未找到 kubectl"; exit 1; }
command -v kustomize >/dev/null 2>&1 || { print_error "未找到 kustomize"; exit 1; }

if [[ "$cmd" != "validate" ]]; then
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
    # 计算默认 tag：如果用户没显式传 *_TAG，则自动用 versioning 计算"带版本号 tag"
    is_env_tag() {
      local tag="$1"
      [[ -z "$tag" || "$tag" == "test" || "$tag" == "uat" || "$tag" == "latest" || "$tag" == "test-latest" || "$tag" == "uat-latest" ]]
    }
    
    if [[ -x "$VERSIONING" ]]; then
      # 为每个组件计算独立的版本号 tag
      computed_api_tag="$("$VERSIONING" tag api "$env" 2>/dev/null || true)"
      computed_book_tag="$("$VERSIONING" tag book "$env" 2>/dev/null || true)"
      computed_admin_tag="$("$VERSIONING" tag admin "$env" 2>/dev/null || true)"
      
      # 自动补全 tag（如果未显式指定或使用了环境名作为 tag）
      if is_env_tag "${API_TAG:-}"; then API_TAG="$computed_api_tag"; fi
      if is_env_tag "${BOOK_TAG:-}"; then BOOK_TAG="$computed_book_tag"; fi
      if is_env_tag "${ADMIN_TAG:-}"; then ADMIN_TAG="$computed_admin_tag"; fi
      
      print_info "Computed tags: API=${API_TAG} BOOK=${BOOK_TAG} ADMIN=${ADMIN_TAG}"
      
      # 验证所有必需的 tag 都已计算
      if [[ -z "$API_TAG" || -z "$BOOK_TAG" || -z "$ADMIN_TAG" ]]; then
        print_error "无法计算某些组件的版本号 tag，已中止 apply：请通过 Makefile 发布流程或检查 scripts/versioning.sh"
        exit 1
      fi
    else
      print_error "无法找到 versioning 脚本（$VERSIONING），已中止 apply：请通过 Makefile 发布流程"
      exit 1
    fi

    # 记录发布前镜像（用于失败回滚）
    prev_api_image="$(get_deploy_image "$namespace" "magic-book-api")"
    prev_book_image="$(get_deploy_image "$namespace" "magic-book-book")"
    prev_admin_image="$(get_deploy_image "$namespace" "magic-book-admin")"

    # 失败自动回滚镜像
    trap 'restore_images "'"$namespace"'" "'"$prev_api_image"'" "'"$prev_book_image"'" "'"$prev_admin_image"'"' ERR

    # 使用 kustomize edit 设置正确的镜像 tag
    print_info "更新 kustomization.yaml 镜像 tag..."
    pushd "$overlay" >/dev/null
    # 备份原始 kustomization.yaml
    cp kustomization.yaml kustomization.yaml.bak
    
    api_repo="${API_IMAGE_REPO:-alexxiong/magic-book-api}"
    book_repo="${BOOK_IMAGE_REPO:-alexxiong/magic-book-book}"
    admin_repo="${ADMIN_IMAGE_REPO:-alexxiong/magic-book-admin}"
    
    if [[ -n "${API_TAG:-}" ]]; then
      kustomize edit set image "magic-book-api=${api_repo}:${API_TAG}" 2>/dev/null || true
    fi
    if [[ -n "${BOOK_TAG:-}" ]]; then
      kustomize edit set image "magic-book-book=${book_repo}:${BOOK_TAG}" 2>/dev/null || true
    fi
    if [[ -n "${ADMIN_TAG:-}" ]]; then
      kustomize edit set image "magic-book-admin=${admin_repo}:${ADMIN_TAG}" 2>/dev/null || true
    fi
    popd >/dev/null

    print_info "kustomize build $overlay | kubectl apply -f -"
    kustomize build "$overlay" | kubectl apply -f -
    
    # 恢复原始 kustomization.yaml（避免 git 仓库产生未提交更改）
    mv "${overlay}/kustomization.yaml.bak" "${overlay}/kustomization.yaml"

    # 使用 kubectl set image 覆写 Deployment 的镜像
    if [[ -n "${API_TAG:-}" ]]; then
      print_info "set image: magic-book-api=${api_repo}:${API_TAG}"
      kubectl -n "$namespace" set image deployment/magic-book-api api="${api_repo}:${API_TAG}" || true
    fi
    if [[ -n "${BOOK_TAG:-}" ]]; then
      print_info "set image: magic-book-book=${book_repo}:${BOOK_TAG}"
      kubectl -n "$namespace" set image deployment/magic-book-book book="${book_repo}:${BOOK_TAG}" || true
    fi
    if [[ -n "${ADMIN_TAG:-}" ]]; then
      print_info "set image: magic-book-admin=${admin_repo}:${ADMIN_TAG}"
      kubectl -n "$namespace" set image deployment/magic-book-admin admin="${admin_repo}:${ADMIN_TAG}" || true
    fi

    # apply 成功：取消失败回滚 trap
    trap - ERR

    print_info "等待 rollout：namespace=$namespace"
    kubectl -n "$namespace" rollout status deployment/magic-book-api --timeout=300s || true
    kubectl -n "$namespace" rollout status deployment/magic-book-book --timeout=300s || true
    kubectl -n "$namespace" rollout status deployment/magic-book-admin --timeout=300s || true
    ;;
  status)
    kubectl -n "$namespace" get pods -o wide
    kubectl -n "$namespace" get svc
    kubectl -n "$namespace" get ingress || true
    ;;
  logs)
    # 默认看 api 服务日志
    kubectl -n "$namespace" logs -l app=magic-book-api --tail=200 -f
    ;;
  validate)
    print_info "kustomize build 验证"
    kustomize build "$overlay" >/dev/null
    print_info "kubectl client dry-run 验证"
    kustomize build "$overlay" | kubectl apply --dry-run=client -f - >/dev/null
    print_info "validate OK"
    ;;
esac

