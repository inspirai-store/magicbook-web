#!/bin/bash
# 创建测试环境 Secret
# 用法: ./scripts/create-test-secret.sh [namespace]

set -e

NAMESPACE=${1:-yuni-ai-test}
SECRET_NAME="magic-book"

echo "正在为命名空间 '$NAMESPACE' 创建 Secret '$SECRET_NAME'..."

kubectl create secret generic "$SECRET_NAME" \
  --from-literal=mysql-dsn='devuser:kyeO0JYhhO3R4XLeQg6APRgXTi/XAimp@tcp(mysql.dev-services.svc.cluster.local:3306)/devdb?charset=utf8mb4&parseTime=True&loc=Local' \
  --from-literal=redis-password='HL+4E5JXv2zGQ1TivobhKcNvXtdSB189' \
  --from-literal=jwt-secret='test-jwt-secret-change-me' \
  --from-literal=minio-access-key='minioadmin' \
  --from-literal=minio-secret-key='c4vap2id5+D3iacpxXa5/2nBDK9rmVC6' \
  --from-literal=gemini-api-key='' \
  --namespace="$NAMESPACE" \
  --dry-run=client -o yaml | kubectl apply -f -

echo "Secret 创建成功!"
echo ""
echo "验证 Secret:"
kubectl get secret "$SECRET_NAME" -n "$NAMESPACE" -o jsonpath='{.data}' | jq 'keys'
