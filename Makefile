# Magic Book Monorepo Makefile
#
# 目标：
# - make help：查看所有命令
# - make test/uat：一键构建镜像 + 部署
# - make image/push/apply/status/logs/validate：单步执行
#
# 说明：
# - dev 环境为本地开发，不部署到 K8s
# - 组件：api（Go 后端）、h5（用户前端）、admin（管理后台）
# - 镜像构建/推送需要你已执行 docker login（目标仓库）

.DEFAULT_GOAL := help
.PHONY: help print-vars start-all stop-all show-access front-dev front admin-dev admin go go-dev up-local down-local
.PHONY: test uat prd dev staging prod deploy build-temp retag preflight ensure-pushed
.PHONY: image push image-api push-api image-h5 push-h5 image-admin push-admin
.PHONY: apply status logs validate rollback history
.PHONY: helm-lint helm-template helm-diff helm-status helm-history helm-migrate-logs helm-uninstall helm-upgrade-only
.PHONY: secret-test secret-uat secret-prd secret-dev secret-staging secret-prod
.PHONY: version-test version-uat version-prd version-dev version-staging version-prod version-all
.PHONY: check-test test-logs test-run

# ========= 可覆盖变量 =========
ENV ?= test

# 组件开关（默认全部构建）
COMPONENTS ?= api h5 admin

# 镜像仓库与 tag
API_IMAGE_REPO ?= yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api
H5_IMAGE_REPO ?= yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-h5
ADMIN_IMAGE_REPO ?= yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-admin

# 版本管理脚本
VERSIONING ?= ./scripts/versioning.sh

# 由 preflight 计算并导出；若不走 preflight，则回退为 ENV
# 默认值（不调用 shell），实际部署时会重新计算
API_TAG ?= $(ENV)
H5_TAG ?= $(ENV)
ADMIN_TAG ?= $(ENV)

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
	@echo "  front-dev        - 启动 H5 前端开发服务器"
	@echo "  front            - 构建 H5 前端"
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
	@echo "  test             - 一键发布到 test 环境 (inner/yuni-ai-test)"
	@echo "  uat              - 一键发布到 uat 环境 (aliyun/yuni-ai-uat)"
	@echo "  prd              - 一键发布到 prd 环境 (aliyun/yuni-ai)"
	@echo "  check-test       - 检查 test 环境部署前提条件"
	@echo "  test-run ENV     - 手动运行部署测试"
	@echo "  test-logs ENV    - 查看部署测试日志"
	@echo ""
	@echo "K8s 发布（单步）:"
	@echo "  image            - 构建镜像"
	@echo "  push             - 推送镜像"
	@echo "  apply ENV=test   - 部署到 K8s（Helm）"
	@echo "  status ENV=test  - 查看 K8s 状态"
	@echo "  logs ENV=test    - 查看 K8s 日志"
	@echo "  validate ENV=test - 验证 Helm Chart 配置"
	@echo "  rollback ENV=test - 回滚部署"
	@echo "  history ENV=test  - 查看部署历史"
	@echo ""
	@echo "Helm 调试命令:"
	@echo "  helm-lint ENV=test       - 运行 helm lint 检查 Chart"
	@echo "  helm-template ENV=test   - 渲染 Helm 模板用于调试"
	@echo "  helm-diff ENV=test       - 显示升级差异（需 helm diff 插件）"
	@echo "  helm-status ENV=test     - 查看 Helm Release 状态"
	@echo "  helm-history ENV=test    - 查看 Helm Release 历史"
	@echo "  helm-migrate-logs ENV    - 查看迁移 Job 日志"
	@echo "  helm-uninstall ENV=test  - 卸载 Helm Release（危险）"
	@echo "  helm-upgrade-only ENV    - 仅升级配置（不构建镜像）"
	@echo ""
	@echo "Secret 管理:"
	@echo "  secret-test      - 从 config/env/.env.test 创建 test 环境 Secret"
	@echo "  secret-uat       - 从 config/env/.env.uat 创建 uat 环境 Secret"
	@echo "  secret-prd       - 从 config/env/.env.prd 创建 prd 环境 Secret"
	@echo ""
	@echo "版本管理:"
	@echo "  version-test    - 查看 test 环境版本"
	@echo "  version-uat     - 查看 uat 环境版本"
	@echo "  version-prd     - 查看 prd 环境版本"
	@echo "  version-all     - 查看所有环境版本"

