# Justfile - 项目管理命令配置
# 使用 just 命令运行器管理项目构建、部署和开发任务

# ============================================================================
# 变量定义
# ============================================================================

# 镜像仓库配置
api_repo := "yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api"
h5_repo := "yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-h5"
admin_repo := "yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-admin"

# K8s 集群 Context 配置
context_test := "inner"
context_uat := "aliyun"
context_prod := "aliyun"

# 环境到 API URL 的映射
api_url_test := "https://book-api.inner.inspirai.store"
api_url_uat := "https://book-api.uat.yunizeni.com"
api_url_prod := "https://book-api.yunizeni.com"

# 项目目录
scripts_dir := "scripts"
tags_dir := ".tags"

# ============================================================================
# 默认命令 - 显示帮助信息
# ============================================================================

# 显示所有可用命令
@default:
    just --list

# ============================================================================
# 帮助和信息命令
# ============================================================================

# 显示详细的命令帮助信息
@help:
    echo "======================================================================"
    echo "  Magic Book 项目管理命令"
    echo "======================================================================"
    echo ""
    echo "📦 构建命令："
    echo "  just build-api-local          - 本地构建 Go API 服务"
    echo "  just build-h5-local           - 本地构建 H5 前端"
    echo "  just build-admin-local        - 本地构建 Admin 后台"
    echo "  just build-all-local          - 本地构建所有服务"
    echo ""
    echo "  just build api ENV            - 构建 API Docker 镜像 (ENV: test/uat/prod)"
    echo "  just build h5 ENV             - 构建 H5 Docker 镜像"
    echo "  just build admin ENV          - 构建 Admin Docker 镜像"
    echo "  just build-all ENV            - 构建所有服务的 Docker 镜像"
    echo ""
    echo "🔖 版本管理："
    echo "  just get-version              - 获取 Git 版本号"
    echo "  just service-tag SERVICE      - 计算并更新服务版本号"
    echo ""
    echo "🔐 Secret 管理："
    echo "  just secret-create ENV        - 创建环境 Secret (ENV: test/uat)"
    echo "  just secret-valid ENV         - 验证 Secret 是否存在"
    echo "  just secret-show ENV          - 查看 Secret 详细内容"
    echo "  just secret-delete ENV        - 删除 Secret"
    echo ""
    echo "🚀 部署命令："
    echo "  just push SERVICE ENV         - 推送镜像到远程仓库"
    echo "  just push-all ENV             - 推送所有镜像"
    echo "  just deploy ENV               - 部署到 Kubernetes (自动检查卡住的操作)"
    echo "  just deploy-force ENV         - 强制部署（跳过检查，使用 --force）"
    echo "  just helm-rollback ENV        - 回滚到上一个版本"
    echo "  just helm-history ENV         - 查看 Helm 部署历史"
    echo "  just helm-uninstall ENV       - 完全卸载 Helm Release"
    echo "  just release ENV              - 一键发布（构建+推送+部署）"
    echo ""
    echo "🛠️  开发命令："
    echo "  just dev-start                - 后台启动所有开发服务（API + H5 + Admin）"
    echo "  just dev-stop                 - 停止所有开发服务"
    echo "  just dev-restart              - 重启所有开发服务"
    echo "  just dev-status               - 查看开发服务运行状态"
    echo "  just dev-logs                 - 查看所有服务日志（实时）"
    echo "  just up-local                 - 启动本地 Docker Compose 环境"
    echo "  just down-local               - 停止本地 Docker Compose 环境"
    echo ""
    echo "🔍 运维命令："
    echo "  just status ENV               - 查看部署状态"
    echo "  just logs-api ENV             - 查看 API 日志"
    echo "  just logs-h5 ENV              - 查看 H5 日志"
    echo "  just logs-admin ENV           - 查看 Admin 日志"
    echo ""
    echo "🧹 辅助命令："
    echo "  just install                  - 安装项目依赖"
    echo "  just clean                    - 清理构建产物"
    echo "  just helm-lint ENV            - 检查 Helm Chart"
    echo "  just helm-template ENV        - 渲染 Helm 模板"
    echo "  just helm-diff ENV            - 显示 Helm 升级差异"
    echo ""
    echo "📝 示例："
    echo "  just secret-create test       - 创建测试环境 Secret"
    echo "  just secret-valid test        - 验证测试环境 Secret"
    echo "  just build api test           - 构建测试环境的 API 镜像"
    echo "  just deploy test              - 部署到测试环境（自动检查）"
    echo "  just deploy-force test        - 强制部署到测试环境"
    echo "  just helm-rollback test       - 回滚测试环境到上一版本"
    echo "  just helm-history test        - 查看测试环境部署历史"
    echo "  just release prod             - 发布到生产环境"
    echo "  just logs-api test            - 查看测试环境 API 日志"
    echo ""
    echo "======================================================================"

# ============================================================================
# 版本管理命令
# ============================================================================

# 获取 Git 版本号
get-version:
    @./scripts/get_git_version.sh

# 计算并更新服务版本号
service-tag SERVICE:
    #!/usr/bin/env bash
    set -euo pipefail
    
    # 验证服务参数
    if [[ ! "{{SERVICE}}" =~ ^(api|h5|admin)$ ]]; then
        echo "❌ 错误：无效的服务参数 '{{SERVICE}}'" >&2
        echo "💡 提示：服务参数必须是以下之一：" >&2
        echo "   • api   - Go 后端 API 服务" >&2
        echo "   • h5    - React H5 前端服务" >&2
        echo "   • admin - React 管理后台服务" >&2
        echo "" >&2
        echo "📝 示例：just service-tag api" >&2
        exit 1
    fi
    
    ./scripts/update_service_tag.sh {{SERVICE}}

# ============================================================================
# 构建命令（占位符，将在后续任务中实现）
# ============================================================================

# 本地构建 Go API 服务
build-api-local:
    #!/usr/bin/env bash
    set -euo pipefail
    
    # 检查 Go 工具
    if ! command -v go &> /dev/null; then
        echo "❌ 错误：未找到工具 'go'" >&2
        echo "💡 安装建议：" >&2
        echo "   • macOS: brew install go" >&2
        echo "   • Ubuntu: sudo apt-get install golang-go" >&2
        echo "   • 官方文档: https://golang.org/doc/install" >&2
        exit 1
    fi
    
    echo "🔨 开始构建 Go API 服务..."
    
    # 自动创建输出目录
    mkdir -p debug/bin
    
    # 设置默认的 GOOS 和 GOARCH（如果未设置）
    export GOOS="${GOOS:-linux}"
    export GOARCH="${GOARCH:-amd64}"
    
    echo "📦 构建配置："
    echo "   GOOS=$GOOS"
    echo "   GOARCH=$GOARCH"
    echo "   输出目录: debug/bin/"
    
    # 进入 API 目录并构建
    cd services/api
    
    if go build -o ../../debug/bin/api ./cmd/api; then
        echo "✅ 构建成功！"
        echo "📍 二进制文件路径: debug/bin/api"
        ls -lh ../../debug/bin/api
    else
        echo "❌ 构建失败" >&2
        exit 1
    fi

# 本地构建 H5 前端
build-h5-local:
    #!/usr/bin/env bash
    set -euo pipefail

    # 检查 yarn 工具
    if ! command -v yarn &> /dev/null; then
        echo "❌ 错误：未找到工具 'yarn'" >&2
        echo "💡 安装建议：" >&2
        echo "   • npm: npm install -g yarn" >&2
        echo "   • macOS: brew install yarn" >&2
        echo "   • 官方文档: https://yarnpkg.com/getting-started/install" >&2
        exit 1
    fi

    echo "🔨 开始构建 H5 前端服务..."

    # 检查 H5 服务目录是否存在
    if [[ ! -d "services/h5" ]]; then
        echo "❌ 错误：未找到 H5 服务目录 services/h5" >&2
        exit 1
    fi

    # 检查 H5 服务的 package.json 是否存在
    if [[ ! -f "services/h5/package.json" ]]; then
        echo "❌ 错误：未找到 H5 服务的 package.json 文件" >&2
        exit 1
    fi

    # 进入 H5 服务目录
    cd services/h5

    # 确保依赖已安装
    echo "📦 检查并安装依赖..."
    if [[ ! -d "node_modules" ]]; then
        echo "🔄 安装 H5 服务依赖..."
        yarn install --frozen-lockfile
    else
        echo "✅ 依赖已安装"
    fi

    # 自动创建输出目录（如果不存在）
    mkdir -p dist

    echo "📦 构建配置："
    echo "   工作目录: services/h5/"
    echo "   输出目录: services/h5/dist/"
    echo "   构建命令: yarn build"

    # 构建 H5 前端
    if yarn build; then
        echo "✅ H5 前端构建成功！"
        echo "📍 构建产物路径: services/h5/dist/"

        # 显示构建产物信息
        if [[ -d "dist" ]]; then
            echo "📊 构建产物大小:"
            du -sh dist/
            echo "📁 构建产物内容:"
            ls -la dist/
        fi
    else
        echo "❌ H5 前端构建失败" >&2
        exit 1
    fi

