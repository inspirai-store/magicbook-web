#!/usr/bin/env bash
set -euo pipefail

# 启动本地中间件环境（mysql+redis+minio 可选），用于本地联调。

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [[ ! -f "${ROOT_DIR}/deployments/local/docker-compose.yml" ]]; then
  echo "[docker-up] deployments/local/docker-compose.yml 不存在" >&2
  exit 1
fi

mkdir -p "${ROOT_DIR}/debug/volumes" "${ROOT_DIR}/debug/log"

docker compose -f "${ROOT_DIR}/deployments/local/docker-compose.yml" up -d
echo "[docker-up] done"


