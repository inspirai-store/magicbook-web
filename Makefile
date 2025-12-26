# Magic Book Monorepo Makefile
#
# 目标：
# - make help：查看所有命令
# - make test/uat：一键构建镜像 + 部署
# - make image/push/apply/status/logs/validate：单步执行
#
# 说明：
# - dev 环境为本地开发，不部署到 K8s
# - 组件：api（Go 后端）、book（用户前端）、admin（管理后台）
# - 镜像构建/推送需要你已执行 docker login（目标仓库）

.DEFAULT_GOAL := help
.PHONY: help print-vars start-all stop-all show-access front-dev front admin-dev admin go go-dev up-local down-local
.PHONY: test uat deploy build-temp retag preflight ensure-pushed
.PHONY: image push image-api push-api image-book push-book image-admin push-admin
.PHONY: apply status logs validate
.PHONY: version-test version-uat version-all

# ========= 可覆盖变量 =========
ENV ?= test

# 组件开关（默认全部构建）
COMPONENTS ?= api book admin

# 镜像仓库与 tag
API_IMAGE_REPO ?= yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api
BOOK_IMAGE_REPO ?= yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-book
ADMIN_IMAGE_REPO ?= yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-admin

# 版本管理脚本
VERSIONING ?= ./scripts/versioning.sh

# 由 preflight 计算并导出；若不走 preflight，则回退为 ENV
API_TAG ?= $(shell $(VERSIONING) tag api $(ENV) 2>/dev/null || echo $(ENV))
BOOK_TAG ?= $(shell $(VERSIONING) tag book $(ENV) 2>/dev/null || echo $(ENV))
ADMIN_TAG ?= $(shell $(VERSIONING) tag admin $(ENV) 2>/dev/null || echo $(ENV))

# docker build/push 控制
# - 默认推送：PUSH=1
# - 如需跳过推送：NOPUSH=1
PUSH ?= 1
NOPUSH ?=
DOCKER ?= docker
DOCKER_BUILDKIT ?= 1

# 临时 tag：用于"先构建后 bump"流程，避免构建失败时污染版本号
TEMP_TAG := build-candidate

# ========= help =========
help: ## 显示帮助信息
	@echo "Magic Book Monorepo Makefile"
	@echo ""
	@echo "一键启动（本地开发）:"
	@echo "  start-all        - 启动所有服务（前后端，支持局域网访问）"
	@echo "  stop-all         - 停止所有服务"
	@echo "  show-access      - 显示服务访问地址（含二维码）"
	@echo ""
	@echo "前端相关:"
	@echo "  front-dev        - 启动 book 前端开发服务器"
	@echo "  front            - 构建 book 前端"
	@echo "  admin-dev        - 启动 admin 前端开发服务器"
	@echo "  admin            - 构建 admin 前端"
	@echo "  h5-dev           - 启动 H5 前端开发服务器"
	@echo "  h5               - 构建 H5 前端"
	@echo ""
	@echo "后端相关:"
	@echo "  go-dev           - 运行 Go 后端（开发模式）"
	@echo "  go               - 编译 Go 后端"
	@echo ""
	@echo "本地部署:"
	@echo "  up-local         - 启动本地 Docker Compose"
	@echo "  down-local       - 停止本地 Docker Compose"
	@echo ""
	@echo "K8s 发布（一键）:"
	@echo "  test             - 一键发布到 test 环境（构建 + push + 部署）"
	@echo "  uat              - 一键发布到 uat 环境（构建 + push + 部署）"
	@echo ""
	@echo "K8s 发布（单步）:"
	@echo "  image            - 构建镜像"
	@echo "  push             - 推送镜像"
	@echo "  apply ENV=test   - 部署到 K8s"
	@echo "  status ENV=test  - 查看 K8s 状态"
	@echo "  logs ENV=test    - 查看 K8s 日志"
	@echo "  validate ENV=test - 验证 K8s 配置"
	@echo ""
	@echo "版本管理:"
	@echo "  version-test     - 查看 test 环境版本"
	@echo "  version-uat      - 查看 uat 环境版本"
	@echo "  version-all      - 查看所有环境版本"

print-vars: ## 打印当前变量（ENV/镜像/Tag/组件）
	@echo "ENV=$(ENV)"
	@echo "COMPONENTS=$(COMPONENTS)"
	@echo "API_IMAGE=$(API_IMAGE_REPO):$(API_TAG)"
	@echo "BOOK_IMAGE=$(BOOK_IMAGE_REPO):$(BOOK_TAG)"
	@echo "ADMIN_IMAGE=$(ADMIN_IMAGE_REPO):$(ADMIN_TAG)"
	@echo "PUSH=$(PUSH)"
	@echo "NOPUSH=$(NOPUSH)"