# 本地构建 Admin 后台
build-admin-local:
    #!/usr/bin/env bash
    set -euo pipefail

    # 检查 yarn 工具
    if ! command -v yarn &> /dev/null; then
        echo "❌ 错误：未找到工具 'yarn'" >&2
        echo "💡 安装建议：" >&2
        echo "   • npm: npm install -g yarn" >&2
        echo "   • macOS: brew install yarn" >&2
        echo "   • 官方文档: https://yarnpkg.com/getting-started/install" >&2
        exit 1
    fi

    echo "🔨 开始构建 Admin 后台服务..."

    # 检查 Admin 服务目录是否存在
    if [[ ! -d "services/admin" ]]; then
        echo "❌ 错误：未找到 Admin 服务目录 services/admin" >&2
        exit 1
    fi

    # 检查 Admin 服务的 package.json 是否存在
    if [[ ! -f "services/admin/package.json" ]]; then
        echo "❌ 错误：未找到 Admin 服务的 package.json 文件" >&2
        exit 1
    fi

    # 进入 Admin 服务目录
    cd services/admin

    # 确保依赖已安装
    echo "📦 检查并安装依赖..."
    if [[ ! -d "node_modules" ]]; then
        echo "🔄 安装 Admin 服务依赖..."
        yarn install --frozen-lockfile
    else
        echo "✅ 依赖已安装"
    fi

    # 自动创建输出目录（如果不存在）
    mkdir -p dist

    echo "📦 构建配置："
    echo "   工作目录: services/admin/"
    echo "   输出目录: services/admin/dist/"
    echo "   构建命令: yarn build"

    # 构建 Admin 后台
    if yarn build; then
        echo "✅ Admin 后台构建成功！"
        echo "📍 构建产物路径: services/admin/dist/"

        # 显示构建产物信息
        if [[ -d "dist" ]]; then
            echo "📊 构建产物大小:"
            du -sh dist/
            echo "📁 构建产物内容:"
            ls -la dist/
        fi
    else
        echo "❌ Admin 后台构建失败" >&2
        exit 1
    fi

# 本地构建所有服务
build-all-local:
    #!/usr/bin/env bash
    set -euo pipefail
    
    echo "🚀 开始批量本地构建所有服务..."
    echo "======================================================================"
    
    # 定义服务列表
    services=("api" "h5" "admin")
    failed_services=()
    
    # 依次构建每个服务
    for service in "${services[@]}"; do
        echo ""
        echo "🔨 正在构建服务: $service"
        echo "----------------------------------------------------------------------"
        
        if just build-${service}-local; then
            echo "✅ $service 服务构建成功"
        else
            echo "❌ $service 服务构建失败"
            failed_services+=("$service")
            echo "🛑 构建失败，停止后续服务的构建"
            break
        fi
    done
    
    echo ""
    echo "======================================================================"
    
    # 检查是否有失败的服务
    if [ ${#failed_services[@]} -eq 0 ]; then
        echo "🎉 所有服务构建成功！"
        echo ""
        echo "📦 构建产物："
        echo "   API:   debug/bin/api"
        echo "   H5:    services/h5/dist/"
        echo "   Admin: services/admin/dist/"
        echo ""
        echo "✅ 批量本地构建完成"
    else
        echo "❌ 批量构建失败"
        echo "失败的服务: ${failed_services[*]}"
        exit 1
    fi

# 构建服务的 Docker 镜像
build SERVICE ENV:
    #!/usr/bin/env bash
    set -euo pipefail
    
    # 验证服务参数
    if [[ ! "{{SERVICE}}" =~ ^(api|h5|admin)$ ]]; then
        echo "❌ 错误：无效的服务参数 '{{SERVICE}}'" >&2
        echo "💡 提示：服务参数必须是以下之一：" >&2
        echo "   • api   - Go 后端 API 服务" >&2
        echo "   • h5    - React H5 前端服务" >&2
        echo "   • admin - React 管理后台服务" >&2
        echo "" >&2
        echo "📝 示例：just service-tag api" >&2
        exit 1
    fi
    
    # 验证环境参数
    if [[ ! "{{ENV}}" =~ ^(test|uat|prod)$ ]]; then
        echo "❌ 错误：无效的环境参数 '{{ENV}}'" >&2
        echo "💡 提示：环境参数必须是以下之一：" >&2
        echo "   • test  - 测试环境" >&2
        echo "   • uat   - 用户验收测试环境" >&2
        echo "   • prod  - 生产环境" >&2
        echo "" >&2
        echo "📝 示例：just build api test" >&2
        exit 1
    fi
    
    # 检查 docker 工具
    if ! command -v docker &> /dev/null; then
        echo "❌ 错误：未找到工具 'docker'" >&2
        echo "💡 安装建议：" >&2
        echo "   • macOS: brew install docker" >&2
        echo "   • Ubuntu: sudo apt-get install docker.io" >&2
        echo "   • 官方文档: https://docs.docker.com/get-docker/" >&2
        exit 1
    fi
    
    echo "🚀 开始构建 {{SERVICE}} 服务的 Docker 镜像 (环境: {{ENV}})..."
    
    # 获取 Git 版本号
    GIT_VERSION=$(./scripts/get_git_version.sh)
    echo "📌 Git 版本: $GIT_VERSION"
    
    # 更新服务 tag
    echo "🔖 更新服务版本号..."
    SERVICE_TAG=$(./scripts/update_service_tag.sh {{SERVICE}})
    echo "📌 服务版本: $SERVICE_TAG"
    
    # 根据服务选择镜像仓库和构建参数
    case "{{SERVICE}}" in
        api)
            REPO="{{api_repo}}"
            BUILD_ARGS=""
            ;;
        h5)
            REPO="{{h5_repo}}"
            # 根据环境设置 API URL
            case "{{ENV}}" in
                test)
                    API_URL="{{api_url_test}}"
                    ;;
                uat)
                    API_URL="{{api_url_uat}}"
                    ;;
                prod)
                    API_URL="{{api_url_prod}}"
                    ;;
            esac
            BUILD_ARGS="--build-arg VITE_API_URL=$API_URL"
            echo "📡 API URL: $API_URL"
            ;;
        admin)
            REPO="{{admin_repo}}"
            # 根据环境设置 API URL
            case "{{ENV}}" in
                test)
                    API_URL="{{api_url_test}}"
                    ;;
                uat)
                    API_URL="{{api_url_uat}}"
                    ;;
                prod)
                    API_URL="{{api_url_prod}}"
                    ;;
            esac
            BUILD_ARGS="--build-arg VITE_API_URL=$API_URL"
            echo "📡 API URL: $API_URL"
            ;;
    esac
    
    # 构建镜像标签
    IMAGE_TAG="${REPO}:${GIT_VERSION}-{{ENV}}-${SERVICE_TAG}"
    echo "🏷️  镜像标签: $IMAGE_TAG"
    
    # 启用 Docker BuildKit
    export DOCKER_BUILDKIT=1
    
    # 构建 Docker 镜像
    echo "🔨 开始构建镜像..."
    echo "📦 构建配置："
    echo "   Dockerfile: services/{{SERVICE}}/Dockerfile"
    echo "   构建上下文: . (项目根目录)"
    echo "   构建参数: $BUILD_ARGS"
    
    if docker build \
        -f services/{{SERVICE}}/Dockerfile \
        $BUILD_ARGS \
        -t "$IMAGE_TAG" \
        .; then
        echo "✅ 镜像构建成功！"
        echo "📦 镜像信息:"
        echo "   名称: $IMAGE_TAG"
        docker images "$REPO" --format "table {{"{{.Repository}}\t{{.Tag}}\t{{.Size}}\t{{.CreatedAt}}"}}" | head -2
    else
        echo "❌ 镜像构建失败" >&2
        exit 1
    fi

