#!/usr/bin/env bash
set -euo pipefail

# scripts/versioning.sh
# 版本文件：项目根目录 version.json
# 约定：
# - 每个组件（api, book, admin）有独立的版本号后缀
# - test/uat tag：{version}-{env}-{ver}
# - 指纹：基于工作区文件内容的 sha256（包含未提交的更改）
#
# 依赖：
# - jq

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
VERSION_FILE="${PROJECT_ROOT}/version.json"

# 组件目录映射
declare -A COMPONENT_DIRS=(
  ["api"]="services/api"
  ["book"]="services/book"
  ["admin"]="services/admin"
)

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || { echo "[ERROR] missing command: $1" >&2; exit 1; }
}

sha256_hex() {
  # 兼容 macOS/Linux
  if command -v sha256sum >/dev/null 2>&1; then
    printf "%s" "$1" | sha256sum | awk '{print $1}'
  else
    printf "%s" "$1" | shasum -a 256 | awk '{print $1}'
  fi
}

read_json() {
  local jq_expr="$1"
  jq -r "$jq_expr" "$VERSION_FILE"
}

write_json_atomic() {
  local tmp
  tmp="$(mktemp "${VERSION_FILE}.tmp.XXXXXX")"
  cat >"$tmp"
  mv "$tmp" "$VERSION_FILE"
}

# 计算组件目录的 fingerprint（基于工作区文件内容）
calc_component_fingerprint() {
  local component="$1"
  local dir="${COMPONENT_DIRS[$component]:-}"
  
  if [[ -z "$dir" ]]; then
    echo "[ERROR] unknown component: $component" >&2
    exit 1
  fi
  
  local component_path="${PROJECT_ROOT}/${dir}"
  
  if [[ ! -d "$component_path" ]]; then
    echo "" # 目录不存在，返回空
    return 0
  fi
  
  # 计算目录下所有文件的内容 hash
  # 排除 node_modules, build, dist, logs 等临时目录
  local hash_input
  if command -v sha256sum >/dev/null 2>&1; then
    hash_input=$(find "$component_path" -type f \
      -not -path '*/node_modules/*' \
      -not -path '*/build/*' \
      -not -path '*/dist/*' \
      -not -path '*/logs/*' \
      -not -path '*/.git/*' \
      -not -path '*/coverage/*' \
      -not -path '*/.next/*' \
      -not -path '*/__pycache__/*' \
      2>/dev/null | \
      sort | \
      xargs sha256sum 2>/dev/null | \
      sort | \
      awk '{print $1}' | \
      tr '\n' '|')
  else
    hash_input=$(find "$component_path" -type f \
      -not -path '*/node_modules/*' \
      -not -path '*/build/*' \
      -not -path '*/dist/*' \
      -not -path '*/logs/*' \
      -not -path '*/.git/*' \
      -not -path '*/coverage/*' \
      -not -path '*/.next/*' \
      -not -path '*/__pycache__/*' \
      2>/dev/null | \
      sort | \
      xargs shasum -a 256 2>/dev/null | \
      sort | \
      awk '{print $1}' | \
      tr '\n' '|')
  fi
  
  sha256_hex "$hash_input"
}

get_version() {
  need_cmd jq
  read_json '.version'
}

get_component_env_ver() {
  need_cmd jq
  local component="$1"
  local env="$2"
  read_json ".components.\"${component}\".\"${env}\".ver // 0"
}

get_component_env_fingerprint() {
  need_cmd jq
  local component="$1"
  local env="$2"
  read_json ".components.\"${component}\".\"${env}\".fingerprint // \"\""
}

get_component_env_prev_fingerprint() {
  need_cmd jq
  local component="$1"
  local env="$2"
  read_json ".components.\"${component}\".\"${env}\".prev_fingerprint // \"\""
}

compute_tag() {
  local component="$1"
  local env="$2"
  local version="$3"
  local ver="$4"
  # test/uat 使用 {version}-{env}-{ver} 格式
  echo "${version}-${env}-${ver}"
}

# bump_if_changed <component> <env> <new_fp>
# 输出：echo "<new_ver>|<changed(0/1)>"
bump_if_changed() {
  need_cmd jq
  local component="$1"
  local env="$2"
  local new_fp="$3"
  local old_fp old_ver new_ver
  old_fp="$(get_component_env_fingerprint "$component" "$env")"
  old_ver="$(get_component_env_ver "$component" "$env")"
  
  if [[ "$old_fp" == "$new_fp" && "$old_fp" != "" ]]; then
    echo "${old_ver}|0"
    return 0
  fi
  new_ver="$((old_ver + 1))"
  echo "${new_ver}|1"
}

apply_bump() {
  need_cmd jq
  local component="$1"
  local env="$2"
  local new_ver="$3"
  local new_fp="$4"
  local version old_fp
  version="$(get_version)"
  old_fp="$(get_component_env_fingerprint "$component" "$env")"
  
  jq \
    --arg component "$component" \
    --arg env "$env" \
    --argjson ver "$new_ver" \
    --arg fp "$new_fp" \
    --arg prev_fp "$old_fp" \
    --arg version "$version" \
    '.components[$component][$env].ver=$ver | 
     .components[$component][$env].fingerprint=$fp | 
     .components[$component][$env].prev_fingerprint=$prev_fp | 
     .version=$version' \
    "$VERSION_FILE" | write_json_atomic
}

case "${1:-}" in
  version)
    get_version
    ;;
  fingerprint)
    # scripts/versioning.sh fingerprint <component>
    component="${2:-}"
    [[ -n "$component" ]] || { echo "usage: $0 fingerprint <component>" >&2; exit 2; }
    calc_component_fingerprint "$component"
    ;;
  tag)
    # scripts/versioning.sh tag <component> <env>
    component="${2:-}"
    env="${3:-}"
    [[ -n "$component" && -n "$env" ]] || { echo "usage: $0 tag <component> <env>" >&2; exit 2; }
    v="$(get_version)"
    ev="$(get_component_env_ver "$component" "$env")"
    compute_tag "$component" "$env" "$v" "$ev"
    ;;
  bump-preview)
    # scripts/versioning.sh bump-preview <component> <env>
    component="${2:-}"
    env="${3:-}"
    [[ -n "$component" && -n "$env" ]] || { echo "usage: $0 bump-preview <component> <env>" >&2; exit 2; }
    fp="$(calc_component_fingerprint "$component")"
    bump_if_changed "$component" "$env" "$fp"
    ;;
  bump-apply)
    # scripts/versioning.sh bump-apply <component> <env>
    component="${2:-}"
    env="${3:-}"
    [[ -n "$component" && -n "$env" ]] || { echo "usage: $0 bump-apply <component> <env>" >&2; exit 2; }
    need_cmd jq
    fp="$(calc_component_fingerprint "$component")"
    out="$(bump_if_changed "$component" "$env" "$fp")"
    new_ver="${out%%|*}"
    changed="${out##*|}"
    if [[ "$changed" == "1" ]]; then
      apply_bump "$component" "$env" "$new_ver" "$fp"
    fi
    echo "${new_ver}|${changed}"
    ;;
  *)
    echo "usage: $0 {version|fingerprint <component>|tag <component> <env>|bump-preview <component> <env>|bump-apply <component> <env>}" >&2
    exit 2
    ;;
esac