print-vars: ## 打印当前变量（ENV/镜像/Tag/组件）
	@echo "ENV=$(ENV)"
	@echo "COMPONENTS=$(COMPONENTS)"
	@echo "API_IMAGE=$(API_IMAGE_REPO):$(API_TAG)"
	@echo "H5_IMAGE=$(H5_IMAGE_REPO):$(H5_TAG)"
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

# ========= 前端相关 =========
.PHONY: front-dev front
front-dev: h5-dev
front: h5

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
check-test: ## 检查 test 环境部署前提条件
	@./scripts/preflight-check-test.sh

test: ## 一键 test：构建并 push 镜像，然后部署 (inner/yuni-ai-test)
	@$(MAKE) deploy ENV=test

uat: ## 一键 uat：构建并 push 镜像，然后部署 (aliyun/yuni-ai-uat)
	@$(MAKE) deploy ENV=uat

prd: ## 一键 prd：构建并 push 镜像，然后部署 (aliyun/yuni-ai)
	@$(MAKE) deploy ENV=prd

# 兼容旧命令
dev: test
staging: uat
prod: prd

deploy: ## 一键部署：构建 → bump 版本 → retag → push → Helm 部署
	@echo "[INFO] ========== 步骤 1/5: 构建镜像（临时 tag） =========="
	@$(MAKE) build-temp COMPONENTS="$(COMPONENTS)" || exit 1

	@echo "[INFO] ========== 步骤 2/5: Preflight（计算版本号） =========="
	@push="$(PUSH)"; \
	if [ -n "$(NOPUSH)" ]; then push=""; fi; \
	$(MAKE) preflight ENV="$(ENV)" COMPONENTS="$(COMPONENTS)" PUSH="$$push" || exit 1

	@echo "[INFO] ========== 步骤 3/5: Retag（临时 -> 正式版本号） =========="
	@set -e; \
	api_tag=""; h5_tag=""; admin_tag=""; \
	if echo " $(COMPONENTS) " | grep -q " api "; then \
		api_tag="$$( $(VERSIONING) tag api "$(ENV)" )"; \
		echo "[INFO] computed api_tag=$$api_tag"; \
	fi; \
	if echo " $(COMPONENTS) " | grep -q " h5 "; then \
		h5_tag="$$( $(VERSIONING) tag h5 "$(ENV)" )"; \
		echo "[INFO] computed h5_tag=$$h5_tag"; \
	fi; \
	if echo " $(COMPONENTS) " | grep -q " admin "; then \
		admin_tag="$$( $(VERSIONING) tag admin "$(ENV)" )"; \
		echo "[INFO] computed admin_tag=$$admin_tag"; \
	fi; \
	$(MAKE) print-vars ENV="$(ENV)" COMPONENTS="$(COMPONENTS)" API_TAG="$$api_tag" H5_TAG="$$h5_tag" ADMIN_TAG="$$admin_tag"; \
	$(MAKE) retag COMPONENTS="$(COMPONENTS)" API_TAG="$$api_tag" H5_TAG="$$h5_tag" ADMIN_TAG="$$admin_tag"; \
	echo "[INFO] ========== 步骤 4/5: Push（推送到远端仓库） =========="; \
	if [ -n "$(NOPUSH)" ]; then \
	  echo "跳过 push（NOPUSH=$(NOPUSH)）"; \
	elif [ -n "$(PUSH)" ]; then \
	  $(MAKE) ensure-pushed ENV="$(ENV)" COMPONENTS="$(COMPONENTS)" API_TAG="$$api_tag" H5_TAG="$$h5_tag" ADMIN_TAG="$$admin_tag"; \
	else \
	  echo "跳过 push（PUSH 为空）"; \
	fi; \
	echo "[INFO] ========== 步骤 5/5: Helm 部署到 K8s =========="; \
	$(MAKE) apply ENV="$(ENV)" API_TAG="$$api_tag" H5_TAG="$$h5_tag" ADMIN_TAG="$$admin_tag"