# 构建所有服务的 Docker 镜像
build-all ENV:
    #!/usr/bin/env bash
    set -euo pipefail
    
    # 验证环境参数
    if [[ ! "{{ENV}}" =~ ^(test|uat|prod)$ ]]; then
        echo "❌ 错误：无效的环境参数 '{{ENV}}'" >&2
        echo "💡 提示：环境参数必须是以下之一：" >&2
        echo "   • test  - 测试环境" >&2
        echo "   • uat   - 用户验收测试环境" >&2
        echo "   • prod  - 生产环境" >&2
        echo "" >&2
        echo "📝 示例：just build api test" >&2
        exit 1
    fi
    
    echo "🚀 开始批量构建所有服务的 Docker 镜像 (环境: {{ENV}})..."
    echo "======================================================================"
    
    # 定义服务列表
    services=("api" "h5" "admin")
    failed_services=()
    built_images=()
    
    # 依次构建每个服务的镜像
    for service in "${services[@]}"; do
        echo ""
        echo "🔨 正在构建服务镜像: $service"
        echo "----------------------------------------------------------------------"
        
        if just build "$service" "{{ENV}}"; then
            echo "✅ $service 服务镜像构建成功"
            
            # 获取构建的镜像信息
            GIT_VERSION=$(./scripts/get_git_version.sh)
            SERVICE_TAG=$(cat .tags/$service 2>/dev/null || echo "unknown")
            
            case "$service" in
                api)
                    REPO="{{api_repo}}"
                    ;;
                h5)
                    REPO="{{h5_repo}}"
                    ;;
                admin)
                    REPO="{{admin_repo}}"
                    ;;
            esac
            
            IMAGE_TAG="${REPO}:${GIT_VERSION}-{{ENV}}-${SERVICE_TAG}"
            built_images+=("$IMAGE_TAG")
        else
            echo "❌ $service 服务镜像构建失败"
            failed_services+=("$service")
            echo "🛑 构建失败，停止后续服务的构建"
            break
        fi
    done
    
    echo ""
    echo "======================================================================"
    
    # 检查是否有失败的服务
    if [ ${#failed_services[@]} -eq 0 ]; then
        echo "🎉 所有服务镜像构建成功！"
        echo ""
        echo "📦 构建的镜像："
        for image in "${built_images[@]}"; do
            echo "   $image"
        done
        echo ""
        echo "✅ 批量镜像构建完成"
    else
        echo "❌ 批量镜像构建失败"
        echo "失败的服务: ${failed_services[*]}"
        exit 1
    fi

# ============================================================================
# 部署命令（占位符，将在后续任务中实现）
# ============================================================================

# 推送镜像到远程仓库
push SERVICE ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    # 验证服务参数
    if [[ ! "{{SERVICE}}" =~ ^(api|h5|admin)$ ]]; then
        echo "❌ 错误：无效的服务参数 '{{SERVICE}}'" >&2
        echo "💡 提示：服务参数必须是以下之一：" >&2
        echo "   • api   - Go 后端 API 服务" >&2
        echo "   • h5    - React H5 前端服务" >&2
        echo "   • admin - React 管理后台服务" >&2
        echo "" >&2
        echo "📝 示例：just push api test" >&2
        exit 1
    fi

    # 验证环境参数
    if [[ ! "{{ENV}}" =~ ^(test|uat|prod)$ ]]; then
        echo "❌ 错误：无效的环境参数 '{{ENV}}'" >&2
        echo "💡 提示：环境参数必须是以下之一：" >&2
        echo "   • test  - 测试环境" >&2
        echo "   • uat   - 用户验收测试环境" >&2
        echo "   • prod  - 生产环境" >&2
        echo "" >&2
        echo "📝 示例：just push api test" >&2
        exit 1
    fi

    # 检查 docker 工具
    if ! command -v docker &> /dev/null; then
        echo "❌ 错误：未找到工具 'docker'" >&2
        exit 1
    fi

    echo "📤 开始推送 {{SERVICE}} 服务的 Docker 镜像 (环境: {{ENV}})..."
    echo "======================================================================"

    # 获取版本号
    GIT_VERSION=$(./scripts/get_git_version.sh)
    SERVICE_TAG=$(cat .tags/{{SERVICE}} 2>/dev/null || echo "unknown")

    # 根据服务选择镜像仓库
    case "{{SERVICE}}" in
        api)
            REPO="{{api_repo}}"
            ;;
        h5)
            REPO="{{h5_repo}}"
            ;;
        admin)
            REPO="{{admin_repo}}"
            ;;
    esac

    # 构建镜像标签
    IMAGE_TAG="${REPO}:${GIT_VERSION}-{{ENV}}-${SERVICE_TAG}"

    echo "📌 推送信息："
    echo "   Git 版本: $GIT_VERSION"
    echo "   服务版本: $SERVICE_TAG"
    echo "   镜像标签: $IMAGE_TAG"
    echo ""

    # 检查镜像是否存在
    if ! docker image inspect "$IMAGE_TAG" &> /dev/null; then
        echo "❌ 错误：镜像 '$IMAGE_TAG' 不存在" >&2
        echo "💡 请先运行: just build {{SERVICE}} {{ENV}}" >&2
        exit 1
    fi

    # 推送镜像
    echo "🚀 推送镜像..."
    if docker push "$IMAGE_TAG"; then
        echo "✅ 镜像推送成功！"
    else
        echo "❌ 镜像推送失败" >&2
        exit 1
    fi

    echo ""
    echo "======================================================================"
    echo "🎉 {{SERVICE}} 服务镜像推送完成！"
    echo ""
    echo "📦 已推送的镜像："
    echo "   $IMAGE_TAG"

