#!/usr/bin/env bash
set -euo pipefail

# 关闭本地 docker-compose 环境。

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [[ ! -f "${ROOT_DIR}/deployments/local/docker-compose.yml" ]]; then
  echo "[docker-down] deployments/local/docker-compose.yml 不存在" >&2
  exit 1
fi

docker compose -f "${ROOT_DIR}/deployments/local/docker-compose.yml" down
echo "[docker-down] done"


