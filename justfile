# Justfile - 项目管理命令配置
# 使用 just 命令运行器管理项目构建、部署和开发任务

# ============================================================================
# 变量定义
# ============================================================================

# 镜像仓库配置
api_repo := "yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api"
h5_repo := "yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-h5"
admin_repo := "yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-admin"

# 环境到 API URL 的映射
api_url_test := "https://book-api.inner.inspirai.store"
api_url_uat := "https://book-api.uat.inspirai.store"
api_url_prod := "https://book-api.prod.inspirai.store"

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
    echo "🚀 部署命令："
    echo "  just push SERVICE ENV         - 推送镜像到远程仓库"
    echo "  just push-all ENV             - 推送所有镜像"
    echo "  just deploy ENV               - 部署到 Kubernetes"
    echo "  just release ENV              - 一键发布（构建+推送+部署）"
    echo ""
    echo "🛠️  开发命令："
    echo "  just dev-api                  - 启动 API 开发服务器"
    echo "  just dev-h5                   - 启动 H5 开发服务器"
    echo "  just dev-admin                - 启动 Admin 开发服务器"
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
    echo "  just build api test           - 构建测试环境的 API 镜像"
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
@push SERVICE ENV:
    echo "镜像推送功能将在后续任务中实现"

# 推送所有镜像
@push-all ENV:
    echo "批量镜像推送功能将在后续任务中实现"

# 部署到 Kubernetes
@deploy ENV:
    echo "Kubernetes 部署功能将在后续任务中实现"

# 一键发布流程
@release ENV:
    echo "一键发布功能将在后续任务中实现"

# ============================================================================
# 开发命令（占位符，将在后续任务中实现）
# ============================================================================

# 启动 API 开发服务器
@dev-api:
    echo "API 开发服务器功能将在后续任务中实现"

# 启动 H5 开发服务器
@dev-h5:
    echo "H5 开发服务器功能将在后续任务中实现"

# 启动 Admin 开发服务器
@dev-admin:
    echo "Admin 开发服务器功能将在后续任务中实现"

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
