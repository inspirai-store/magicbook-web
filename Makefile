.PHONY: help front-dev front admin-dev admin go go-dev up-local down-local k8s-dev k8s-test k8s-uat

help:
	@echo "Magic Book Monorepo Makefile"
	@echo "前端相关:"
	@echo "  front-dev        - 启动 book 前端开发服务器"
	@echo "  front            - 构建 book 前端"
	@echo "  admin-dev        - 启动 admin 前端开发服务器"
	@echo "  admin            - 构建 admin 前端"
	@echo "后端相关:"
	@echo "  go-dev           - 运行 Go 后端（开发模式）"
	@echo "  go               - 编译 Go 后端"
	@echo "本地部署:"
	@echo "  up-local         - 启动本地 Docker Compose"
	@echo "  down-local       - 停止本地 Docker Compose"
	@echo "K8s部署:"
	@echo "  k8s-dev          - 部署到 dev K8s 环境"
	@echo "  k8s-test         - 部署到 test K8s 环境"
	@echo "  k8s-uat          - 部署到 uat K8s 环境"

# 前端 book 相关
.PHONY: front-dev
front-dev:
	@echo "==> 启动 book 前端开发服务器..."
	cd book && yarn dev

.PHONY: front
front:
	@echo "==> 构建 book 前端..."
	yarn workspace book build
	@echo "==> book 前端构建产物已输出到 book/dist/"

# 前端 admin 相关
.PHONY: admin-dev
admin-dev:
	@echo "==> 启动 admin 前端开发服务器..."
	cd admin && yarn dev

.PHONY: admin
admin:
	@echo "==> 构建 admin 前端..."
	yarn workspace admin build
	@echo "==> admin 前端构建产物已输出到 admin/dist/"

# Go 后端相关
.PHONY: go
go:
	@echo "==> 编译 Go 后端..."
	@scripts/build-go.sh

.PHONY: go-dev
go-dev:
	@echo "==> 运行 Go 后端（开发模式）..."
	# 本地开发默认使用本机中间件（不要用 docker-compose 启动）
	# 说明：之前这里直接运行 ./debug/bin/api，未注入 MYSQL_DSN，会走 go/internal/config/config.go 的默认 root:password 导致 1045
	# 如需覆盖请在命令前自行 export 对应环境变量
	cd go && \
	MYSQL_DSN="$${MYSQL_DSN:-root:root123@tcp(127.0.0.1:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local}" \
	REDIS_ADDR="$${REDIS_ADDR:-localhost:6379}" \
	REDIS_PASSWORD="$${REDIS_PASSWORD:-}" \
	MINIO_ENDPOINT="$${MINIO_ENDPOINT:-localhost:9000}" \
	MINIO_ACCESS_KEY="$${MINIO_ACCESS_KEY:-minioadmin}" \
	MINIO_SECRET_KEY="$${MINIO_SECRET_KEY:-minioadmin123}" \
	MINIO_BUCKET="$${MINIO_BUCKET:-magicbook}" \
	go run cmd/api/main.go

# 本地 Docker Compose
.PHONY: up-local
up-local:
	@echo "==> 启动本地 Docker Compose..."
	@scripts/docker-up.sh

.PHONY: down-local
down-local:
	@echo "==> 停止本地 Docker Compose..."
	@scripts/docker-down.sh

# K8s 部署
.PHONY: k8s-dev
k8s-dev:
	@echo "==> 部署到 dev K8s 环境..."
	@scripts/kustomize-apply.sh dev

.PHONY: k8s-test
k8s-test:
	@echo "==> 部署到 test K8s 环境..."
	@scripts/kustomize-apply.sh test

.PHONY: k8s-uat
k8s-uat:
	@echo "==> 部署到 uat K8s 环境..."
	@scripts/kustomize-apply.sh uat