# 推送所有镜像
push-all ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    # 验证环境参数
    if [[ ! "{{ENV}}" =~ ^(test|uat|prod)$ ]]; then
        echo "❌ 错误：无效的环境参数 '{{ENV}}'" >&2
        echo "💡 提示：环境参数必须是以下之一：" >&2
        echo "   • test  - 测试环境" >&2
        echo "   • uat   - 用户验收测试环境" >&2
        echo "   • prod  - 生产环境" >&2
        echo "" >&2
        echo "📝 示例：just push-all test" >&2
        exit 1
    fi

    echo "📤 开始批量推送所有服务的 Docker 镜像 (环境: {{ENV}})..."
    echo "======================================================================"

    # 定义服务列表
    services=("api" "h5" "admin")
    failed_services=()
    pushed_images=()

    # 依次推送每个服务的镜像
    for service in "${services[@]}"; do
        echo ""
        echo "📤 正在推送服务镜像: $service"
        echo "----------------------------------------------------------------------"

        if just push "$service" "{{ENV}}"; then
            echo "✅ $service 服务镜像推送成功"

            # 记录推送的镜像
            GIT_VERSION=$(./scripts/get_git_version.sh)
            SERVICE_TAG=$(cat .tags/$service 2>/dev/null || echo "unknown")

            case "$service" in
                api)
                    REPO="{{api_repo}}"
                    ;;
                h5)
                    REPO="{{h5_repo}}"
                    ;;
                admin)
                    REPO="{{admin_repo}}"
                    ;;
            esac

            IMAGE_TAG="${REPO}:${GIT_VERSION}-{{ENV}}-${SERVICE_TAG}"
            pushed_images+=("$IMAGE_TAG")
        else
            echo "❌ $service 服务镜像推送失败"
            failed_services+=("$service")
            echo "⚠️  继续推送其他服务镜像..."
        fi
    done

    echo ""
    echo "======================================================================"

    # 显示推送结果
    if [ ${#failed_services[@]} -eq 0 ]; then
        echo "🎉 所有服务镜像推送成功！"
        echo ""
        echo "📦 已推送的镜像："
        for image in "${pushed_images[@]}"; do
            echo "   $image"
        done
        echo ""
        echo "✅ 批量镜像推送完成"
    else
        echo "⚠️  批量推送部分完成"
        echo ""
        echo "✅ 成功推送的服务: $(printf '%s ' "${services[@]}" | sed "s/$(printf '%s ' "${failed_services[@]}")//g")"
        echo "❌ 失败的服务: ${failed_services[*]}"
        echo ""
        echo "📦 已推送的镜像："
        for image in "${pushed_images[@]}"; do
            echo "   $image"
        done
        echo ""
        echo "💡 请检查失败服务的错误信息并重新推送"
        exit 1
    fi

# 部署到 Kubernetes
deploy ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    # 根据环境设置 context 和命名空间
    case "{{ENV}}" in
        test)
            CONTEXT="{{context_test}}"
            NAMESPACE="yuni-ai-test"
            VALUES_FILE="helm/magic-book/values-test.yaml"
            ;;
        uat)
            CONTEXT="{{context_uat}}"
            NAMESPACE="yuni-magic-uat"
            VALUES_FILE="helm/magic-book/values-uat.yaml"
            ;;
        prod)
            CONTEXT="{{context_prod}}"
            NAMESPACE="yuni-magic-prd"
            VALUES_FILE="helm/magic-book/values-prd.yaml"
            ;;
        *)
            echo "❌ 未知环境: {{ENV}}"
            echo "   支持的环境: test, uat, prod"
            exit 1
            ;;
    esac

    echo "🚀 部署到 $NAMESPACE (集群: $CONTEXT)..."
    echo "======================================================================"
    echo "配置文件: $VALUES_FILE"
    echo ""

    # 获取最新的镜像标签
    GIT_VERSION=$(./scripts/get_git_version.sh)
    API_TAG=$(cat .tags/api 2>/dev/null || echo "unknown")
    H5_TAG=$(cat .tags/h5 2>/dev/null || echo "unknown")
    ADMIN_TAG=$(cat .tags/admin 2>/dev/null || echo "unknown")

    # 构建镜像标签
    IMAGE_API_TAG="${GIT_VERSION}-{{ENV}}-${API_TAG}"
    IMAGE_H5_TAG="${GIT_VERSION}-{{ENV}}-${H5_TAG}"
    IMAGE_ADMIN_TAG="${GIT_VERSION}-{{ENV}}-${ADMIN_TAG}"

    echo "📌 使用镜像标签："
    echo "   API:   $IMAGE_API_TAG"
    echo "   H5:    $IMAGE_H5_TAG"
    echo "   Admin: $IMAGE_ADMIN_TAG"
    echo ""

    # 检查是否有正在进行的 Helm 操作
    RELEASE_NAME="magic-book"
    if helm status "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE" &>/dev/null; then
        # 获取当前状态（使用文本解析，避免 jq 问题）
        set +u  # 临时关闭 nounset
        HELM_STATUS=$(helm status "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE" 2>/dev/null | grep "^STATUS:" | awk '{print $2}')
        HELM_STATUS=${HELM_STATUS:-unknown}
        set -u  # 重新启用 nounset

        echo "📋 当前 Release 状态: $HELM_STATUS"

        # 检查是否处于 pending-upgrade 或 pending-rollback 状态
        if [[ "$HELM_STATUS" =~ ^(pending-upgrade|pending-rollback|pending-install)$ ]]; then
            echo ""
            echo "⚠️  检测到上次的 Helm 操作仍在进行中（状态: $HELM_STATUS）"
            echo ""
            echo "💡 可选操作："
            echo "   1. 等待上次的操作完成"
            echo "   2. 强制中止上次的操作并重新部署"
            echo ""
            read -p "❓ 是否要强制中止上次的操作并重新部署？(y/N): " -n 1 -r
            echo

            if [[ $REPLY =~ ^[Yy]$ ]]; then
                echo ""
                echo "🔄 强制中止上次的操作..."

                # 使用 --force 参数强制升级
                # 同时设置 --timeout 较短，如果超时会自动回滚
                if helm upgrade "$RELEASE_NAME" ./helm/magic-book \
                    --kube-context "$CONTEXT" \
                    --namespace "$NAMESPACE" \
                    --values "$VALUES_FILE" \
                    --set image.api.tag="$IMAGE_API_TAG" \
                    --set image.h5.tag="$IMAGE_H5_TAG" \
                    --set image.admin.tag="$IMAGE_ADMIN_TAG" \
                    --force \
                    --wait \
                    --timeout 5m \
                    --history-max 5; then
                    echo ""
                    echo "✅ 强制部署完成！"
                    exit 0
                else
                    echo ""
                    echo "❌ 强制部署失败" >&2
                    echo "💡 可以尝试手动回滚: helm rollback $RELEASE_NAME -n $NAMESPACE" >&2
                    exit 1
                fi
            else
                echo "ℹ️  取消部署操作"
                exit 1
            fi
        fi
    fi

    # 正常部署
    echo "🔨 开始部署..."
    if helm upgrade --install "$RELEASE_NAME" ./helm/magic-book \
        --kube-context "$CONTEXT" \
        --namespace "$NAMESPACE" \
        --create-namespace \
        --values "$VALUES_FILE" \
        --set image.api.tag="$IMAGE_API_TAG" \
        --set image.h5.tag="$IMAGE_H5_TAG" \
        --set image.admin.tag="$IMAGE_ADMIN_TAG" \
        --wait \
        --timeout 15m \
        --history-max 5; then
        echo ""
        echo "✅ 部署完成！"
        echo ""
        echo "📊 部署信息："
        helm status "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE"
    else
        echo ""
        echo "❌ 部署失败" >&2
        echo ""
        echo "💡 排查建议：" >&2
        echo "   1. 查看部署状态: helm status $RELEASE_NAME --kube-context $CONTEXT -n $NAMESPACE" >&2
        echo "   2. 查看 Pod 状态: kubectl --context $CONTEXT get pods -n $NAMESPACE" >&2
        echo "   3. 查看最近失败: helm history $RELEASE_NAME --kube-context $CONTEXT -n $NAMESPACE" >&2
        echo "   4. 重新部署时可以使用强制模式: just deploy {{ENV}}" >&2
        exit 1
    fi

# 一键发布流程
release ENV:
    #!/usr/bin/env bash
    set -euo pipefail
    echo "🚀 开始发布流程..."
    echo "======================================================================"
    just build-all {{ENV}}
    just push-all {{ENV}}
    just deploy {{ENV}}
    just status {{ENV}}
    echo "✅ 发布完成！"

# 强制重新部署（跳过检查）
@deploy-force ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    # 根据环境设置 context 和命名空间
    case "{{ENV}}" in
        test)
            CONTEXT="{{context_test}}"
            NAMESPACE="yuni-ai-test"
            VALUES_FILE="helm/magic-book/values-test.yaml"
            ;;
        uat)
            CONTEXT="{{context_uat}}"
            NAMESPACE="yuni-magic-uat"
            VALUES_FILE="helm/magic-book/values-uat.yaml"
            ;;
        prod)
            CONTEXT="{{context_prod}}"
            NAMESPACE="yuni-magic-prd"
            VALUES_FILE="helm/magic-book/values-prd.yaml"
            ;;
        *)
            echo "❌ 未知环境: {{ENV}}"
            echo "   支持的环境: test, uat, prod"
            exit 1
            ;;
    esac

    echo "🚀 强制部署到 $NAMESPACE (集群: $CONTEXT)..."
    echo "======================================================================"
    echo "配置文件: $VALUES_FILE"
    echo ""
    echo "⚠️  使用 --force 参数强制升级，可能会中断正在进行的操作"
    echo ""

    # 获取最新的镜像标签
    GIT_VERSION=$(./scripts/get_git_version.sh)
    API_TAG=$(cat .tags/api 2>/dev/null || echo "unknown")
    H5_TAG=$(cat .tags/h5 2>/dev/null || echo "unknown")
    ADMIN_TAG=$(cat .tags/admin 2>/dev/null || echo "unknown")

    # 构建镜像标签
    IMAGE_API_TAG="${GIT_VERSION}-{{ENV}}-${API_TAG}"
    IMAGE_H5_TAG="${GIT_VERSION}-{{ENV}}-${H5_TAG}"
    IMAGE_ADMIN_TAG="${GIT_VERSION}-{{ENV}}-${ADMIN_TAG}"

    echo "📌 使用镜像标签："
    echo "   API:   $IMAGE_API_TAG"
    echo "   H5:    $IMAGE_H5_TAG"
    echo "   Admin: $IMAGE_ADMIN_TAG"
    echo ""

    RELEASE_NAME="magic-book"

    if helm upgrade "$RELEASE_NAME" ./helm/magic-book \
        --kube-context "$CONTEXT" \
        --namespace "$NAMESPACE" \
        --values "$VALUES_FILE" \
        --set image.api.tag="$IMAGE_API_TAG" \
        --set image.h5.tag="$IMAGE_H5_TAG" \
        --set image.admin.tag="$IMAGE_ADMIN_TAG" \
        --force \
        --wait \
        --timeout 10m \
        --history-max 5; then
        echo ""
        echo "✅ 强制部署完成！"
        echo ""
        echo "📊 部署信息："
        helm status "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE"
    else
        echo ""
        echo "❌ 强制部署失败" >&2
        exit 1
    fi

