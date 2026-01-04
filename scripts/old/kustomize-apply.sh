#!/usr/bin/env bash
set -euo pipefail

# 应用指定环境的 Kustomize overlay（dev/staging/prod）。
# 用法：scripts/kustomize-apply.sh dev

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_NAME="${1:-}"

if [[ -z "${ENV_NAME}" ]]; then
  echo "用法: $0 <dev|staging|prod>（兼容 test/uat）" >&2
  exit 1
fi

# 兼容：旧环境名 -> 新环境名
case "${ENV_NAME}" in
  test) ENV_NAME="dev" ;;
  uat)  ENV_NAME="staging" ;;
esac

OVERLAY_DIR="${ROOT_DIR}/k8s/overlays/${ENV_NAME}"
if [[ ! -d "${OVERLAY_DIR}" ]]; then
  echo "[kustomize-apply] overlay 不存在: ${OVERLAY_DIR}" >&2
  exit 1
fi

kubectl apply -k "${OVERLAY_DIR}"
echo "[kustomize-apply] applied: ${ENV_NAME}"


