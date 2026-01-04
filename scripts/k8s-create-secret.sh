#!/usr/bin/env bash
set -euo pipefail

# K8s Secret 创建脚本
#
# 用法：
#   ./scripts/k8s-create-secret.sh <test|uat|prd>
#
# 说明：
#   - 从 config/env/.env.x 读取环境变量
#   - 创建 Kubernetes Secret 并推送到对应环境
#   - 环境映射：
#     test → .env.test (inner/yuni-ai-test)
#     uat → .env.uat (aliyun/yuni-ai-uat)
#     prd → .env.prd (aliyun/yuni-ai)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
ENV_DIR="${PROJECT_ROOT}/config/env"

print_info() { echo "[INFO] $1"; }
print_error() { echo "[ERROR] $1" >&2; }
print_warn() { echo "[WARN] $1" >&2; }

env="${1:-}"

if [[ -z "$env" ]]; then
  print_error "参数不足：需要 <env>"
  echo "用法: $0 <test|uat|prd>"
  exit 1
fi

case "$env" in
  test|uat|prd) ;;
  *) print_error "无效 env：$env（支持 test/uat/prd）"; exit 1 ;;
esac

# 环境映射：env → .env 文件名
case "$env" in
  test) env_file=".env.test" ;;
  uat)  env_file=".env.uat" ;;
  prd)  env_file=".env.prd" ;;
esac

env_file_path="${ENV_DIR}/${env_file}"

if [[ ! -f "$env_file_path" ]]; then
  print_error "环境变量文件不存在：$env_file_path"
  print_info "请创建该文件，参考：${ENV_DIR}/.env.example"
  exit 1
fi

# 集群和命名空间映射
context=""
namespace=""
secret_name="magic-book-${env}"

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


print_info "环境配置："
print_info "  env: $env"
print_info "  env_file: $env_file_path"
print_info "  context: $context"
print_info "  namespace: $namespace"
print_info "  secret_name: $secret_name"
echo ""

# 验证 kubectl context 存在（不切换，使用 --context 参数）
print_info "使用 kubectl context：${context:-}（不切换当前 context）"
if ! kubectl config get-contexts "${context:-}" &>/dev/null; then
  print_error "kubectl context 不存在：${context:-}"
  exit 1
fi

# 检查 secret 是否已存在
if kubectl --context "$context" -n "$namespace" get secret "$secret_name" &>/dev/null; then
  print_warn "Secret $secret_name 已存在于 namespace $namespace"
  read -p "是否覆盖？(输入 yes 继续): " confirmation
  if [[ "$confirmation" != "yes" ]]; then
    print_info "已取消"
    exit 0
  fi
  print_info "删除现有 Secret..."
  kubectl --context "$context" -n "$namespace" delete secret "$secret_name"
fi

# 从 .env 文件读取环境变量并创建 Secret
print_info "从 $env_file 读取环境变量..."

# 使用 kubectl create secret generic --from-literal 创建 Secret
# 需要从 .env 文件中提取需要的变量

# 临时文件存储环境变量
tmp_env_file=$(mktemp)
trap "rm -f $tmp_env_file" EXIT

# 从 .env 文件中提取有效的环境变量（跳过注释和空行）
grep -E '^[A-Z_]+=|^export [A-Z_]+=' "$env_file_path" | sed 's/^export //' > "$tmp_env_file"

# 声明关联数组存储变量
declare -A env_vars

# 解析环境变量到数组
while IFS='=' read -r key value; do
  # 跳过空行和注释
  [[ -z "$key" || "$key" =~ ^# ]] && continue

  # 移除值的引号（外层）
  value="${value#\"}"
  value="${value%\"}"
  value="${value#\'}"
  value="${value%\'}"

  env_vars["$key"]="$value"
done < "$tmp_env_file"

# 构建 MYSQL_DSN（如果不存在）
if [[ -z "${env_vars[MYSQL_DSN]:-}" ]]; then
  mysql_host="${env_vars[MYSQL_HOST]:-}"
  mysql_port="${env_vars[MYSQL_PORT]:-3306}"
  mysql_user="${env_vars[MYSQL_USER]:-}"
  mysql_password="${env_vars[MYSQL_PASSWORD]:-}"
  mysql_database="${env_vars[MYSQL_DATABASE]:-}"

  if [[ -n "$mysql_host" && -n "$mysql_user" && -n "$mysql_password" && -n "$mysql_database" ]]; then
    env_vars[MYSQL_DSN]="$mysql_user:$mysql_password@tcp($mysql_host:$mysql_port)/$mysql_database?charset=utf8mb4&parseTime=True&loc=Local"
    print_info "  构建 MYSQL_DSN"
  fi
fi

# 构建 --from-literal 参数（使用 Helm 期望的键名格式）
literal_args=()
add_secret_value() {
  local key="$1"
  local env_key="$2"
  local value="${env_vars[$env_key]:-}"

  # 始终添加，即使为空（防止 Pod 启动时找不到 key）
  literal_args+=(--from-literal="${key}=${value}")
  if [[ -n "$value" ]]; then
    print_info "  添加: $key (有值)"
  else
    print_info "  添加: $key (空值)"
  fi
}

add_secret_value "mysql-dsn" "MYSQL_DSN"
add_secret_value "redis-password" "REDIS_PASSWORD"
add_secret_value "jwt-secret" "JWT_SECRET"
add_secret_value "minio-access-key" "MINIO_ACCESS_KEY"
add_secret_value "minio-secret-key" "MINIO_SECRET_KEY"
add_secret_value "gemini-api-key" "GEMINI_API_KEY"
add_secret_value "wechat-app-id" "WECHAT_APP_ID"
add_secret_value "wechat-app-secret" "WECHAT_APP_SECRET"
add_secret_value "mongo-password" "MONGO_PASSWORD"

if [[ ${#literal_args[@]} -eq 0 ]]; then
  print_error "未找到有效的环境变量"
  exit 1
fi

echo ""
print_info "创建 Secret：$secret_name"

if kubectl --context "$context" -n "$namespace" create secret generic "$secret_name" "${literal_args[@]}"; then
  echo ""
  print_info "✓ Secret 创建成功"
  echo ""
  print_info "Secret 详情："
  kubectl --context "$context" -n "$namespace" describe secret "$secret_name"
  echo ""
  print_info "后续操作："
  print_info "  确认 values 文件中设置：secret.create: false"
  print_info "  部署: make deploy ENV=$env"
else
  print_error "Secret 创建失败"
  exit 1
fi