# 回滚到上一个版本
@helm-rollback ENV:
    #!/usr/bin/env bash
    set -eo pipefail
    [[ -n "${BASH_VERSION:-}" ]] && set -o posix 2>/dev/null || true

    case "{{ENV}}" in
        test)
            CONTEXT="{{context_test}}"
            NAMESPACE="yuni-ai-test"
            ;;
        uat)
            CONTEXT="{{context_uat}}"
            NAMESPACE="yuni-magic-uat"
            ;;
        prod)
            CONTEXT="{{context_prod}}"
            NAMESPACE="yuni-magic-prd"
            ;;
        *)
            echo "❌ 未知环境: {{ENV}}"
            exit 1
            ;;
    esac

    echo "🔄 回滚到上一个版本 (集群: $CONTEXT)..."
    echo "======================================================================"

    RELEASE_NAME="magic-book"

    # 检查 release 是否存在
    if ! helm status "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE" &>/dev/null; then
        echo "❌ 错误：未找到 release '$RELEASE_NAME'" >&2
        echo "💡 该环境可能还没有部署过应用" >&2
        exit 1
    fi

    # 获取当前状态
    HELM_STATUS=$(helm status "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE" 2>/dev/null | grep "^STATUS:" | awk '{print $2}') || HELM_STATUS="unknown"
    CURRENT_REVISION=$(helm history "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE" 2>/dev/null | grep -cE "^[[:space:]]*[0-9]") || CURRENT_REVISION="0"

    echo "📋 当前版本："
    helm status "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE" | head -5
    echo ""

    # 检查是否有可回滚的版本
    if [[ "$CURRENT_REVISION" -le 1 ]]; then
        echo "❌ 无法回滚：当前只有 $CURRENT_REVISION 个版本" >&2
        echo "" >&2

        # 如果是 pending 状态，提供清理建议
        if [[ "$HELM_STATUS" == "pending-install" ]] || [[ "$HELM_STATUS" == "pending-upgrade" ]] || [[ "$HELM_STATUS" == "pending-rollback" ]]; then
            echo "💡 当前状态: $HELM_STATUS（安装或升级未完成）" >&2
            echo "" >&2
            echo "🔧 建议操作：" >&2
            echo "   1. 等待当前操作完成" >&2
            echo "   2. 或强制重新部署: just deploy-force {{ENV}}" >&2
            echo "   3. 或完全卸载后重装: just helm-uninstall {{ENV}} && just deploy {{ENV}}" >&2
        else
            echo "💡 回滚需要至少 2 个历史版本" >&2
        fi
        exit 1
    fi

    # 执行回滚
    if helm rollback "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE"; then
        echo ""
        echo "✅ 回滚完成！"
        echo ""
        echo "📊 回滚后的状态："
        helm status "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE"
    else
        echo ""
        echo "❌ 回滚失败" >&2
        exit 1
    fi

# 查看 Helm 历史记录
@helm-history ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    case "{{ENV}}" in
        test)
            CONTEXT="{{context_test}}"
            NAMESPACE="yuni-ai-test"
            ;;
        uat)
            CONTEXT="{{context_uat}}"
            NAMESPACE="yuni-magic-uat"
            ;;
        prod)
            CONTEXT="{{context_prod}}"
            NAMESPACE="yuni-magic-prd"
            ;;
        *)
            echo "❌ 未知环境: {{ENV}}"
            exit 1
            ;;
    esac

    echo "📜 Helm 部署历史 (集群: $CONTEXT)"
    echo "======================================================================"
    helm history magic-book --kube-context "$CONTEXT" -n "$NAMESPACE"

# 完全卸载 Helm Release
@helm-uninstall ENV:
    #!/usr/bin/env bash
    set -eo pipefail

    case "{{ENV}}" in
        test)
            CONTEXT="{{context_test}}"
            NAMESPACE="yuni-ai-test"
            ;;
        uat)
            CONTEXT="{{context_uat}}"
            NAMESPACE="yuni-magic-uat"
            ;;
        prod)
            CONTEXT="{{context_prod}}"
            NAMESPACE="yuni-magic-prd"
            ;;
        *)
            echo "❌ 未知环境: {{ENV}}"
            exit 1
            ;;
    esac

    RELEASE_NAME="magic-book"

    # 检查 release 是否存在
    if ! helm status "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE" &>/dev/null; then
        echo "ℹ️  未找到 release '$RELEASE_NAME'，无需卸载"
        exit 0
    fi

    # 获取当前状态
    HELM_STATUS=$(helm status "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE" 2>/dev/null | grep "^STATUS:" | awk '{print $2}') || HELM_STATUS="unknown"

    echo "⚠️  准备卸载 Helm Release..."
    echo "======================================================================"
    echo "Release: $RELEASE_NAME"
    echo "集群: $CONTEXT"
    echo "Namespace: $NAMESPACE"
    echo "当前状态: $HELM_STATUS"
    echo ""

    # 如果是 pending 状态，需要使用 --no-hooks
    if [[ "$HELM_STATUS" == "pending-install" ]] || [[ "$HELM_STATUS" == "pending-upgrade" ]] || [[ "$HELM_STATUS" == "pending-rollback" ]]; then
        echo "🔧 检测到 pending 状态，使用 --no-hooks 卸载..."
        helm uninstall "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE" --no-hooks --wait
    else
        echo "🔧 正常卸载..."
        helm uninstall "$RELEASE_NAME" --kube-context "$CONTEXT" -n "$NAMESPACE"
    fi

    echo ""
    echo "✅ 卸载完成！"
    echo ""
    echo "💡 重新部署: just deploy {{ENV}}"

# ============================================================================
# Secret 管理命令
# ============================================================================

# 创建环境 Secret
secret-create ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    # 统一密码（UAT/PRD 共用）
    DB_PASSWORD='YOUR_DB_PASSWORD'
    REDIS_PASSWORD='YOUR_DB_PASSWORD'
    OSS_ACCESS_KEY='YOUR_OSS_ACCESS_KEY'
    OSS_SECRET_KEY='YOUR_OSS_SECRET_KEY'

    # 根据环境设置 context、命名空间和配置
    case "{{ENV}}" in
        test)
            CONTEXT="{{context_test}}"
            NAMESPACE="yuni-ai-test"
            MYSQL_DSN='devuser:kyeO0JYhhO3R4XLeQg6APRgXTi/XAimp@tcp(mysql.dev-services.svc.cluster.local:3306)/devdb?charset=utf8mb4&parseTime=True&loc=Local'
            REDIS_PASSWORD='HL+4E5JXv2zGQ1TivobhKcNvXtdSB189'
            JWT_SECRET='test-jwt-secret-change-me'
            OSS_ACCESS_KEY='minioadmin'
            OSS_SECRET_KEY='c4vap2id5+D3iacpxXa5/2nBDK9rmVC6'
            ;;
        uat)
            CONTEXT="{{context_uat}}"
            NAMESPACE="yuni-magic-uat"
            MYSQL_DSN="yuni:${DB_PASSWORD}@tcp(mysql.yunizeni:3306)/yuni-magic-book-uat?charset=utf8mb4&parseTime=True&loc=Local"
            JWT_SECRET='UAT_JWT_Secret_2025!4qH9#nT2sX7pK1mV8bZ3'
            ;;
        prod)
            CONTEXT="{{context_prod}}"
            NAMESPACE="yuni-magic-prd"
            MYSQL_DSN="yuni:${DB_PASSWORD}@tcp(mysql.yunizeni:3306)/yuni-magic-book-prd?charset=utf8mb4&parseTime=True&loc=Local"
            JWT_SECRET='PRD_JWT_Secret_2025!8xM4#kR7sY2pL9nQ6'
            ;;
        *)
            echo "❌ 未知环境: {{ENV}}"
            echo "   支持的环境: test, uat, prod"
            exit 1
            ;;
    esac

    echo "🔐 创建 Secret 到命名空间: $NAMESPACE (集群: $CONTEXT)"
    echo ""
    echo "📋 Secret 配置："
    MYSQL_HOST=$(echo "$MYSQL_DSN" | sed -n 's/.*@tcp(\([^)]*\)).*/\1/p')
    echo "   MySQL Host: ${MYSQL_HOST:-N/A}"
    echo "   Redis Password: ${REDIS_PASSWORD:0:4}****"
    echo "   OSS Access Key: ${OSS_ACCESS_KEY:0:8}****"
    echo ""

    kubectl --context "$CONTEXT" create secret generic magic-book \
      --from-literal=mysql-dsn="$MYSQL_DSN" \
      --from-literal=redis-password="$REDIS_PASSWORD" \
      --from-literal=jwt-secret="$JWT_SECRET" \
      --from-literal=minio-access-key="$OSS_ACCESS_KEY" \
      --from-literal=minio-secret-key="$OSS_SECRET_KEY" \
      --from-literal=gemini-api-key="" \
      --namespace="$NAMESPACE" \
      --dry-run=client -o yaml | kubectl --context "$CONTEXT" apply -f -
    echo "✅ Secret 创建成功"