# ========= 版本/Tag 预处理 =========
preflight: ## 预处理：基于文件 hash 计算版本号并更新 version.json
	@env="$(ENV)"; \
	if [ ! -x "$(VERSIONING)" ]; then echo "[ERROR] 缺少可执行脚本：$(VERSIONING)"; exit 1; fi; \
	echo "[INFO] preflight($$env): 计算组件 fingerprint..."; \
	changed_any=0; \
	if echo " $(COMPONENTS) " | grep -q " api "; then \
	  out="$$( $(VERSIONING) bump-apply api "$$env" )"; \
	  changed="$${out##*|}"; \
	  ver="$${out%%|*}"; \
	  echo "[INFO] api: ver=$$ver changed=$$changed"; \
	  if [ "$$changed" = "1" ]; then changed_any=1; fi; \
	fi; \
	if echo " $(COMPONENTS) " | grep -q " h5 "; then \
	  out="$$( $(VERSIONING) bump-apply h5 "$$env" )"; \
	  changed="$${out##*|}"; \
	  ver="$${out%%|*}"; \
	  echo "[INFO] h5: ver=$$ver changed=$$changed"; \
	  if [ "$$changed" = "1" ]; then changed_any=1; fi; \
	fi; \
	if echo " $(COMPONENTS) " | grep -q " admin "; then \
	  out="$$( $(VERSIONING) bump-apply admin "$$env" )"; \
	  changed="$${out##*|}"; \
	  ver="$${out%%|*}"; \
	  echo "[INFO] admin: ver=$$ver changed=$$changed"; \
	  if [ "$$changed" = "1" ]; then changed_any=1; fi; \
	fi; \
	version="$$( $(VERSIONING) version )"; \
	echo "[INFO] preflight($$env): version=$$version changed=$$changed_any"; \
	if [ "$$changed_any" = "1" ]; then \
	  echo "[INFO] version.json 已更新（基于文件 hash）"; \
	fi; \
	echo "[INFO] preflight($$env) done"

# ========= 构建（先构建后 bump） =========
build-temp: ## 使用临时 tag 构建所有组件镜像（构建失败则立即中止，不修改 version.json）
	@echo "[INFO] 使用临时 tag 构建镜像: $(TEMP_TAG)"
	@echo "[INFO] 组件: $(COMPONENTS)"
	@if echo " $(COMPONENTS) " | grep -q " api "; then \
		echo "[INFO] 构建 API..."; \
		$(DOCKER) build -t "$(API_IMAGE_REPO):$(TEMP_TAG)" -f services/api/Dockerfile . || exit 1; \
	fi
	@if echo " $(COMPONENTS) " | grep -q " h5 "; then \
		echo "[INFO] 构建 H5..."; \
		api_url=""; \
		case "$(ENV)" in \
			test) api_url="https://book-api.inner.inspirai.store";; \
			uat) api_url="https://book-api.uat.inspirai.store";; \
			prd) api_url="https://book-api.inspirai.store";; \
			*) api_url="http://localhost:8080";; \
		esac; \
		echo "[INFO] H5 构建参数: VITE_API_URL=$$api_url"; \
		$(DOCKER) build \
			--build-arg VITE_API_URL="$$api_url" \
			-t "$(H5_IMAGE_REPO):$(TEMP_TAG)" -f services/h5/Dockerfile . || exit 1; \
	fi
	@if echo " $(COMPONENTS) " | grep -q " admin "; then \
		echo "[INFO] 构建 Admin..."; \
		api_url=""; \
		case "$(ENV)" in \
			test) api_url="https://book-api.inner.inspirai.store";; \
			uat) api_url="https://book-api.uat.inspirai.store";; \
			prd) api_url="https://book-api.inspirai.store";; \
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
	@if echo " $(COMPONENTS) " | grep -q " h5 "; then \
		echo "[INFO] Retag H5: $(TEMP_TAG) -> $(H5_TAG)"; \
		$(DOCKER) tag "$(H5_IMAGE_REPO):$(TEMP_TAG)" "$(H5_IMAGE_REPO):$(H5_TAG)"; \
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
	if echo " $(COMPONENTS) " | grep -q " h5 "; then check_and_push "$(H5_IMAGE_REPO)" "$(H5_TAG)"; fi; \
	if echo " $(COMPONENTS) " | grep -q " admin "; then check_and_push "$(ADMIN_IMAGE_REPO)" "$(ADMIN_TAG)"; fi

