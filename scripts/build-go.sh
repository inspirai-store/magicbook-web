#!/usr/bin/env bash
set -euo pipefail

# 编译 go 后端到 debug/bin/api，便于本地调试与统一产物归档。

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_DIR="${ROOT_DIR}/debug/bin"

mkdir -p "${OUT_DIR}"

if [[ ! -d "${ROOT_DIR}/services/api" ]]; then
  echo "[build-go] services/api/ 目录不存在，请先创建后端工程" >&2
  exit 1
fi

pushd "${ROOT_DIR}/services/api" >/dev/null
GOOS=${GOOS:-$(go env GOOS)}
GOARCH=${GOARCH:-$(go env GOARCH)}

echo "[build-go] GOOS=${GOOS} GOARCH=${GOARCH}"
go build -o "${OUT_DIR}/api" ./cmd/api
echo "[build-go] ✅ 输出: ${OUT_DIR}/api"
popd >/dev/null