# 验证 Secret
secret-valid ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    case "{{ENV}}" in
        test)
            CONTEXT="{{context_test}}"
            NAMESPACE="yuni-ai-test"
            ;;
        uat)
            CONTEXT="{{context_uat}}"
            NAMESPACE="yuni-magic-uat"
            ;;
        prod)
            CONTEXT="{{context_prod}}"
            NAMESPACE="yuni-magic-prd"
            ;;
        *)
            echo "❌ 未知环境: {{ENV}}"
            exit 1
            ;;
    esac

    echo "🔍 验证 Secret in $NAMESPACE (集群: $CONTEXT)..."
    if kubectl --context "$CONTEXT" get secret magic-book -n "$NAMESPACE" &> /dev/null; then
        echo "✅ Secret 存在"
        echo ""
        echo "📋 Secret 内容:"
        kubectl --context "$CONTEXT" get secret magic-book -n "$NAMESPACE" -o jsonpath='{.data}' | jq -r 'keys[]' | sed 's/^/   - /'
    else
        echo "❌ Secret 不存在"
        exit 1
    fi

# 删除 Secret
secret-delete ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    case "{{ENV}}" in
        test)
            CONTEXT="{{context_test}}"
            NAMESPACE="yuni-ai-test"
            ;;
        uat)
            CONTEXT="{{context_uat}}"
            NAMESPACE="yuni-magic-uat"
            ;;
        prod)
            CONTEXT="{{context_prod}}"
            NAMESPACE="yuni-magic-prd"
            ;;
        *)
            echo "❌ 未知环境: {{ENV}}"
            exit 1
            ;;
    esac

    echo "🗑️  删除 Secret in $NAMESPACE (集群: $CONTEXT)..."
    kubectl --context "$CONTEXT" delete secret magic-book -n "$NAMESPACE"

# 查看 Secret 详情
secret-show ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    case "{{ENV}}" in
        test)
            CONTEXT="{{context_test}}"
            NAMESPACE="yuni-ai-test"
            ;;
        uat)
            CONTEXT="{{context_uat}}"
            NAMESPACE="yuni-magic-uat"
            ;;
        prod)
            CONTEXT="{{context_prod}}"
            NAMESPACE="yuni-magic-prd"
            ;;
        *)
            echo "❌ 未知环境: {{ENV}}"
            exit 1
            ;;
    esac

    echo "📋 Secret 详情 ($NAMESPACE, 集群: $CONTEXT):"
    echo "======================================================================"
    kubectl --context "$CONTEXT" get secret magic-book -n "$NAMESPACE" -o yaml

# ============================================================================
# 开发命令
# ============================================================================

# 后台启动所有开发服务（API + H5 + Admin）
dev-start:
    #!/usr/bin/env bash
    set -euo pipefail

    echo "🚀 启动本地开发环境..."
    echo "======================================================================"

    # 创建必要的目录
    mkdir -p debug/pids debug/logs

    # 检查必要工具
    if ! command -v go &> /dev/null; then
        echo "❌ 错误：未找到工具 'go'" >&2
        exit 1
    fi
    if ! command -v yarn &> /dev/null; then
        echo "❌ 错误：未找到工具 'yarn'" >&2
        exit 1
    fi

    # 设置环境变量
    export MYSQL_DSN="${MYSQL_DSN:-root:root123@tcp(127.0.0.1:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local}"
    export REDIS_ADDR="${REDIS_ADDR:-localhost:6379}"
    export REDIS_PASSWORD="${REDIS_PASSWORD:-}"
    export MINIO_ENDPOINT="${MINIO_ENDPOINT:-localhost:9000}"
    export MINIO_PUBLIC_ENDPOINT="${MINIO_PUBLIC_ENDPOINT:-}"  # 本地开发通常不配置公开端点
    export MINIO_ACCESS_KEY="${MINIO_ACCESS_KEY:-minioadmin}"
    export MINIO_SECRET_KEY="${MINIO_SECRET_KEY:-minioadmin123}"
    export MINIO_BUCKET="${MINIO_BUCKET:-magicbook}"
    export JWT_SECRET="${JWT_SECRET:-your-secret-key-change-in-production}"

    echo "📋 环境配置："
    echo "   MYSQL_DSN: $MYSQL_DSN"
    echo "   REDIS_ADDR: $REDIS_ADDR"
    echo "   MINIO_ENDPOINT: $MINIO_ENDPOINT"
    if [[ -n "$MINIO_PUBLIC_ENDPOINT" ]]; then
        echo "   MINIO_PUBLIC_ENDPOINT: $MINIO_PUBLIC_ENDPOINT"
    fi
    echo ""

    # 启动 API 服务
    echo "🔧 启动 API 服务..."
    if [[ -f debug/pids/api.pid ]]; then
        API_PID=$(cat debug/pids/api.pid)
        if ps -p "$API_PID" &> /dev/null; then
            echo "⚠️  API 服务已在运行 (PID: $API_PID)"
        else
            rm -f debug/pids/api.pid
            just _start_api
        fi
    else
        just _start_api
    fi

    # 启动 H5 服务
    echo ""
    echo "🎨 启动 H5 服务..."
    if [[ -f debug/pids/h5.pid ]]; then
        H5_PID=$(cat debug/pids/h5.pid)
        if ps -p "$H5_PID" &> /dev/null; then
            echo "⚠️  H5 服务已在运行 (PID: $H5_PID)"
        else
            rm -f debug/pids/h5.pid
            just _start_h5
        fi
    else
        just _start_h5
    fi

    # 启动 Admin 服务
    echo ""
    echo "🎛️  启动 Admin 服务..."
    if [[ -f debug/pids/admin.pid ]]; then
        ADMIN_PID=$(cat debug/pids/admin.pid)
        if ps -p "$ADMIN_PID" &> /dev/null; then
            echo "⚠️  Admin 服务已在运行 (PID: $ADMIN_PID)"
        else
            rm -f debug/pids/admin.pid
            just _start_admin
        fi
    else
        just _start_admin
    fi

    echo ""
    echo "======================================================================"
    echo "✅ 开发环境启动完成！"
    echo ""
    echo "📝 服务地址："
    echo "   API:   http://localhost:13000"
    echo "   H5:    http://localhost:13001"
    echo "   Admin: http://localhost:13002"
    echo ""
    echo "📋 查看日志："
    echo "   API:   tail -f debug/logs/api.log"
    echo "   H5:    tail -f debug/logs/h5.log"
    echo "   Admin: tail -f debug/logs/admin.log"
    echo ""
    echo "🛑 停止服务：just dev-stop"

# 启动 API 服务的辅助函数
_start_api:
    #!/usr/bin/env bash
    set -euo pipefail

    cd services/api
    nohup go run cmd/api/main.go > ../../debug/logs/api.log 2>&1 &
    API_PID=$!
    echo $API_PID > ../../debug/pids/api.pid
    cd ../..

    # 等待服务启动
    sleep 2
    if ps -p "$API_PID" &> /dev/null; then
        echo "✅ API 服务已启动 (PID: $API_PID)"
    else
        echo "❌ API 服务启动失败，请查看日志: debug/logs/api.log" >&2
        rm -f debug/pids/api.pid
        exit 1
    fi