# ========= 镜像（单组件） =========
image: ## 构建镜像（默认构建所有组件，可用 COMPONENTS=api 指定）
	@if echo " $(COMPONENTS) " | grep -q " api "; then $(MAKE) image-api; fi
	@if echo " $(COMPONENTS) " | grep -q " h5 "; then $(MAKE) image-h5; fi
	@if echo " $(COMPONENTS) " | grep -q " admin "; then $(MAKE) image-admin; fi

push: ## 推送镜像（兼容保留）：建议改用 ensure-pushed
	@if echo " $(COMPONENTS) " | grep -q " api "; then $(MAKE) push-api; fi
	@if echo " $(COMPONENTS) " | grep -q " h5 "; then $(MAKE) push-h5; fi
	@if echo " $(COMPONENTS) " | grep -q " admin "; then $(MAKE) push-admin; fi

image-api: ## 构建 API 镜像
	@echo "构建 API 镜像：$(API_IMAGE_REPO):$(API_TAG)"
	@$(DOCKER) build -t "$(API_IMAGE_REPO):$(API_TAG)" -f services/api/Dockerfile .

push-api: ## 推送 API 镜像
	@echo "推送 API 镜像：$(API_IMAGE_REPO):$(API_TAG)"
	@$(DOCKER) push "$(API_IMAGE_REPO):$(API_TAG)"

image-h5: ## 构建 H5 镜像
	@echo "构建 H5 镜像：$(H5_IMAGE_REPO):$(H5_TAG)"
	@api_url=""; \
	case "$(ENV)" in \
		test) api_url="https://book-api.inner.inspirai.store";; \
		uat) api_url="https://book-api.uat.inspirai.store";; \
		prd) api_url="https://book-api.inspirai.store";; \
		*) api_url="http://localhost:8080";; \
	esac;
	$(DOCKER) build \
		--build-arg VITE_API_URL="$$api_url" \
		-t "$(H5_IMAGE_REPO):$(H5_TAG)" -f services/h5/Dockerfile .

push-h5: ## 推送 H5 镜像
	@echo "推送 H5 镜像：$(H5_IMAGE_REPO):$(H5_TAG)"
	@$(DOCKER) push "$(H5_IMAGE_REPO):$(H5_TAG)"

image-admin: ## 构建 Admin 镜像
	@echo "构建 Admin 镜像：$(ADMIN_IMAGE_REPO):$(ADMIN_TAG)"
	@api_url=""; \
	case "$(ENV)" in \
		test) api_url="https://book-api.inner.inspirai.store";; \
		uat) api_url="https://book-api.uat.inspirai.store";; \
		prd) api_url="https://book-api.inspirai.store";; \
		*) api_url="http://localhost:8080";; \
	esac;
	$(DOCKER) build \
		--build-arg VITE_API_URL="$$api_url" \
		-t "$(ADMIN_IMAGE_REPO):$(ADMIN_TAG)" -f services/admin/Dockerfile .

push-admin: ## 推送 Admin 镜像
	@echo "推送 Admin 镜像：$(ADMIN_IMAGE_REPO):$(ADMIN_TAG)"
	@$(DOCKER) push "$(ADMIN_IMAGE_REPO):$(ADMIN_TAG)"

