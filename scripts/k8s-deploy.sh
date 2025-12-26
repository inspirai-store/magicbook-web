#!/usr/bin/env bash
set -euo pipefail

# K8s 部署脚本（多组件聚合）
#
# 用法：
#   ./scripts/k8s-deploy.sh <dev|staging|prod> <apply|status|logs|validate>
#   兼容旧命令：
#   ./scripts/k8s-deploy.sh <test|uat> <apply|status|logs|validate>（会映射到 dev/staging）
#
# 说明：
# - 该脚本面向 k8s/overlays/<env> 的 kustomization
# - 集群 context 映射：
#   test -> inner
#   uat  -> k8s-inspirai-admin
# - dev 环境为本地开发，不使用此脚本

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
DEPLOY_DIR="$PROJECT_ROOT/k8s/overlays"
VERSIONING="${PROJECT_ROOT}/scripts/versioning.sh"

# 默认镜像仓库（与 Makefile 对齐）
: "${API_IMAGE_REPO:=yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api}"
: "${BOOK_IMAGE_REPO:=yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-book}"
: "${ADMIN_IMAGE_REPO:=yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-admin}"

print_info() { echo "[INFO] $1"; }
print_error() { echo "[ERROR] $1" >&2; }

to_vpc_registry_if_needed() {
  local repo="$1"
  # 仅 UAT 环境使用 VPC registry 域名节省流量（集群侧拉取镜像）
  if [[ "${env:-}" == "uat" ]]; then
    repo="${repo/yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni-registry-vpc.cn-shenzhen.cr.aliyuncs.com}"
  fi
  echo "$repo"
}

env="${1:-}"
cmd="${2:-}"

if [[ -z "$env" || -z "$cmd" ]]; then
  print_error "参数不足：需要 <env> <cmd>"
  echo "用法: $0 <dev|staging|prod> <apply|status|logs|validate>"
  exit 1
fi

case "$env" in
  # 兼容：旧环境名 -> 新环境名
  test) env="dev" ;;
  uat)  env="staging" ;;
esac

case "$env" in
  dev|staging|prod) ;;
  *) print_error "无效 env：$env（支持 dev/staging/prod；兼容 test/uat）"; exit 1 ;;
esac

case "$cmd" in
  apply|status|logs|validate) ;;
  *) print_error "无效 cmd：$cmd（支持 apply/status/logs/validate）"; exit 1 ;;
esac

# 集群和命名空间映射
case "$env" in
  # dev/staging 的命名空间沿用现有集群配置（避免破坏现有发布）
  dev)     context="inner"; namespace="yuni-ai-test" ;;
  staging) context="k8s-inspirai-admin"; namespace="yuni-ai-uat" ;;
  prod)    context="${K8S_CONTEXT_PROD:-}"; namespace="${K8S_NAMESPACE_PROD:-yuni-ai-prod}" ;;
esac

if [[ "$env" == "prod" && -z "${context:-}" ]]; then
  print_error "prod 未配置 K8S_CONTEXT_PROD（已中止）"
  exit 1
fi