# 启动 H5 服务的辅助函数
_start_h5:
    #!/usr/bin/env bash
    set -euo pipefail

    cd services/h5
    nohup yarn dev > ../../debug/logs/h5.log 2>&1 &
    H5_PID=$!
    echo $H5_PID > ../../debug/pids/h5.pid
    cd ../..

    # 等待服务启动
    sleep 2
    if ps -p "$H5_PID" &> /dev/null; then
        echo "✅ H5 服务已启动 (PID: $H5_PID)"
    else
        echo "❌ H5 服务启动失败，请查看日志: debug/logs/h5.log" >&2
        rm -f debug/pids/h5.pid
        exit 1
    fi

# 启动 Admin 服务的辅助函数
_start_admin:
    #!/usr/bin/env bash
    set -euo pipefail

    cd services/admin
    nohup yarn dev > ../../debug/logs/admin.log 2>&1 &
    ADMIN_PID=$!
    echo $ADMIN_PID > ../../debug/pids/admin.pid
    cd ../..

    # 等待服务启动
    sleep 2
    if ps -p "$ADMIN_PID" &> /dev/null; then
        echo "✅ Admin 服务已启动 (PID: $ADMIN_PID)"
    else
        echo "❌ Admin 服务启动失败，请查看日志: debug/logs/admin.log" >&2
        rm -f debug/pids/admin.pid
        exit 1
    fi