# ========= 一键启动（本地开发） =========
.PHONY: start-all
start-all:
	@echo "==> 启动所有服务（支持局域网访问）..."
	@scripts/start-all.sh

.PHONY: stop-all
stop-all:
	@echo "==> 停止所有服务..."
	@scripts/stop-all.sh

.PHONY: show-access
show-access:
	@scripts/show-access.sh

# ========= 前端 book 相关 =========
.PHONY: front-dev
front-dev:
	@echo "==> 启动 book 前端开发服务器..."
	cd services/book && yarn dev

.PHONY: front
front:
	@echo "==> 构建 book 前端..."
	yarn workspace book build
	@echo "==> book 前端构建产物已输出到 services/book/dist/"

# ========= 前端 admin 相关 =========
.PHONY: admin-dev
admin-dev:
	@echo "==> 启动 admin 前端开发服务器..."
	cd services/admin && yarn dev

.PHONY: admin
admin:
	@echo "==> 构建 admin 前端..."
	yarn workspace admin build
	@echo "==> admin 前端构建产物已输出到 services/admin/dist/"

# ========= 前端 h5 相关 =========
.PHONY: h5-dev
h5-dev:
	@echo "==> 启动 H5 前端开发服务器..."
	cd services/h5 && yarn dev

.PHONY: h5
h5:
	@echo "==> 构建 H5 前端..."
	yarn workspace h5 build
	@echo "==> H5 前端构建产物已输出到 services/h5/dist/"

# ========= Go 后端相关 =========
.PHONY: go
go:
	@echo "==> 编译 Go 后端..."
	@scripts/build-go.sh

.PHONY: go-dev
go-dev:
	@echo "==> 运行 Go 后端（开发模式）..."
	cd services/api && \
	MYSQL_DSN="$${MYSQL_DSN:-root:root123@tcp(127.0.0.1:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local}" \
	REDIS_ADDR="$${REDIS_ADDR:-localhost:6379}" \
	REDIS_PASSWORD="$${REDIS_PASSWORD:-}" \
	MINIO_ENDPOINT="$${MINIO_ENDPOINT:-localhost:9000}" \
	MINIO_ACCESS_KEY="$${MINIO_ACCESS_KEY:-minioadmin}" \
	MINIO_SECRET_KEY="$${MINIO_SECRET_KEY:-minioadmin123}" \
	MINIO_BUCKET="$${MINIO_BUCKET:-magicbook}" \
	go run cmd/api/main.go

# ========= 本地 Docker Compose =========
.PHONY: up-local
up-local:
	@echo "==> 启动本地 Docker Compose..."
	@scripts/docker-up.sh

.PHONY: down-local
down-local:
	@echo "==> 停止本地 Docker Compose..."
	@scripts/docker-down.sh

# ========= 一键发布入口 =========
test: ## 一键 test：构建并 push 镜像，然后部署
	@$(MAKE) deploy ENV=test

uat: ## 一键 uat：构建并 push 镜像，然后部署
	@$(MAKE) deploy ENV=uat