# ========= K8s 操作 =========
apply: ## 部署到 K8s（Helm）
	@API_IMAGE_REPO="$(API_IMAGE_REPO)" API_TAG="$(API_TAG)" \
	 H5_IMAGE_REPO="$(H5_IMAGE_REPO)" H5_TAG="$(H5_TAG)" \
	 ADMIN_IMAGE_REPO="$(ADMIN_IMAGE_REPO)" ADMIN_TAG="$(ADMIN_TAG)" \
	 ./scripts/k8s-deploy.sh "$(ENV)" apply

status: ## 查看 K8s 状态
	@./scripts/k8s-deploy.sh "$(ENV)" status

logs: ## 查看 K8s 日志
	@./scripts/k8s-deploy.sh "$(ENV)" logs

validate: ## 验证 Helm Chart 配置
	@./scripts/k8s-deploy.sh "$(ENV)" validate

rollback: ## 回滚部署
	@./scripts/k8s-deploy.sh "$(ENV)" rollback

history: ## 查看部署历史
	@./scripts/k8s-deploy.sh "$(ENV)" history

# ========= Helm 调试命令 =========
helm-lint: ## 运行 helm lint 检查 Chart
	helm lint ./helm/magic-book -f ./config/helm/values-$(ENV).yaml

helm-template: ## 渲染 Helm 模板用于调试
	helm template test ./helm/magic-book -f ./config/helm/values-$(ENV).yaml --debug

helm-diff: ## 显示 Helm 升级差异（需要 helm diff 插件）
	@namespace=$$(case "$(ENV)" in test) echo "yuni-ai-test" ;; uat) echo "yuni-ai-uat" ;; prd) echo "yuni-ai" ;; esac); \
	helm diff upgrade magic-book-$(ENV) ./helm/magic-book -n $$namespace -f ./config/helm/values-$(ENV).yaml

helm-migrate-logs: ## 查看迁移 Job 日志
	@./scripts/k8s-deploy.sh "$(ENV)" logs-migrate

helm-status: ## 查看 Helm Release 状态
	@./scripts/k8s-deploy.sh "$(ENV)" status

helm-history: ## 查看 Helm Release 历史
	@./scripts/k8s-deploy.sh "$(ENV)" history

helm-uninstall: ## 卸载 Helm Release（危险操作！）
	@echo "⚠️  警告：即将卸载 $(ENV) 环境的 Helm Release！"; \
	read -p "确认卸载？(输入 yes 继续): " confirmation; \
	if [ "$$confirmation" = "yes" ]; then \
		namespace=$$(case "$(ENV)" in test) echo "yuni-ai-test" ;; uat) echo "yuni-ai-uat" ;; prd) echo "yuni-ai" ;; esac); \
		helm uninstall magic-book-$(ENV) -n $$namespace; \
	else \
		echo "已取消卸载"; \
	fi

helm-upgrade-only: ## 仅升级部署（不构建镜像），用于快速更新配置
	@echo "[INFO] 仅升级 $(ENV) 环境（不构建镜像）"; \
	./scripts/k8s-deploy.sh "$(ENV)" apply

# ========= 版本管理 =========
version-test: ## 显示 test 环境的版本 tag
	@echo "=== Test 环境版本信息 ==="
	@echo "版本: $$($(VERSIONING) version)"
	@echo ""
	@echo "镜像标签:"
	@echo "  API:   $(API_IMAGE_REPO):$$($(VERSIONING) tag api test)"
	@echo "  H5:    $(H5_IMAGE_REPO):$$($(VERSIONING) tag h5 test)"
	@echo "  Admin: $(ADMIN_IMAGE_REPO):$$($(VERSIONING) tag admin test)"