# 停止所有开发服务
dev-stop:
    #!/usr/bin/env bash
    set -euo pipefail

    echo "🛑 停止本地开发环境..."
    echo "======================================================================"

    stopped_services=()

    # 辅助函数：杀死占用指定端口的进程
    kill_process_on_port() {
        local port=$1
        local service_name=$2

        # 查找占用端口的进程
        local pid=$(lsof -ti :"$port" 2>/dev/null || true)

        if [[ -n "$pid" ]]; then
            echo "🔍 发现 $service_name 端口 $port 被占用 (PID: $pid)"
            # 移除引号，使 kill 命令可以将换行符分隔的多个 PID 作为多个参数处理
            kill -9 $pid 2>/dev/null || true
            echo "✅ 已杀死占用 $service_name 端口的进程"
            return 0
        else
            return 1
        fi
    }

    # 停止 API 服务
    if [[ -f debug/pids/api.pid ]]; then
        API_PID=$(cat debug/pids/api.pid)
        if ps -p "$API_PID" &> /dev/null; then
            echo "🔧 停止 API 服务 (PID: $API_PID)..."
            kill "$API_PID" 2>/dev/null || true
            stopped_services+=("API")
        else
            echo "⚠️  API 服务未运行"
        fi
        rm -f debug/pids/api.pid
    else
        echo "⚠️  API 服务 PID 文件不存在"
    fi

    # 额外检查 API 端口 13000
    sleep 0.5
    if kill_process_on_port 13000 "API"; then
        stopped_services+=("API(端口)")
    fi

    # 停止 H5 服务
    if [[ -f debug/pids/h5.pid ]]; then
        H5_PID=$(cat debug/pids/h5.pid)
        if ps -p "$H5_PID" &> /dev/null; then
            echo "🎨 停止 H5 服务 (PID: $H5_PID)..."
            kill "$H5_PID" 2>/dev/null || true
            stopped_services+=("H5")
        else
            echo "⚠️  H5 服务未运行"
        fi
        rm -f debug/pids/h5.pid
    else
        echo "⚠️  H5 服务 PID 文件不存在"
    fi

    # 额外检查 H5 端口 13001
    sleep 0.5
    if kill_process_on_port 13001 "H5"; then
        stopped_services+=("H5(端口)")
    fi

    # 停止 Admin服务
    if [[ -f debug/pids/admin.pid ]]; then
        ADMIN_PID=$(cat debug/pids/admin.pid)
        if ps -p "$ADMIN_PID" &> /dev/null; then
            echo "🎛️  停止 Admin 服务 (PID: $ADMIN_PID)..."
            kill "$ADMIN_PID" 2>/dev/null || true
            stopped_services+=("Admin")
        else
            echo "⚠️  Admin 服务未运行"
        fi
        rm -f debug/pids/admin.pid
    else
        echo "⚠️  Admin 服务 PID 文件不存在"
    fi

    # 额外检查 Admin 端口 13002
    sleep 0.5
    if kill_process_on_port 13002 "Admin"; then
        stopped_services+=("Admin(端口)")
    fi

    echo ""
    echo "======================================================================"

    if [ ${#stopped_services[@]} -gt 0 ]; then
        echo "✅ 已停止服务: ${stopped_services[*]}"
    else
        echo "ℹ️  没有运行中的服务需要停止"
    fi

# 查看开发服务状态
dev-status:
    #!/usr/bin/env bash
    set -euo pipefail

    echo "📊 本地开发环境状态"
    echo "======================================================================"
    echo ""

    # 检查 API 服务
    echo "🔧 API 服务 (端口 8080):"
    if [[ -f debug/pids/api.pid ]]; then
        API_PID=$(cat debug/pids/api.pid)
        if ps -p "$API_PID" &> /dev/null; then
            echo "   ✅ 运行中 (PID: $API_PID)"
            # 检查端口是否监听
            if lsof -i :8080 &> /dev/null; then
                echo "   📍 http://localhost:8080"
            fi
        else
            echo "   ❌ PID 文件存在但进程未运行"
            echo "   💡 运行 'just dev-start' 重新启动"
        fi
    else
        if lsof -i :8080 &> /dev/null; then
            echo "   ⚠️  端口被占用，但没有 PID 文件"
        else
            echo "   ❌ 未运行"
        fi
    fi
    echo ""

    # 检查 H5 服务
    echo "🎨 H5 服务 (端口 3000):"
    if [[ -f debug/pids/h5.pid ]]; then
        H5_PID=$(cat debug/pids/h5.pid)
        if ps -p "$H5_PID" &> /dev/null; then
            echo "   ✅ 运行中 (PID: $H5_PID)"
            if lsof -i :3000 &> /dev/null; then
                echo "   📍 http://localhost:3000"
            fi
        else
            echo "   ❌ PID 文件存在但进程未运行"
            echo "   💡 运行 'just dev-start' 重新启动"
        fi
    else
        if lsof -i :3000 &> /dev/null; then
            echo "   ⚠️  端口被占用，但没有 PID 文件"
        else
            echo "   ❌ 未运行"
        fi
    fi
    echo ""

    # 检查 Admin 服务
    echo "🎛️  Admin 服务 (端口 3001):"
    if [[ -f debug/pids/admin.pid ]]; then
        ADMIN_PID=$(cat debug/pids/admin.pid)
        if ps -p "$ADMIN_PID" &> /dev/null; then
            echo "   ✅ 运行中 (PID: $ADMIN_PID)"
            if lsof -i :3001 &> /dev/null; then
                echo "   📍 http://localhost:3001"
            fi
        else
            echo "   ❌ PID 文件存在但进程未运行"
            echo "   💡 运行 'just dev-start' 重新启动"
        fi
    else
        if lsof -i :3001 &> /dev/null; then
            echo "   ⚠️  端口被占用，但没有 PID 文件"
        else
            echo "   ❌ 未运行"
        fi
    fi
    echo ""
    echo "======================================================================"
    echo ""
    echo "📝 可用命令："
    echo "   just dev-start - 启动所有服务"
    echo "   just dev-stop  - 停止所有服务"
    echo "   just dev-logs  - 查看所有日志"

# 查看所有服务日志（实时跟踪）
dev-logs:
    #!/usr/bin/env bash
    set -euo pipefail

    echo "📋 查看开发环境日志 (Ctrl+C 退出)"
    echo "======================================================================"
    echo ""

    # 检查日志文件是否存在
    has_logs=false
    for log in debug/logs/*.log; do
        if [[ -f "$log" ]]; then
            has_logs=true
            break
        fi
    done

    if [[ "$has_logs" == "false" ]]; then
        echo "❌ 没有找到日志文件"
        echo "💡 请先运行 'just dev-start' 启动服务"
        exit 1
    fi

    # 使用 tail -f 监控所有日志
    tail -f debug/logs/*.log

# 重启所有开发服务
dev-restart:
    #!/usr/bin/env bash
    set -euo pipefail

    echo "🔄 重启本地开发环境..."
    echo ""

    just dev-stop
    echo ""
    sleep 1
    just dev-start

# 启动 API 开发服务器（前台运行）
@dev-api:
    echo "💡 前台运行 API 服务："
    echo "   cd services/api && go run cmd/api/main.go"
    echo ""
    echo "💡 后台运行 API 服务："
    echo "   just dev-start"

# 启动 H5 开发服务器（前台运行）
@dev-h5:
    echo "💡 前台运行 H5 服务："
    echo "   cd services/h5 && yarn dev"
    echo ""
    echo "💡 后台运行 H5 服务："
    echo "   just dev-start"

# 启动 Admin 开发服务器（前台运行）
@dev-admin:
    echo "💡 前台运行 Admin 服务："
    echo "   cd services/admin && yarn dev"
    echo ""
    echo "💡 后台运行 Admin 服务："
    echo "   just dev-start"

# 启动本地 Docker Compose 环境
@up-local:
    echo "Docker Compose 启动功能将在后续任务中实现"

# 停止本地 Docker Compose 环境
@down-local:
    echo "Docker Compose 停止功能将在后续任务中实现"

# ============================================================================
# 运维命令（占位符，将在后续任务中实现）
# ============================================================================

# 查看部署状态
@status ENV:
    echo "部署状态查看功能将在后续任务中实现"

# 查看 API 日志
@logs-api ENV:
    echo "API 日志查看功能将在后续任务中实现"

# 查看 H5 日志
@logs-h5 ENV:
    echo "H5 日志查看功能将在后续任务中实现"

# 查看 Admin 日志
@logs-admin ENV:
    echo "Admin 日志查看功能将在后续任务中实现"

# ============================================================================
# 内部辅助函数（参数验证和依赖检查）
# ============================================================================

# 验证环境参数
_validate-env ENV:
    #!/usr/bin/env bash
    if [[ ! "{{ENV}}" =~ ^(test|uat|prod)$ ]]; then
        echo "❌ 错误：无效的环境参数 '{{ENV}}'" >&2
        echo "💡 提示：环境参数必须是以下之一：" >&2
        echo "   • test  - 测试环境" >&2
        echo "   • uat   - 用户验收测试环境" >&2
        echo "   • prod  - 生产环境" >&2
        echo "" >&2
        echo "📝 示例：just build api test" >&2
        exit 1
    fi

# 验证服务参数
_validate-service SERVICE:
    #!/usr/bin/env bash
    if [[ ! "{{SERVICE}}" =~ ^(api|h5|admin)$ ]]; then
        echo "❌ 错误：无效的服务参数 '{{SERVICE}}'" >&2
        echo "💡 提示：服务参数必须是以下之一：" >&2
        echo "   • api   - Go 后端 API 服务" >&2
        echo "   • h5    - React H5 前端服务" >&2
        echo "   • admin - React 管理后台服务" >&2
        echo "" >&2
        echo "📝 示例：just service-tag api" >&2
        exit 1
    fi

# 检查工具是否已安装
_check-tool TOOL:
    #!/usr/bin/env bash
    if ! command -v "{{TOOL}}" &> /dev/null; then
        echo "❌ 错误：未找到工具 '{{TOOL}}'" >&2
        echo "💡 安装建议：" >&2
        case "{{TOOL}}" in
            docker)
                echo "   • macOS: brew install docker" >&2
                echo "   • Ubuntu: sudo apt-get install docker.io" >&2
                echo "   • 官方文档: https://docs.docker.com/get-docker/" >&2
                ;;
            git)
                echo "   • macOS: brew install git" >&2
                echo "   • Ubuntu: sudo apt-get install git" >&2
                echo "   • 官方文档: https://git-scm.com/downloads" >&2
                ;;
            jq)
                echo "   • macOS: brew install jq" >&2
                echo "   • Ubuntu: sudo apt-get install jq" >&2
                echo "   • 官方文档: https://stedolan.github.io/jq/download/" >&2
                ;;
            yarn)
                echo "   • npm: npm install -g yarn" >&2
                echo "   • macOS: brew install yarn" >&2
                echo "   • 官方文档: https://yarnpkg.com/getting-started/install" >&2
                ;;
            go)
                echo "   • macOS: brew install go" >&2
                echo "   • Ubuntu: sudo apt-get install golang-go" >&2
                echo "   • 官方文档: https://golang.org/doc/install" >&2
                ;;
            kubectl)
                echo "   • macOS: brew install kubectl" >&2
                echo "   • Ubuntu: sudo apt-get install kubectl" >&2
                echo "   • 官方文档: https://kubernetes.io/docs/tasks/tools/" >&2
                ;;
            helm)
                echo "   • macOS: brew install helm" >&2
                echo "   • Ubuntu: curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash" >&2
                echo "   • 官方文档: https://helm.sh/docs/intro/install/" >&2
                ;;
            *)
                echo "   • 请参考 {{TOOL}} 的官方文档进行安装" >&2
                ;;
        esac
        echo "" >&2
        exit 1
    fi

# ============================================================================
# 辅助命令
# ============================================================================

# 安装项目依赖
install:
    #!/usr/bin/env bash
    set -euo pipefail

    echo "🚀 开始安装项目依赖..."
    echo "======================================================================"

    # 检查必要工具是否已安装
    echo "🔍 检查必要工具..."
    just _check-tool yarn
    just _check-tool go
    just _check-tool docker
    just _check-tool git
    echo "✅ 所有必要工具已安装"

    echo ""
    echo "📦 安装前端依赖..."
    echo "----------------------------------------------------------------------"

    # 安装 H5 服务依赖
    if [[ -d "services/h5" ]]; then
        echo "🔄 安装 H5 服务依赖..."
        cd services/h5
        yarn install --frozen-lockfile
        echo "✅ H5 服务依赖安装完成"
        cd ../..
    else
        echo "⚠️  跳过 H5 服务（目录不存在）"
    fi

    # 安装 Admin 服务依赖
    if [[ -d "services/admin" ]]; then
        echo "🔄 安装 Admin 服务依赖..."
        cd services/admin
        yarn install --frozen-lockfile
        echo "✅ Admin 服务依赖安装完成"
        cd ../..
    else
        echo "⚠️  跳过 Admin 服务（目录不存在）"
    fi

    echo ""
    echo "📦 下载 Go 依赖..."
    echo "----------------------------------------------------------------------"

    # 下载 Go 依赖
    if [[ -d "services/api" ]]; then
        echo "🔄 下载 Go API 依赖..."
        cd services/api
        go mod download
        echo "✅ Go API 依赖下载完成"
        cd ../..
    else
        echo "⚠️  跳过 Go API（目录不存在）"
    fi

    echo ""
    echo "======================================================================"
    echo "🎉 所有项目依赖安装完成！"
    echo ""
    echo "📝 下一步："
    echo "   • 运行 'just build-all-local' 进行本地构建测试"
    echo "   • 运行 'just help' 查看所有可用命令"

# 清理构建产物
clean:
    #!/usr/bin/env bash
    set -euo pipefail
    
    echo "🧹 开始清理构建产物..."
    echo "======================================================================"
    
    # 定义要删除的目录
    dirs_to_clean=(
        "debug/bin"
        "services/h5/dist"
        "services/admin/dist"
        ".tags"
    )
    
    echo "📋 将要删除的目录："
    for dir in "${dirs_to_clean[@]}"; do
        if [[ -d "$dir" ]]; then
            echo "   ✓ $dir (存在，将被删除)"
        else
            echo "   - $dir (不存在，跳过)"
        fi
    done
    
    echo ""
    read -p "❓ 确认删除以上目录？(y/N): " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo "🗑️  开始删除..."
        
        for dir in "${dirs_to_clean[@]}"; do
            if [[ -d "$dir" ]]; then
                echo "   删除 $dir"
                rm -rf "$dir"
            fi
        done
        
        echo ""
        echo "✅ 清理完成！"
        echo ""
        echo "📊 清理统计："
        echo "   • 已删除 $(printf '%s\n' "${dirs_to_clean[@]}" | wc -l) 个目录"
        echo "   • 释放的磁盘空间可通过 'df -h' 查看"
    else
        echo "❌ 清理操作已取消"
        exit 1
    fi

# 检查 Helm Chart
@helm-lint ENV:
    echo "Helm lint 功能将在后续任务中实现"

# 渲染 Helm 模板
@helm-template ENV:
    echo "Helm template 功能将在后续任务中实现"

# 显示 Helm 升级差异
@helm-diff ENV:
    echo "Helm diff 功能将在后续任务中实现"