deploy: ## 一键部署：先构建 → 成功后 bump → retag → push → apply
	# 步骤 1: 先用临时 tag 构建所有组件（失败则立即中止）
	@echo "[INFO] ========== 步骤 1/5: 构建镜像（临时 tag） =========="
	@$(MAKE) build-temp COMPONENTS="$(COMPONENTS)"
	
	# 步骤 2: 全部构建成功后才执行 preflight（bump version.json）
	@echo "[INFO] ========== 步骤 2/5: Preflight（计算版本号） =========="
	@push="$(PUSH)"; \
	if [ -n "$(NOPUSH)" ]; then push=""; fi; \
	$(MAKE) preflight ENV="$(ENV)" COMPONENTS="$(COMPONENTS)" PUSH="$$push"
	
	# 步骤 3: 计算正式 tag 并 retag
	@echo "[INFO] ========== 步骤 3/5: Retag（临时 -> 正式版本号） =========="
	@api_tag=""; book_tag=""; admin_tag=""; \
	if echo " $(COMPONENTS) " | grep -q " api "; then \
		api_tag="$$( $(VERSIONING) tag api "$(ENV)" )"; \
		echo "[INFO] computed api_tag=$$api_tag"; \
	fi; \
	if echo " $(COMPONENTS) " | grep -q " book "; then \
		book_tag="$$( $(VERSIONING) tag book "$(ENV)" )"; \
		echo "[INFO] computed book_tag=$$book_tag"; \
	fi; \
	if echo " $(COMPONENTS) " | grep -q " admin "; then \
		admin_tag="$$( $(VERSIONING) tag admin "$(ENV)" )"; \
		echo "[INFO] computed admin_tag=$$admin_tag"; \
	fi; \
	$(MAKE) print-vars ENV="$(ENV)" COMPONENTS="$(COMPONENTS)" API_TAG="$$api_tag" BOOK_TAG="$$book_tag" ADMIN_TAG="$$admin_tag"; \
	$(MAKE) retag COMPONENTS="$(COMPONENTS)" API_TAG="$$api_tag" BOOK_TAG="$$book_tag" ADMIN_TAG="$$admin_tag"; \
	\
	echo "[INFO] ========== 步骤 4/5: Push（推送到远端仓库） =========="; \
	if [ -n "$(NOPUSH)" ]; then \
	  echo "跳过 push（NOPUSH=$(NOPUSH)）"; \
	elif [ -n "$(PUSH)" ]; then \
	  $(MAKE) ensure-pushed ENV="$(ENV)" COMPONENTS="$(COMPONENTS)" API_TAG="$$api_tag" BOOK_TAG="$$book_tag" ADMIN_TAG="$$admin_tag"; \
	else \
	  echo "跳过 push（PUSH 为空）"; \
	fi; \
	\
	echo "[INFO] ========== 步骤 5/5: Apply（部署到 K8s） =========="; \
	$(MAKE) apply ENV="$(ENV)" API_TAG="$$api_tag" BOOK_TAG="$$book_tag" ADMIN_TAG="$$admin_tag"

# ========= 版本/Tag 预处理 =========
preflight: ## 预处理：按 version.json 计算 tag；自动 bump+commit+push（必要时 rebase 重试）
	@env="$(ENV)"; \
	if [ ! -x "$(VERSIONING)" ]; then echo "[ERROR] 缺少可执行脚本：$(VERSIONING)"; exit 1; fi; \
	i=0; \
	while [ $$i -lt 3 ]; do \
	  i=$$((i+1)); \
	  echo "[INFO] preflight($$env) try=$$i: git pull --rebase"; \
	  git pull --rebase || true; \
	  changed_any=0; \
	  if echo " $(COMPONENTS) " | grep -q " api "; then \
	    out="$$( $(VERSIONING) bump-apply api "$$env" )"; \
	    changed="$${out##*|}"; \
	    if [ "$$changed" = "1" ]; then changed_any=1; fi; \
	  fi; \
	  if echo " $(COMPONENTS) " | grep -q " book "; then \
	    out="$$( $(VERSIONING) bump-apply book "$$env" )"; \
	    changed="$${out##*|}"; \
	    if [ "$$changed" = "1" ]; then changed_any=1; fi; \
	  fi; \
	  if echo " $(COMPONENTS) " | grep -q " admin "; then \
	    out="$$( $(VERSIONING) bump-apply admin "$$env" )"; \
	    changed="$${out##*|}"; \
	    if [ "$$changed" = "1" ]; then changed_any=1; fi; \
	  fi; \
	  version="$$( $(VERSIONING) version )"; \
	  echo "[INFO] preflight($$env): version=$$version changed=$$changed_any"; \
	  if [ "$$changed_any" = "1" ]; then \
	    git add version.json; \
	    git commit -m "chore(release): bump $$env (v$$version)"; \
	    if git push origin HEAD; then break; fi; \
	    echo "[WARN] preflight push failed, retry rebase..."; \
	    git rebase --abort >/dev/null 2>&1 || true; \
	    continue; \
	  else \
	    break; \
	  fi; \
	done; \
	echo "[INFO] preflight($$env) done"