# Deployment 名称前缀（与 kustomization 的 namePrefix 对应）
deploy_prefix="${env}-"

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
      [[ -z "$tag" || "$tag" == "dev" || "$tag" == "staging" || "$tag" == "prod" || "$tag" == "test" || "$tag" == "uat" || "$tag" == "latest" || "$tag" == "dev-latest" || "$tag" == "staging-latest" || "$tag" == "prod-latest" ]]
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

    # 使用 kustomize edit 设置正确的镜像 tag
    print_info "更新 kustomization.yaml 镜像 tag..."
    pushd "$overlay" >/dev/null
    # 备份原始 kustomization.yaml
    cp kustomization.yaml kustomization.yaml.bak
    
    api_repo="$(to_vpc_registry_if_needed "${API_IMAGE_REPO:-yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api}")"
    book_repo="$(to_vpc_registry_if_needed "${BOOK_IMAGE_REPO:-yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-book}")"
    admin_repo="$(to_vpc_registry_if_needed "${ADMIN_IMAGE_REPO:-yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-admin}")"
    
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

    # 先执行数据库迁移 Job，再部署其余资源（避免多副本并发迁移 / 结构不一致）
    tmp_dir="$(mktemp -d)"
    tmp_all="${tmp_dir}/all.yaml"
    tmp_prereq="${tmp_dir}/prereq.yaml"
    tmp_job="${tmp_dir}/job.yaml"
    tmp_rest="${tmp_dir}/rest.yaml"
    cleanup_tmp() { rm -rf "${tmp_dir}"; }
    trap cleanup_tmp EXIT

    print_info "渲染 kustomize 清单（用于拆分迁移 Job）..."
    kustomize build "$overlay" > "$tmp_all"

    job_name="${deploy_prefix}magic-book-migrate"

    # 按 YAML document 拆分：先应用 ConfigMap/Secret，再跑迁移 Job，最后 apply 其它资源
    awk -v prereq="$tmp_prereq" -v job="$tmp_job" -v rest="$tmp_rest" -v jobName="$job_name" '
      function flush() {
        if (doc == "") return
        out = rest
        if ((kind == "ConfigMap" && name == "magic-book-config") || (kind == "Secret" && name == "magic-book-secret")) out = prereq
        if (kind == "Job" && name == jobName) out = job
        print doc >> out
        print "---" >> out
        doc = ""; kind = ""; name = ""; in_metadata = 0
      }
      /^---[[:space:]]*$/ { flush(); next }
      {
        doc = doc $0 "\n"
        if ($0 ~ /^kind:[[:space:]]*/) { kind = $2 }
        if ($0 ~ /^metadata:[[:space:]]*$/) { in_metadata = 1 }
        if (in_metadata && $0 ~ /^  name:[[:space:]]*/) { name = $2 }
        if (in_metadata && $0 ~ /^[^ ]/ && $0 !~ /^metadata:/) { in_metadata = 0 }
      }
      END { flush() }
    ' "$tmp_all"

    if [[ -s "$tmp_prereq" ]]; then
      print_info "apply prereq（ConfigMap/Secret）..."
      kubectl -n "$namespace" apply -f "$tmp_prereq"
    fi

    if [[ -s "$tmp_job" ]]; then
      print_info "run migration job: $job_name"
      kubectl -n "$namespace" delete job "$job_name" --ignore-not-found >/dev/null 2>&1 || true
      kubectl -n "$namespace" apply -f "$tmp_job"
      kubectl -n "$namespace" wait --for=condition=complete "job/$job_name" --timeout=300s || {
        print_error "迁移 Job 未在超时时间内完成：$job_name"
        kubectl -n "$namespace" logs "job/$job_name" --tail=200 || true
        exit 1
      }
      print_info "migration job completed: $job_name"
    else
      print_error "未找到迁移 Job 清单（kind=Job name=$job_name），已中止 apply"
      exit 1
    fi

    print_info "apply remaining resources..."
    kubectl apply -f "$tmp_rest"

    # 恢复原始 kustomization.yaml（避免 git 仓库产生未提交更改）
    mv "${overlay}/kustomization.yaml.bak" "${overlay}/kustomization.yaml"

    # 使用 kubectl set image 覆写 Deployment 的镜像（使用带前缀的名称）
    if [[ -n "${API_TAG:-}" ]]; then
      print_info "set image: ${deploy_prefix}magic-book-api=${api_repo}:${API_TAG}"
      kubectl -n "$namespace" set image deployment/${deploy_prefix}magic-book-api api="${api_repo}:${API_TAG}" || true
    fi
    if [[ -n "${BOOK_TAG:-}" ]]; then
      print_info "set image: ${deploy_prefix}magic-book-book=${book_repo}:${BOOK_TAG}"
      kubectl -n "$namespace" set image deployment/${deploy_prefix}magic-book-book book="${book_repo}:${BOOK_TAG}" || true
    fi
    if [[ -n "${ADMIN_TAG:-}" ]]; then
      print_info "set image: ${deploy_prefix}magic-book-admin=${admin_repo}:${ADMIN_TAG}"
      kubectl -n "$namespace" set image deployment/${deploy_prefix}magic-book-admin admin="${admin_repo}:${ADMIN_TAG}" || true
    fi

    print_info "等待 rollout：namespace=$namespace"
    kubectl -n "$namespace" rollout status deployment/${deploy_prefix}magic-book-api --timeout=300s || true
    kubectl -n "$namespace" rollout status deployment/${deploy_prefix}magic-book-book --timeout=300s || true
    kubectl -n "$namespace" rollout status deployment/${deploy_prefix}magic-book-admin --timeout=300s || true
    ;;
  status)
    kubectl -n "$namespace" get pods -o wide
    kubectl -n "$namespace" get svc
    kubectl -n "$namespace" get ingress || true
    ;;
  logs)
    # 默认看 api 服务日志（使用带前缀的 label）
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