version-uat: ## 显示 uat 环境的版本 tag
	@echo "=== UAT 环境版本信息 ==="
	@echo "版本: $$($(VERSIONING) version)"
	@echo ""
	@echo "镜像标签:"
	@echo "  API:   $(API_IMAGE_REPO):$$($(VERSIONING) tag api uat)"
	@echo "  H5:    $(H5_IMAGE_REPO):$$($(VERSIONING) tag h5 uat)"
	@echo "  Admin: $(ADMIN_IMAGE_REPO):$$($(VERSIONING) tag admin uat)"

version-prd: ## 显示 prd 环境的版本 tag
	@echo "=== Prd 环境版本信息 ==="
	@echo "版本: $$($(VERSIONING) version)"
	@echo ""
	@echo "镜像标签:"
	@echo "  API:   $(API_IMAGE_REPO):$$($(VERSIONING) tag api prd)"
	@echo "  H5:    $(H5_IMAGE_REPO):$$($(VERSIONING) tag h5 prd)"
	@echo "  Admin: $(ADMIN_IMAGE_REPO):$$($(VERSIONING) tag admin prd)"

# 兼容旧命令
version-dev: version-test
version-staging: version-uat
version-prod: version-prd

version-all: ## 显示所有环境的版本 tag
	@echo "=========================================="
	@echo "所有环境版本概览"
	@echo "=========================================="
	@echo ""
	@$(MAKE) version-test
	@echo ""
	@$(MAKE) version-uat
	@echo ""
	@$(MAKE) version-prd
	@echo ""
	@echo "=========================================="

# ========= Secret 管理 =========
secret-test: ## 从 config/env/.env.test 创建 test 环境 Secret
	@echo "[INFO] 创建 test 环境 Secret..."
	@./scripts/k8s-create-secret.sh test

secret-uat: ## 从 config/env/.env.uat 创建 uat 环境 Secret
	@echo "[INFO] 创建 uat 环境 Secret..."
	@./scripts/k8s-create-secret.sh uat

secret-prd: ## 从 config/env/.env.prd 创建 prd 环境 Secret
	@echo "[INFO] 创建 prd 环境 Secret..."
	@./scripts/k8s-create-secret.sh prd

# 兼容旧命令
secret-dev: secret-test
secret-staging: secret-uat
secret-prod: secret-prd

# ========= 测试相关 =========
test-run: ## 手动运行部署测试
	@namespace=$$(if [ "$(ENV)" = "test" ]; then echo "yuni-ai-test"; elif [ "$(ENV)" = "uat" ]; then echo "yuni-ai-uat"; elif [ "$(ENV)" = "prd" ]; then echo "yuni-ai"; fi); \
	release="magic-book-$(ENV)"; \
	echo "==> 为 $(ENV) 环境创建测试 Job..."; \
	helm template test-job "./helm/magic-book" -n "$$namespace" \
		-f "./config/helm/values-$(ENV).yaml" \
		--set test.enabled=true \
		--show-only templates/test-job.yaml | \
		kubectl apply -n "$$namespace" -f -; \
	echo ""; \
	echo "==> 测试 Job 已创建，使用以下命令查看日志:"; \
	echo "  make test-logs ENV=$(ENV)"

test-logs: ## 查看部署测试日志
	@namespace=$$(if [ "$(ENV)" = "test" ]; then echo "yuni-ai-test"; elif [ "$(ENV)" = "uat" ]; then echo "yuni-ai-uat"; elif [ "$(ENV)" = "prd" ]; then echo "yuni-ai"; fi); \
	echo "==> 查看 $(ENV) 环境测试日志..."; \
	pod=$$(kubectl get pod -n $$namespace -l app=magic-book-test -o jsonpath='{.items[0].metadata.name}' 2>/dev/null); \
	if [ -z "$$pod" ]; then \
		echo "未找到测试 Pod，可能测试未执行或已完成并被清理"; \
		echo "查看最近的测试 Job:"; \
		kubectl get job -n $$namespace -l app=magic-book-test --sort-by=.metadata.creationTimestamp 2>/dev/null || true; \
	else \
		echo "测试 Pod: $$pod"; \
		kubectl logs -n $$namespace "$$pod" --tail=-1; \
	fi