# ========= 构建（先构建后 bump） =========
build-temp: ## 使用临时 tag 构建所有组件镜像（构建失败则立即中止，不修改 version.json）
	@echo "[INFO] 使用临时 tag 构建镜像: $(TEMP_TAG)"
	@echo "[INFO] 组件: $(COMPONENTS)"
	@if echo " $(COMPONENTS) " | grep -q " api "; then \
		echo "[INFO] 构建 API..."; \
		$(DOCKER) build -t "$(API_IMAGE_REPO):$(TEMP_TAG)" -f services/api/Dockerfile . || exit 1; \
	fi
	@if echo " $(COMPONENTS) " | grep -q " book "; then \
		echo "[INFO] 构建 Book..."; \
		api_url=""; \
		case "$(ENV)" in \
			test) api_url="https://book-api.inner.inspirai.store";; \
			uat) api_url="https://book-api.uat.inspirai.store";; \
			*) api_url="http://localhost:8080";; \
		esac; \
		echo "[INFO] Book 构建参数: VITE_API_URL=$$api_url"; \
		$(DOCKER) build \
			--build-arg VITE_API_URL="$$api_url" \
			-t "$(BOOK_IMAGE_REPO):$(TEMP_TAG)" -f services/book/Dockerfile . || exit 1; \
	fi
	@if echo " $(COMPONENTS) " | grep -q " admin "; then \
		echo "[INFO] 构建 Admin..."; \
		api_url=""; \
		case "$(ENV)" in \
			test) api_url="https://book-api.inner.inspirai.store";; \
			uat) api_url="https://book-api.uat.inspirai.store";; \
			*) api_url="http://localhost:8080";; \
		esac; \
		echo "[INFO] Admin 构建参数: VITE_API_URL=$$api_url"; \
		$(DOCKER) build \
			--build-arg VITE_API_URL="$$api_url" \
			-t "$(ADMIN_IMAGE_REPO):$(TEMP_TAG)" -f services/admin/Dockerfile . || exit 1; \
	fi
	@echo "[INFO] ✓ 所有组件构建成功"

retag: ## 将临时 tag 重新标记为正式版本号
	@echo "[INFO] Retag 临时镜像为正式版本号"
	@if echo " $(COMPONENTS) " | grep -q " api "; then \
		echo "[INFO] Retag API: $(TEMP_TAG) -> $(API_TAG)"; \
		$(DOCKER) tag "$(API_IMAGE_REPO):$(TEMP_TAG)" "$(API_IMAGE_REPO):$(API_TAG)"; \
	fi
	@if echo " $(COMPONENTS) " | grep -q " book "; then \
		echo "[INFO] Retag Book: $(TEMP_TAG) -> $(BOOK_TAG)"; \
		$(DOCKER) tag "$(BOOK_IMAGE_REPO):$(TEMP_TAG)" "$(BOOK_IMAGE_REPO):$(BOOK_TAG)"; \
	fi
	@if echo " $(COMPONENTS) " | grep -q " admin "; then \
		echo "[INFO] Retag Admin: $(TEMP_TAG) -> $(ADMIN_TAG)"; \
		$(DOCKER) tag "$(ADMIN_IMAGE_REPO):$(TEMP_TAG)" "$(ADMIN_IMAGE_REPO):$(ADMIN_TAG)"; \
	fi
	@echo "[INFO] ✓ Retag 完成"

ensure-pushed: ## 镜像推送校验：远端不存在则 push
	@check_and_push() { \
	  repo="$$1"; tag="$$2"; target="$$repo:$$tag"; \
	  echo "[INFO] check remote image: $$target"; \
	  if docker manifest inspect "$$target" >/dev/null 2>&1; then \
	    echo "[INFO] remote exists, skip push: $$target"; \
	    return 0; \
	  fi; \
	  echo "[INFO] remote missing, push: $$target"; \
	  docker push "$$target"; \
	}; \
	if echo " $(COMPONENTS) " | grep -q " api "; then check_and_push "$(API_IMAGE_REPO)" "$(API_TAG)"; fi; \
	if echo " $(COMPONENTS) " | grep -q " book "; then check_and_push "$(BOOK_IMAGE_REPO)" "$(BOOK_TAG)"; fi; \
	if echo " $(COMPONENTS) " | grep -q " admin "; then check_and_push "$(ADMIN_IMAGE_REPO)" "$(ADMIN_TAG)"; fi

# ========= 镜像（单组件） =========
image: ## 构建镜像（默认构建所有组件，可用 COMPONENTS=api 指定）
	@if echo " $(COMPONENTS) " | grep -q " api "; then $(MAKE) image-api; fi
	@if echo " $(COMPONENTS) " | grep -q " book "; then $(MAKE) image-book; fi
	@if echo " $(COMPONENTS) " | grep -q " admin "; then $(MAKE) image-admin; fi

push: ## 推送镜像（兼容保留）：建议改用 ensure-pushed
	@if echo " $(COMPONENTS) " | grep -q " api "; then $(MAKE) push-api; fi
	@if echo " $(COMPONENTS) " | grep -q " book "; then $(MAKE) push-book; fi
	@if echo " $(COMPONENTS) " | grep -q " admin "; then $(MAKE) push-admin; fi

