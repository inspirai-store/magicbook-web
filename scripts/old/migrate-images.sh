#!/bin/bash
# 镜像迁移脚本：从 Docker Hub 拉取并推送到阿里云私有仓库 (common 命名空间)

REGISTRY="yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/common"

# 待迁移镜像列表 (格式: "原镜像名:版本")
IMAGES=(
    "mysql:8.0"
    "redis:7-alpine"
    "minio/minio:latest"
    "minio/mc:latest"
    "golang:1.23-alpine"
    "node:20-alpine"
    "nginx:alpine"
    "alpine:3.19"
)

echo "==> 开始镜像迁移到 ${REGISTRY}..."

for IMAGE in "${IMAGES[@]}"; do
    # 处理镜像名（如果是 minio/minio:latest 这种，取最后一级作为 tag 后的名字）
    BASE_NAME=$(echo ${IMAGE} | awk -F'/' '{print $NF}')
    TARGET="${REGISTRY}/${BASE_NAME}"

    echo "---------------------------------------------------"
    echo "[1/3] Pulling: ${IMAGE}"
    docker pull ${IMAGE}

    echo "[2/3] Tagging: ${IMAGE} -> ${TARGET}"
    docker tag ${IMAGE} ${TARGET}

    echo "[3/3] Pushing: ${TARGET}"
    docker push ${TARGET}
done

echo "---------------------------------------------------"
echo "==> 镜像迁移完成！"