image-api: ## 构建 API 镜像
	@echo "构建 API 镜像：$(API_IMAGE_REPO):$(API_TAG)"
	@$(DOCKER) build -t "$(API_IMAGE_REPO):$(API_TAG)" -f services/api/Dockerfile .

push-api: ## 推送 API 镜像
	@echo "推送 API 镜像：$(API_IMAGE_REPO):$(API_TAG)"
	@$(DOCKER) push "$(API_IMAGE_REPO):$(API_TAG)"

image-book: ## 构建 Book 镜像
	@echo "构建 Book 镜像：$(BOOK_IMAGE_REPO):$(BOOK_TAG)"
	@api_url=""; \
	case "$(ENV)" in \
		test) api_url="https://book-api.inner.inspirai.store";; \
		uat) api_url="https://book-api.uat.inspirai.store";; \
		*) api_url="http://localhost:8080";; \
	esac; \
	$(DOCKER) build \
		--build-arg VITE_API_URL="$$api_url" \
		-t "$(BOOK_IMAGE_REPO):$(BOOK_TAG)" -f services/book/Dockerfile .

push-book: ## 推送 Book 镜像
	@echo "推送 Book 镜像：$(BOOK_IMAGE_REPO):$(BOOK_TAG)"
	@$(DOCKER) push "$(BOOK_IMAGE_REPO):$(BOOK_TAG)"

image-admin: ## 构建 Admin 镜像
	@echo "构建 Admin 镜像：$(ADMIN_IMAGE_REPO):$(ADMIN_TAG)"
	@api_url=""; \
	case "$(ENV)" in \
		test) api_url="https://book-api.inner.inspirai.store";; \
		uat) api_url="https://book-api.uat.inspirai.store";; \
		*) api_url="http://localhost:8080";; \
	esac; \
	$(DOCKER) build \
		--build-arg VITE_API_URL="$$api_url" \
		-t "$(ADMIN_IMAGE_REPO):$(ADMIN_TAG)" -f services/admin/Dockerfile .

push-admin: ## 推送 Admin 镜像
	@echo "推送 Admin 镜像：$(ADMIN_IMAGE_REPO):$(ADMIN_TAG)"
	@$(DOCKER) push "$(ADMIN_IMAGE_REPO):$(ADMIN_TAG)"

# ========= K8s 操作 =========
apply: ## 部署到 K8s
	@API_IMAGE_REPO="$(API_IMAGE_REPO)" API_TAG="$(API_TAG)" \
	 BOOK_IMAGE_REPO="$(BOOK_IMAGE_REPO)" BOOK_TAG="$(BOOK_TAG)" \
	 ADMIN_IMAGE_REPO="$(ADMIN_IMAGE_REPO)" ADMIN_TAG="$(ADMIN_TAG)" \
	 ./scripts/k8s-deploy.sh "$(ENV)" apply

status: ## 查看 K8s 状态
	@./scripts/k8s-deploy.sh "$(ENV)" status

logs: ## 查看 K8s 日志
	@./scripts/k8s-deploy.sh "$(ENV)" logs

validate: ## 验证 K8s 配置
	@./scripts/k8s-deploy.sh "$(ENV)" validate

# ========= 版本管理 =========
version-test: ## 显示 test 环境的版本 tag
	@echo "=== Test 环境版本信息 ==="
	@echo "版本: $$($(VERSIONING) version)"
	@echo ""
	@echo "镜像标签:"
	@echo "  API:   $(API_IMAGE_REPO):$$($(VERSIONING) tag api test)"
	@echo "  Book:  $(BOOK_IMAGE_REPO):$$($(VERSIONING) tag book test)"
	@echo "  Admin: $(ADMIN_IMAGE_REPO):$$($(VERSIONING) tag admin test)"

version-uat: ## 显示 uat 环境的版本 tag
	@echo "=== UAT 环境版本信息 ==="
	@echo "版本: $$($(VERSIONING) version)"
	@echo ""
	@echo "镜像标签:"
	@echo "  API:   $(API_IMAGE_REPO):$$($(VERSIONING) tag api uat)"
	@echo "  Book:  $(BOOK_IMAGE_REPO):$$($(VERSIONING) tag book uat)"
	@echo "  Admin: $(ADMIN_IMAGE_REPO):$$($(VERSIONING) tag admin uat)"

version-all: ## 显示所有环境的版本 tag
	@echo "=========================================="
	@echo "所有环境版本概览"
	@echo "=========================================="
	@echo ""
	@$(MAKE) version-test
	@echo ""
	@$(MAKE) version-uat
	@echo ""
	@echo "=========================================="
