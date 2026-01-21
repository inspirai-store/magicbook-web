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
    echo "  just image-tag SERVICE ENV    - 生成镜像标签（基于内容 hash）"
    echo ""
    echo "🔐 Secret 管理："
    echo "  just secret-create ENV        - 创建环境 Secret (ENV: test/uat/prod)"
    echo "  just secret-valid ENV         - 验证 Secret 是否存在"
    echo "  just secret-show ENV          - 查看 Secret 详细内容"
    echo "  just secret-delete ENV        - 删除 Secret"
    echo "  just secret-wechat ENV ID SECRET - 快速更新微信小程序凭据"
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
    echo "  just config ENV               - 配置本地开发指向指定环境 API (local/test/uat/prod)"
    echo "  just config-show              - 显示当前本地开发配置"
    echo "  just dev-api                  - 启动 API 开发服务器（前台）"
    echo "  just dev-h5                   - 启动 H5 开发服务器（前台）"
    echo "  just dev-admin                - 启动 Admin 开发服务器（前台）"
    echo "  just dev-start                - 启动所有开发服务（后台）"
    echo "  just dev-stop                 - 停止所有开发服务"
    echo "  just dev-status               - 查看开发服务状态"
    echo "  just dev-logs SERVICE         - 查看服务日志 (api/h5/admin)"
    echo "  just up-local                 - 启动本地 Docker Compose 环境"
    echo "  just down-local               - 停止本地 Docker Compose 环境"
    echo ""
    echo "📱 App 小程序命令："
    echo "  just app-dev-weixin           - 启动微信小程序开发服务器"
    echo "  just app-dev-toutiao          - 启动抖音小程序开发服务器"
    echo "  just app-dev-h5               - 启动 App H5 开发服务器"
    echo "  just app-build-weixin         - 构建微信小程序"
    echo "  just app-build-toutiao        - 构建抖音小程序"
    echo "  just app-build-h5             - 构建 App H5"
    echo "  just app-test                 - 运行 App 测试"
    echo "  just app-test-coverage        - 运行 App 测试覆盖率"
    echo "  just app-build-npm            - 使用微信 CLI 构建 npm（需开启服务端口）"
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
    echo "  just config test              - 本地开发指向测试环境 API"
    echo "  just config local             - 恢复本地开发配置"
    echo "  just secret-create test       - 创建测试环境 Secret（交互式）"
    echo "  just secret-valid test        - 验证测试环境 Secret"
    echo "  just secret-wechat uat wxXXX secretXXX - 更新 UAT 微信凭据"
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

# 生成镜像标签（基于内容 hash，类似 Bazel content-addressable 方式）
# 格式: {ver}-{env}-{date}-{content_hash[:8]}
# 示例: 0.1.0-test-20260114-a6a0995c
image-tag SERVICE ENV:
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
        echo "📝 示例：just image-tag api test" >&2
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
        echo "📝 示例：just image-tag api test" >&2
        exit 1
    fi

    TAG=$(./scripts/get_image_tag.sh {{SERVICE}} {{ENV}})
    echo "📌 镜像标签: $TAG"
    echo ""
    echo "💡 标签格式说明："
    echo "   {ver}-{env}-{date}-{content_hash[:8]}"
    echo "   • ver: Git 版本号"
    echo "   • env: 环境标识"
    echo "   • date: 构建日期 (YYYYMMDD)"
    echo "   • content_hash: 服务目录内容 hash 的前 8 位"

# [废弃] 旧的递增版本号命令，保留用于兼容
# 新系统使用 image-tag 命令，基于内容 hash 生成标签
service-tag SERVICE:
    #!/usr/bin/env bash
    set -euo pipefail
    echo "⚠️  警告：service-tag 命令已废弃" >&2
    echo "💡 请使用新命令：just image-tag {{SERVICE}} <ENV>" >&2
    echo "" >&2
    echo "📝 新的标签格式：{ver}-{env}-{date}-{content_hash[:8]}" >&2
    echo "📝 示例：just image-tag api test" >&2
    exit 1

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

# 构建服务的 Docker 镜像（使用分层构建）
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
        echo "📝 示例：just build api test" >&2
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

    # 检查 jq 工具（用于缓存管理）
    if ! command -v jq &> /dev/null; then
        echo "⚠️  警告：未安装 jq，缓存功能将受限" >&2
        echo "💡 安装建议：brew install jq (macOS) 或 apt install jq (Linux)" >&2
    fi

    echo "🚀 开始分层构建 {{SERVICE}} 服务的 Docker 镜像 (环境: {{ENV}})..."

    # 使用分层构建脚本
    if IMAGE_TAG=$(./scripts/layered_build.sh {{SERVICE}} {{ENV}} 2>&1); then
        # 提取最终的镜像标签（最后一行）
        FINAL_TAG=$(echo "$IMAGE_TAG" | tail -1)

        echo ""
        echo "✅ 分层构建完成！"
        echo "📦 最终镜像: $FINAL_TAG"

        # 显示缓存使用统计
        if command -v jq >/dev/null 2>&1 && [ -f .layer-cache.json ]; then
            echo ""
            echo "💡 提示：使用 'just cache-status' 查看缓存状态"
            echo "💡 提示：使用 'just cache-clean {{SERVICE}}' 清理缓存"
        fi
    else
        echo "❌ 分层构建失败" >&2
        exit 1
    fi

# 强制重建服务的 Docker 镜像（不使用缓存）
build-force SERVICE ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    # 验证服务参数
    if [[ ! "{{SERVICE}}" =~ ^(api|h5|admin)$ ]]; then
        echo "❌ 错误：无效的服务参数 '{{SERVICE}}'" >&2
        echo "💡 提示：服务参数必须是以下之一：" >&2
        echo "   • api   - Go 后端 API 服务" >&2
        echo "   • h5    - React H5 前端服务" >&2
        echo "   • admin - React 管理后台服务" >&2
        exit 1
    fi

    # 验证环境参数
    if [[ ! "{{ENV}}" =~ ^(test|uat|prod)$ ]]; then
        echo "❌ 错误：无效的环境参数 '{{ENV}}'" >&2
        echo "💡 提示：环境参数必须是以下之一：" >&2
        echo "   • test  - 测试环境" >&2
        echo "   • uat   - 用户验收测试环境" >&2
        echo "   • prod  - 生产环境" >&2
        exit 1
    fi

    echo "🚀 开始强制重建 {{SERVICE}} 服务的 Docker 镜像 (环境: {{ENV}})..."
    echo "⚠️  注意：将忽略所有缓存，完整重建所有层级"

    # 使用分层构建脚本并强制重建
    if IMAGE_TAG=$(./scripts/layered_build.sh {{SERVICE}} {{ENV}} --force-rebuild 2>&1); then
        FINAL_TAG=$(echo "$IMAGE_TAG" | tail -1)
        echo ""
        echo "✅ 强制重建完成！"
        echo "📦 最终镜像: $FINAL_TAG"
    else
        echo "❌ 强制重建失败" >&2
        exit 1
    fi

# 传统构建方式（备用方案）
build-legacy SERVICE ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    # 验证服务参数
    if [[ ! "{{SERVICE}}" =~ ^(api|h5|admin)$ ]]; then
        echo "❌ 错误：无效的服务参数 '{{SERVICE}}'" >&2
        exit 1
    fi

    # 验证环境参数
    if [[ ! "{{ENV}}" =~ ^(test|uat|prod)$ ]]; then
        echo "❌ 错误：无效的环境参数 '{{ENV}}'" >&2
        exit 1
    fi

    echo "🔄 使用传统方式构建 {{SERVICE}} 服务 (环境: {{ENV}})..."
    echo "⚠️  注意：传统构建不使用分层缓存，构建时间较长"

    # 生成镜像标签（基于内容 hash）
    IMAGE_TAG=$(./scripts/get_image_tag.sh {{SERVICE}} {{ENV}})
    echo "📌 镜像标签: $IMAGE_TAG (基于内容 hash)"

    # 根据服务选择镜像仓库和构建参数
    case "{{SERVICE}}" in
        api)
            REPO="{{api_repo}}"
            BUILD_ARGS=""
            ;;
        h5)
            REPO="{{h5_repo}}"
            case "{{ENV}}" in
                test) API_URL="{{api_url_test}}" ;;
                uat) API_URL="{{api_url_uat}}" ;;
                prod) API_URL="{{api_url_prod}}" ;;
            esac
            BUILD_ARGS="--build-arg VITE_API_URL=$API_URL"
            echo "📡 API URL: $API_URL"
            ;;
        admin)
            REPO="{{admin_repo}}"
            # Admin 使用运行时域名推断 (book-admin.* → book-api.*)，无需构建时设置 VITE_API_URL
            BUILD_ARGS=""
            echo "📡 API URL: 运行时自动推断 (book-admin.* → book-api.*)"
            ;;
    esac

    # 构建完整镜像标签
    FULL_IMAGE_TAG="${REPO}:${IMAGE_TAG}"
    echo "🏷️  完整镜像标签: $FULL_IMAGE_TAG"

    # 启用 Docker BuildKit
    export DOCKER_BUILDKIT=1

    # 使用原始 Dockerfile 构建
    echo "🔨 开始传统方式构建..."
    if docker build \
        -f services/{{SERVICE}}/Dockerfile \
        $BUILD_ARGS \
        -t "$FULL_IMAGE_TAG" \
        .; then
        echo ""
        echo "✅ 传统构建完成！"
        echo "📦 镜像: $FULL_IMAGE_TAG"
        docker images "$REPO" | head -2 || true
    else
        echo "❌ 传统构建失败" >&2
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

            # 获取构建的镜像信息（基于内容 hash）
            TAG=$(./scripts/get_image_tag.sh "$service" "{{ENV}}")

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

            IMAGE_TAG="${REPO}:${TAG}"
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

    # 生成镜像标签（基于内容 hash）
    TAG=$(./scripts/get_image_tag.sh {{SERVICE}} {{ENV}})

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

    # 构建完整镜像标签
    IMAGE_TAG="${REPO}:${TAG}"

    echo "📌 推送信息："
    echo "   镜像标签: $TAG (基于内容 hash)"
    echo "   完整路径: $IMAGE_TAG"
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

            # 记录推送的镜像（基于内容 hash）
            TAG=$(./scripts/get_image_tag.sh "$service" "{{ENV}}")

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

            IMAGE_TAG="${REPO}:${TAG}"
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

    # 生成镜像标签（基于内容 hash，类似 Bazel content-addressable 方式）
    IMAGE_API_TAG=$(./scripts/get_image_tag.sh api {{ENV}})
    IMAGE_H5_TAG=$(./scripts/get_image_tag.sh h5 {{ENV}})
    IMAGE_ADMIN_TAG=$(./scripts/get_image_tag.sh admin {{ENV}})

    echo "📌 使用镜像标签（基于内容 hash）："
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

    # 生成镜像标签（基于内容 hash，类似 Bazel content-addressable 方式）
    IMAGE_API_TAG=$(./scripts/get_image_tag.sh api {{ENV}})
    IMAGE_H5_TAG=$(./scripts/get_image_tag.sh h5 {{ENV}})
    IMAGE_ADMIN_TAG=$(./scripts/get_image_tag.sh admin {{ENV}})

    echo "📌 使用镜像标签（基于内容 hash）："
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
# Secret 管理
# ============================================================================

# 创建环境 Secret
# 用法: just secret-create ENV
# 支持环境变量预设或交互式输入
secret-create ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    # 验证环境参数
    if [[ ! "{{ENV}}" =~ ^(test|uat|prod)$ ]]; then
        echo "❌ 错误：无效的环境参数 '{{ENV}}'" >&2
        echo "💡 提示：环境参数必须是以下之一：" >&2
        echo "   • test  - 测试环境" >&2
        echo "   • uat   - UAT 环境" >&2
        echo "   • prod  - 生产环境" >&2
        exit 1
    fi

    # 根据环境设置 context 和命名空间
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
    esac

    SECRET_NAME="magic-book"

    echo "🔐 创建 K8s Secret..."
    echo "======================================================================"
    echo "环境: {{ENV}}"
    echo "集群: $CONTEXT"
    echo "命名空间: $NAMESPACE"
    echo "Secret 名称: $SECRET_NAME"
    echo ""

    # 提示用户可以通过环境变量预设值
    echo "💡 提示：可通过环境变量预设值，避免交互输入"
    echo "   示例："
    echo "   MYSQL_DSN='...' JWT_SECRET='...' just secret-create {{ENV}}"
    echo ""

    # 读取或提示输入各项配置
    # MySQL DSN
    if [[ -z "${MYSQL_DSN:-}" ]]; then
        echo -n "MySQL DSN (例如 user:pass@tcp(host:3306)/db): "
        read -r MYSQL_DSN
    fi

    # Redis 密码
    if [[ -z "${REDIS_PASSWORD:-}" ]]; then
        echo -n "Redis 密码 (可为空): "
        read -r REDIS_PASSWORD
    fi

    # JWT Secret
    if [[ -z "${JWT_SECRET:-}" ]]; then
        echo -n "JWT Secret: "
        read -r JWT_SECRET
    fi

    # MinIO/OSS Access Key
    if [[ -z "${MINIO_ACCESS_KEY:-}" ]]; then
        echo -n "MinIO/OSS Access Key: "
        read -r MINIO_ACCESS_KEY
    fi

    # MinIO/OSS Secret Key
    if [[ -z "${MINIO_SECRET_KEY:-}" ]]; then
        echo -n "MinIO/OSS Secret Key: "
        read -r MINIO_SECRET_KEY
    fi

    # Gemini API Key（可选）
    if [[ -z "${GEMINI_API_KEY:-}" ]]; then
        echo -n "Gemini API Key (可选，直接回车跳过): "
        read -r GEMINI_API_KEY
    fi

    # WeChat Mini App ID（可选）
    if [[ -z "${WECHAT_MINI_APP_ID:-}" ]]; then
        echo -n "微信小程序 AppID (可选，直接回车跳过): "
        read -r WECHAT_MINI_APP_ID
    fi

    # WeChat Mini App Secret（可选）
    if [[ -z "${WECHAT_MINI_APP_SECRET:-}" ]]; then
        echo -n "微信小程序 AppSecret (可选，直接回车跳过): "
        read -r WECHAT_MINI_APP_SECRET
    fi

    echo ""
    echo "📝 正在创建 Secret..."

    # 构建 kubectl 命令（使用数组避免引号问题）
    CMD=(kubectl --context "$CONTEXT" -n "$NAMESPACE" create secret generic "$SECRET_NAME")
    CMD+=(--from-literal=mysql-dsn="$MYSQL_DSN")
    CMD+=(--from-literal=redis-password="$REDIS_PASSWORD")
    CMD+=(--from-literal=jwt-secret="$JWT_SECRET")
    CMD+=(--from-literal=minio-access-key="$MINIO_ACCESS_KEY")
    CMD+=(--from-literal=minio-secret-key="$MINIO_SECRET_KEY")

    # 可选项
    if [[ -n "$GEMINI_API_KEY" ]]; then
        CMD+=(--from-literal=gemini-api-key="$GEMINI_API_KEY")
    fi
    if [[ -n "$WECHAT_MINI_APP_ID" ]]; then
        CMD+=(--from-literal=wechat-mini-app-id="$WECHAT_MINI_APP_ID")
    fi
    if [[ -n "$WECHAT_MINI_APP_SECRET" ]]; then
        CMD+=(--from-literal=wechat-mini-app-secret="$WECHAT_MINI_APP_SECRET")
    fi

    CMD+=(--dry-run=client -o yaml)

    # 使用 kubectl apply 实现 upsert
    if "${CMD[@]}" | kubectl --context "$CONTEXT" apply -f -; then
        echo ""
        echo "✅ Secret 创建/更新成功！"
        echo ""
        echo "📊 Secret 状态："
        kubectl --context "$CONTEXT" -n "$NAMESPACE" get secret "$SECRET_NAME" -o wide
    else
        echo ""
        echo "❌ Secret 创建失败" >&2
        exit 1
    fi

# 验证 Secret 是否存在
secret-valid ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    # 验证环境参数
    if [[ ! "{{ENV}}" =~ ^(test|uat|prod)$ ]]; then
        echo "❌ 错误：无效的环境参数 '{{ENV}}'" >&2
        exit 1
    fi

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
    esac

    SECRET_NAME="magic-book"

    echo "🔍 验证 Secret..."
    echo "======================================================================"
    echo "环境: {{ENV}}"
    echo "集群: $CONTEXT"
    echo "命名空间: $NAMESPACE"
    echo ""

    if kubectl --context "$CONTEXT" -n "$NAMESPACE" get secret "$SECRET_NAME" &>/dev/null; then
        echo "✅ Secret '$SECRET_NAME' 存在"
        echo ""
        echo "📊 Secret 详情："
        kubectl --context "$CONTEXT" -n "$NAMESPACE" get secret "$SECRET_NAME" -o wide
        echo ""
        echo "📋 包含的 Key："
        kubectl --context "$CONTEXT" -n "$NAMESPACE" get secret "$SECRET_NAME" -o jsonpath='{.data}' | tr ',' '\n' | sed 's/[{}"]//g' | cut -d':' -f1 | sed 's/^/   • /'
    else
        echo "❌ Secret '$SECRET_NAME' 不存在" >&2
        echo ""
        echo "💡 创建 Secret: just secret-create {{ENV}}"
        exit 1
    fi

# 查看 Secret 详细内容（需要确认）
secret-show ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    # 验证环境参数
    if [[ ! "{{ENV}}" =~ ^(test|uat|prod)$ ]]; then
        echo "❌ 错误：无效的环境参数 '{{ENV}}'" >&2
        exit 1
    fi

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
    esac

    SECRET_NAME="magic-book"

    echo "⚠️  警告：即将显示敏感信息！"
    echo "======================================================================"
    echo "环境: {{ENV}}"
    echo "命名空间: $NAMESPACE"
    echo ""
    echo -n "确认显示 Secret 内容？(y/N): "
    read -r confirm

    if [[ "$confirm" != "y" && "$confirm" != "Y" ]]; then
        echo "已取消"
        exit 0
    fi

    echo ""
    echo "🔐 Secret 内容："
    echo "======================================================================"

    # 获取并解码所有 key（使用 jq 和 base64 解码）
    kubectl --context "$CONTEXT" -n "$NAMESPACE" get secret "$SECRET_NAME" -o json | \
        jq -r '.data | to_entries[] | "\(.key):\(.value)"' | while IFS=: read -r key value; do
            decoded=$(echo "$value" | base64 -d 2>/dev/null || echo "(解码失败)")
            # 对敏感字段进行部分遮盖
            case "$key" in
                *secret*|*password*|*key*)
                    if [[ ${#decoded} -gt 8 ]]; then
                        masked="${decoded:0:4}****${decoded: -4}"
                    else
                        masked="****"
                    fi
                    echo "$key: $masked"
                    ;;
                *)
                    echo "$key: $decoded"
                    ;;
            esac
        done

# 删除 Secret
secret-delete ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    # 验证环境参数
    if [[ ! "{{ENV}}" =~ ^(test|uat|prod)$ ]]; then
        echo "❌ 错误：无效的环境参数 '{{ENV}}'" >&2
        exit 1
    fi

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
    esac

    SECRET_NAME="magic-book"

    echo "⚠️  警告：即将删除 Secret！"
    echo "======================================================================"
    echo "环境: {{ENV}}"
    echo "命名空间: $NAMESPACE"
    echo "Secret: $SECRET_NAME"
    echo ""

    # 检查是否存在
    if ! kubectl --context "$CONTEXT" -n "$NAMESPACE" get secret "$SECRET_NAME" &>/dev/null; then
        echo "ℹ️  Secret '$SECRET_NAME' 不存在，无需删除"
        exit 0
    fi

    echo -n "确认删除？(y/N): "
    read -r confirm

    if [[ "$confirm" != "y" && "$confirm" != "Y" ]]; then
        echo "已取消"
        exit 0
    fi

    if kubectl --context "$CONTEXT" -n "$NAMESPACE" delete secret "$SECRET_NAME"; then
        echo ""
        echo "✅ Secret 已删除"
    else
        echo ""
        echo "❌ 删除失败" >&2
        exit 1
    fi

# 快速更新微信小程序凭据
# 用法: just secret-wechat ENV APP_ID APP_SECRET
secret-wechat ENV APP_ID APP_SECRET:
    #!/usr/bin/env bash
    set -euo pipefail

    # 验证环境参数
    if [[ ! "{{ENV}}" =~ ^(test|uat|prod)$ ]]; then
        echo "❌ 错误：无效的环境参数 '{{ENV}}'" >&2
        exit 1
    fi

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
    esac

    SECRET_NAME="magic-book"

    echo "🔐 更新微信小程序凭据..."
    echo "======================================================================"
    echo "环境: {{ENV}}"
    echo "AppID: {{APP_ID}}"
    echo ""

    # 检查 Secret 是否存在
    if ! kubectl --context "$CONTEXT" -n "$NAMESPACE" get secret "$SECRET_NAME" &>/dev/null; then
        echo "❌ Secret '$SECRET_NAME' 不存在" >&2
        echo "💡 请先创建完整 Secret: just secret-create {{ENV}}"
        exit 1
    fi

    # 使用 kubectl patch 更新单个字段
    APP_ID_B64=$(echo -n "{{APP_ID}}" | base64)
    APP_SECRET_B64=$(echo -n "{{APP_SECRET}}" | base64)

    kubectl --context "$CONTEXT" -n "$NAMESPACE" patch secret "$SECRET_NAME" \
        -p "{\"data\":{\"wechat-mini-app-id\":\"$APP_ID_B64\",\"wechat-mini-app-secret\":\"$APP_SECRET_B64\"}}"

    echo ""
    echo "✅ 微信凭据更新成功！"
    echo ""
    echo "💡 提示：需要重启 Pod 使配置生效"
    echo "   kubectl --context $CONTEXT -n $NAMESPACE rollout restart deployment magic-book-api"

# ============================================================================
# 开发命令
# ============================================================================

# 配置本地开发环境指向指定环境的 API
# 用法: just config ENV (ENV: local/test/uat/prod)
config ENV:
    #!/usr/bin/env bash
    set -euo pipefail

    # 验证环境参数
    if [[ ! "{{ENV}}" =~ ^(local|test|uat|prod)$ ]]; then
        echo "❌ 错误：无效的环境参数 '{{ENV}}'" >&2
        echo "💡 提示：环境参数必须是以下之一：" >&2
        echo "   • local - 本地开发（使用 localhost:8080）" >&2
        echo "   • test  - 测试环境" >&2
        echo "   • uat   - UAT 环境" >&2
        echo "   • prod  - 生产环境" >&2
        echo "" >&2
        echo "📝 示例：just config test" >&2
        exit 1
    fi

    echo "🔧 配置本地开发环境..."
    echo "======================================================================"

    # 根据环境设置 API URL
    case "{{ENV}}" in
        local)
            API_URL="http://localhost:8080"
            # 删除 .env.local 文件，使用默认配置
            rm -f services/admin/.env.local services/h5/.env.local
            echo "✅ 已重置为本地开发配置"
            echo "📡 API URL: $API_URL (默认值)"
            echo ""
            echo "💡 提示：已删除 .env.local 文件，将使用 config.ts 中的默认端口推断逻辑"
            exit 0
            ;;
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

    echo "📡 API URL: $API_URL"
    echo ""

    # 生成 admin .env.local 文件
    echo "📝 写入 services/admin/.env.local"
    echo "# 本地开发环境配置 - 由 just config {{ENV}} 生成" > services/admin/.env.local
    echo "# 生成时间: $(date '+%Y-%m-%d %H:%M:%S')" >> services/admin/.env.local
    echo "# 目标环境: {{ENV}}" >> services/admin/.env.local
    echo "" >> services/admin/.env.local
    echo "VITE_API_URL=$API_URL" >> services/admin/.env.local

    # 生成 h5 .env.local 文件
    echo "📝 写入 services/h5/.env.local"
    echo "# 本地开发环境配置 - 由 just config {{ENV}} 生成" > services/h5/.env.local
    echo "# 生成时间: $(date '+%Y-%m-%d %H:%M:%S')" >> services/h5/.env.local
    echo "# 目标环境: {{ENV}}" >> services/h5/.env.local
    echo "" >> services/h5/.env.local
    echo "VITE_API_URL=$API_URL" >> services/h5/.env.local

    echo ""
    echo "✅ 配置完成！"
    echo ""
    echo "🌐 当前配置："
    echo "   • Admin API: $API_URL"
    echo "   • H5 API:    $API_URL"
    echo ""
    echo "💡 提示："
    echo "   • 重启开发服务器使配置生效: just dev-admin / just dev-h5"
    echo "   • 恢复本地开发: just config local"
    echo "   • .env.local 文件已添加到 .gitignore"

# 显示当前配置
config-show:
    #!/usr/bin/env bash
    set -euo pipefail

    echo "🔍 当前本地开发配置："
    echo "======================================================================"

    # 检查 admin 配置
    echo ""
    echo "📦 Admin 配置 (services/admin/.env.local):"
    if [[ -f "services/admin/.env.local" ]]; then
        cat services/admin/.env.local
    else
        echo "   (未配置，使用默认端口推断: localhost:8080)"
    fi

    # 检查 h5 配置
    echo ""
    echo "📦 H5 配置 (services/h5/.env.local):"
    if [[ -f "services/h5/.env.local" ]]; then
        cat services/h5/.env.local
    else
        echo "   (未配置，使用默认端口推断: localhost:8080)"
    fi
    echo ""

# 数据库迁移（开发环境）
db-migrate:
    #!/usr/bin/env bash
    set -euo pipefail

    # 检查 go 工具
    if ! command -v go &> /dev/null; then
        echo "❌ 错误：未找到工具 'go'" >&2
        exit 1
    fi

    echo "🔄 执行数据库迁移..."

    # 设置开发环境变量
    export ENV="${ENV:-development}"
    export MYSQL_DSN="${MYSQL_DSN:-root:root123@tcp(127.0.0.1:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local}"
    export REDIS_ADDR="${REDIS_ADDR:-localhost:6379}"
    export REDIS_PASSWORD="${REDIS_PASSWORD:-}"
    export REDIS_DB="${REDIS_DB:-0}"

    cd services/api
    go run cmd/api/main.go -migrate
    echo "✅ 数据库迁移完成"

# 启动 API 开发服务器
dev-api:
    #!/usr/bin/env bash
    set -euo pipefail

    # 检查 go 工具
    if ! command -v go &> /dev/null; then
        echo "❌ 错误：未找到工具 'go'" >&2
        echo "💡 安装建议：" >&2
        echo "   • macOS: brew install go" >&2
        echo "   • Ubuntu: sudo apt-get install golang-go" >&2
        echo "   • 官方文档: https://golang.org/doc/install" >&2
        exit 1
    fi

    # 检查 API 服务目录是否存在
    if [[ ! -d "services/api" ]]; then
        echo "❌ 错误：未找到 API 服务目录 services/api" >&2
        exit 1
    fi

    # 检查主入口文件是否存在
    if [[ ! -f "services/api/cmd/api/main.go" ]]; then
        echo "❌ 错误：未找到 API 主入口文件 services/api/cmd/api/main.go" >&2
        exit 1
    fi

    echo "🚀 启动 Go API 开发服务器..."
    echo "======================================================================"

    # 设置开发环境变量（可以被外部环境变量覆盖）
    # 注：默认值参考 CLAUDE.md 中的本地中间件配置
    export ENV="${ENV:-development}"
    export PORT="${PORT:-8080}"
    export MYSQL_DSN="${MYSQL_DSN:-root:root123@tcp(127.0.0.1:3306)/magicbook?charset=utf8mb4&parseTime=True&loc=Local}"
    export REDIS_ADDR="${REDIS_ADDR:-localhost:6379}"
    export REDIS_PASSWORD="${REDIS_PASSWORD:-}"
    export REDIS_DB="${REDIS_DB:-0}"
    export JWT_SECRET="${JWT_SECRET:-dev-secret-key-change-in-production}"
    export MINIO_ENDPOINT="${MINIO_ENDPOINT:-localhost:9000}"
    export MINIO_ACCESS_KEY="${MINIO_ACCESS_KEY:-minioadmin}"
    export MINIO_SECRET_KEY="${MINIO_SECRET_KEY:-minioadmin123}"
    export MINIO_USE_SSL="${MINIO_USE_SSL:-false}"
    export MINIO_BUCKET="${MINIO_BUCKET:-magicbook}"

    echo "📦 开发环境配置："
    echo "   环境: $ENV"
    echo "   端口: $PORT"
    echo "   MySQL: ${MYSQL_DSN%%\?*}?..."  # 只显示主机部分，隐藏参数
    echo "   Redis: $REDIS_ADDR (db=$REDIS_DB)"
    echo "   MinIO: $MINIO_ENDPOINT"
    echo ""
    echo "🌐 服务访问地址："
    echo "   • API 服务: http://localhost:$PORT"
    echo "   • API 文档: http://localhost:$PORT/swagger/index.html (如果启用)"
    echo "   • 健康检查: http://localhost:$PORT/health"
    echo ""
    echo "💡 提示："
    echo "   • 使用 Ctrl+C 停止服务器"
    echo "   • 修改代码后需要手动重启（或使用 air 等热重载工具）"
    echo "   • 确保 MySQL、Redis、MinIO 等依赖服务已启动"
    echo "   • 可以使用 'just up-local' 启动本地依赖服务"
    echo ""
    echo "======================================================================"
    echo "🔥 正在启动服务器..."
    echo ""

    # 进入 API 目录并启动开发服务器
    cd services/api

    # 下载依赖（如果需要）
    echo "📦 检查 Go 模块依赖..."
    go mod download

    # 开发环境自动执行数据库迁移
    echo "🔄 执行数据库迁移..."
    go run cmd/api/main.go -migrate

    # 启动开发服务器
    exec go run cmd/api/main.go

# 启动 H5 开发服务器
dev-h5:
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

    # 检查 H5 服务目录是否存在
    if [[ ! -d "services/h5" ]]; then
        echo "❌ 错误：未找到 H5 服务目录 services/h5" >&2
        exit 1
    fi

    # 检查 package.json 是否存在
    if [[ ! -f "services/h5/package.json" ]]; then
        echo "❌ 错误：未找到 H5 服务的 package.json 文件" >&2
        exit 1
    fi

    echo "🚀 启动 H5 前端开发服务器..."
    echo "======================================================================"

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

    # 设置开发环境变量（可以被外部环境变量覆盖）
    export VITE_API_URL="${VITE_API_URL:-http://localhost:8080}"

    echo ""
    echo "📦 开发环境配置："
    echo "   API URL: $VITE_API_URL"
    echo "   工作目录: services/h5/"
    echo ""
    echo "🌐 服务访问地址："
    echo "   • H5 前端: http://localhost:5173 (默认 Vite 端口)"
    echo "   • 网络访问: http://[你的IP]:5173 (局域网访问)"
    echo ""
    echo "💡 提示："
    echo "   • 使用 Ctrl+C 停止开发服务器"
    echo "   • 支持热重载，修改代码后自动刷新"
    echo "   • 确保 API 服务已启动在 $VITE_API_URL"
    echo "   • 可以使用 'just dev-api' 启动 API 服务"
    echo ""
    echo "======================================================================"
    echo "🔥 正在启动 H5 开发服务器..."
    echo ""

    # 启动开发服务器
    exec yarn dev

# 启动 Admin 开发服务器
dev-admin:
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

    # 检查 Admin 服务目录是否存在
    if [[ ! -d "services/admin" ]]; then
        echo "❌ 错误：未找到 Admin 服务目录 services/admin" >&2
        exit 1
    fi

    # 检查 package.json 是否存在
    if [[ ! -f "services/admin/package.json" ]]; then
        echo "❌ 错误：未找到 Admin 服务的 package.json 文件" >&2
        exit 1
    fi

    echo "🚀 启动 Admin 后台开发服务器..."
    echo "======================================================================"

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

    # 设置开发环境变量（可以被外部环境变量覆盖）
    export VITE_API_URL="${VITE_API_URL:-http://localhost:8080}"

    echo ""
    echo "📦 开发环境配置："
    echo "   API URL: $VITE_API_URL"
    echo "   工作目录: services/admin/"
    echo ""
    echo "🌐 服务访问地址："
    echo "   • Admin 后台: http://localhost:5174 (默认端口，如果 5173 被占用)"
    echo "   • 网络访问: http://[你的IP]:5174 (局域网访问)"
    echo ""
    echo "💡 提示："
    echo "   • 使用 Ctrl+C 停止开发服务器"
    echo "   • 支持热重载，修改代码后自动刷新"
    echo "   • 确保 API 服务已启动在 $VITE_API_URL"
    echo "   • 可以使用 'just dev-api' 启动 API 服务"
    echo "   • 如果端口冲突，Vite 会自动选择下一个可用端口"
    echo ""
    echo "======================================================================"
    echo "🔥 正在启动 Admin 开发服务器..."
    echo ""

    # 启动开发服务器
    exec yarn dev

# 启动所有开发服务（后台运行）
@dev-start:
    ./scripts/dev_start.sh

# 停止所有开发服务
@dev-stop:
    ./scripts/dev_stop.sh

# 查看开发服务状态
@dev-status:
    ./scripts/dev_status.sh

# 查看开发服务日志
@dev-logs SERVICE *ARGS:
    ./scripts/dev_logs.sh "{{SERVICE}}" {{ARGS}}

# 启动本地 Docker Compose 环境
up-local *ARGS:
    #!/usr/bin/env bash
    set -euo pipefail
    
    # 检查 docker 工具
    if ! command -v docker &> /dev/null; then
        echo "❌ 错误：未找到工具 'docker'" >&2
        echo "💡 安装建议：" >&2
        echo "   • macOS: brew install docker" >&2
        echo "   • Ubuntu: sudo apt-get install docker.io" >&2
        echo "   • 官方文档: https://docs.docker.com/get-docker/" >&2
        exit 1
    fi
    
    # 检查 docker compose 是否可用
    if ! docker compose version &> /dev/null; then
        echo "❌ 错误：Docker Compose 不可用" >&2
        echo "💡 提示：请确保 Docker Desktop 已启动或安装了 docker-compose-plugin" >&2
        exit 1
    fi
    
    # 检查 docker-compose.yml 文件是否存在
    if [[ ! -f "deployments/local/docker-compose.yml" ]]; then
        echo "❌ 错误：未找到 Docker Compose 配置文件 deployments/local/docker-compose.yml" >&2
        exit 1
    fi
    
    echo "🚀 启动本地 Docker Compose 环境..."
    echo "======================================================================"
    
    # 解析参数
    REBUILD=false
    DETACH=true
    EXTRA_ARGS=()
    
    for arg in {{ARGS}}; do
        case "$arg" in
            --rebuild|--build)
                REBUILD=true
                ;;
            --no-detach|-f|--foreground)
                DETACH=false
                ;;
            *)
                EXTRA_ARGS+=("$arg")
                ;;
        esac
    done
    
    echo "📦 启动配置："
    echo "   配置文件: deployments/local/docker-compose.yml"
    echo "   重新构建: $([ "$REBUILD" = true ] && echo "是" || echo "否")"
    echo "   后台运行: $([ "$DETACH" = true ] && echo "是" || echo "否")"
    echo ""
    
    # 创建必要的目录
    echo "📁 创建数据目录..."
    mkdir -p debug/volumes/mysql
    mkdir -p debug/volumes/redis
    mkdir -p debug/volumes/minio
    mkdir -p debug/log
    echo "✅ 数据目录创建完成"
    
    # 构建 Docker Compose 命令
    COMPOSE_CMD=(docker compose -f deployments/local/docker-compose.yml)
    
    # 如果需要重新构建
    if [ "$REBUILD" = true ]; then
        echo ""
        echo "🔨 重新构建镜像..."
        "${COMPOSE_CMD[@]}" build
    fi
    
    # 启动服务
    echo ""
    echo "🔥 启动服务..."
    UP_CMD=("${COMPOSE_CMD[@]}" up)
    
    if [ "$DETACH" = true ]; then
        UP_CMD+=(-d)
    fi
    
    # 添加额外参数
    UP_CMD+=("${EXTRA_ARGS[@]}")
    
    if "${UP_CMD[@]}"; then
        echo ""
        echo "✅ Docker Compose 环境启动成功！"
        
        if [ "$DETACH" = true ]; then
            echo ""
            echo "🔍 检查服务状态..."
            sleep 3  # 等待服务启动
            "${COMPOSE_CMD[@]}" ps
            
            echo ""
            echo "🌐 服务访问地址："
            echo "   • MySQL:    localhost:3306 (root/password)"
            echo "   • Redis:    localhost:6379 (密码: redispass)"
            echo "   • MinIO:    http://localhost:9000 (minio/minio123)"
            echo "   • MinIO UI: http://localhost:9001 (minio/minio123)"
            echo ""
            echo "💡 提示："
            echo "   • 使用 'just down-local' 停止环境"
            echo "   • 使用 'docker compose -f deployments/local/docker-compose.yml logs -f' 查看日志"
            echo "   • 使用 'docker compose -f deployments/local/docker-compose.yml ps' 查看状态"
            echo "   • 数据持久化在 debug/volumes/ 目录"
            echo ""
            echo "🚀 现在可以启动开发服务器："
            echo "   • just dev-api    - 启动 API 服务"
            echo "   • just dev-h5     - 启动 H5 前端"
            echo "   • just dev-admin  - 启动 Admin 后台"
        fi
    else
        echo "❌ Docker Compose 环境启动失败" >&2
        exit 1
    fi

# 停止本地 Docker Compose 环境
down-local *ARGS:
    #!/usr/bin/env bash
    set -euo pipefail
    
    # 检查 docker 工具
    if ! command -v docker &> /dev/null; then
        echo "❌ 错误：未找到工具 'docker'" >&2
        exit 1
    fi
    
    # 检查 docker compose 是否可用
    if ! docker compose version &> /dev/null; then
        echo "❌ 错误：Docker Compose 不可用" >&2
        exit 1
    fi
    
    # 检查 docker-compose.yml 文件是否存在
    if [[ ! -f "deployments/local/docker-compose.yml" ]]; then
        echo "❌ 错误：未找到 Docker Compose 配置文件 deployments/local/docker-compose.yml" >&2
        exit 1
    fi
    
    echo "🛑 停止本地 Docker Compose 环境..."
    echo "======================================================================"
    
    # 解析参数
    REMOVE_VOLUMES=false
    REMOVE_IMAGES=false
    EXTRA_ARGS=()
    
    for arg in {{ARGS}}; do
        case "$arg" in
            --volumes|-v)
                REMOVE_VOLUMES=true
                ;;
            --rmi|--remove-images)
                REMOVE_IMAGES=true
                ;;
            *)
                EXTRA_ARGS+=("$arg")
                ;;
        esac
    done
    
    echo "📦 停止配置："
    echo "   配置文件: deployments/local/docker-compose.yml"
    echo "   删除数据卷: $([ "$REMOVE_VOLUMES" = true ] && echo "是" || echo "否")"
    echo "   删除镜像: $([ "$REMOVE_IMAGES" = true ] && echo "是" || echo "否")"
    echo ""
    
    # 构建 Docker Compose 命令
    COMPOSE_CMD=(docker compose -f deployments/local/docker-compose.yml)
    
    # 显示当前状态
    echo "📊 当前服务状态："
    "${COMPOSE_CMD[@]}" ps || true
    
    # 停止服务
    echo ""
    echo "🔥 停止服务..."
    DOWN_CMD=("${COMPOSE_CMD[@]}" down)
    
    if [ "$REMOVE_VOLUMES" = true ]; then
        DOWN_CMD+=(-v)
        echo "⚠️  注意：将删除所有数据卷，数据将丢失！"
    fi
    
    if [ "$REMOVE_IMAGES" = true ]; then
        DOWN_CMD+=(--rmi all)
    fi
    
    # 添加额外参数
    DOWN_CMD+=("${EXTRA_ARGS[@]}")
    
    if "${DOWN_CMD[@]}"; then
        echo ""
        echo "✅ Docker Compose 环境停止成功！"
        
        if [ "$REMOVE_VOLUMES" = false ]; then
            echo ""
            echo "💾 数据持久化："
            echo "   • MySQL 数据: debug/volumes/mysql/"
            echo "   • Redis 数据: debug/volumes/redis/"
            echo "   • MinIO 数据: debug/volumes/minio/"
            echo ""
            echo "💡 提示："
            echo "   • 数据已保留，下次启动时会恢复"
            echo "   • 使用 'just down-local --volumes' 可以删除所有数据"
        else
            echo ""
            echo "🗑️  所有数据卷已删除"
        fi
        
        echo ""
        echo "🔄 重新启动："
        echo "   • just up-local           - 启动环境"
        echo "   • just up-local --rebuild - 重新构建并启动"
    else
        echo "❌ Docker Compose 环境停止失败" >&2
        exit 1
    fi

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
        echo "📝 示例：just image-tag api test" >&2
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

# 查看层级缓存状态
@cache-status:
    ./scripts/cache_status.sh

# 清理层级缓存
@cache-clean SERVICE:
    #!/usr/bin/env bash
    set -euo pipefail

    if [[ ! "{{SERVICE}}" =~ ^(api|h5|admin)$ ]] && [ "{{SERVICE}}" != "all" ]; then
        echo "❌ 错误：无效的服务参数 '{{SERVICE}}'" >&2
        echo "💡 提示：服务参数必须是以下之一：api, h5, admin, all" >&2
        exit 1
    fi

    ./scripts/cache_clean.sh {{SERVICE}}

# 清理所有层级缓存
@cache-clean-all:
    ./scripts/cache_clean.sh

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

# ============================================================================
# App 小程序开发命令
# ============================================================================

# 启动 App 小程序开发服务器（微信小程序）
app-dev-weixin:
    #!/usr/bin/env bash
    set -euo pipefail

    # 检查 yarn 工具
    if ! command -v yarn &> /dev/null; then
        echo "❌ 错误：未找到工具 'yarn'" >&2
        echo "💡 安装建议：" >&2
        echo "   • npm: npm install -g yarn" >&2
        echo "   • macOS: brew install yarn" >&2
        exit 1
    fi

    # 检查 app 目录是否存在
    if [[ ! -d "app" ]]; then
        echo "❌ 错误：未找到 app 目录" >&2
        exit 1
    fi

    echo "🚀 启动 uni-app 微信小程序开发服务器..."
    echo "======================================================================"
    echo ""
    echo "💡 提示："
    echo "   • 请使用微信开发者工具打开 app/dist/dev/mp-weixin 目录"
    echo "   • 使用 Ctrl+C 停止开发服务器"
    echo "   • 修改代码后会自动重新编译"
    echo ""
    echo "======================================================================"
    echo ""

    # 进入 app 目录并启动开发服务器
    cd app
    
    # 安装依赖（如果需要）
    if [[ ! -d "node_modules" ]]; then
        echo "📦 安装依赖..."
        yarn install
    fi
    
    # 启动微信小程序开发服务器
    exec yarn dev:mp-weixin

# 启动 App 小程序开发服务器（抖音小程序）
app-dev-toutiao:
    #!/usr/bin/env bash
    set -euo pipefail

    if ! command -v yarn &> /dev/null; then
        echo "❌ 错误：未找到工具 'yarn'" >&2
        exit 1
    fi

    if [[ ! -d "app" ]]; then
        echo "❌ 错误：未找到 app 目录" >&2
        exit 1
    fi

    echo "🚀 启动 uni-app 抖音小程序开发服务器..."
    echo "======================================================================"
    echo ""
    echo "💡 提示："
    echo "   • 请使用抖音开发者工具打开 app/dist/dev/mp-toutiao 目录"
    echo "   • 使用 Ctrl+C 停止开发服务器"
    echo ""
    echo "======================================================================"
    echo ""

    cd app
    
    if [[ ! -d "node_modules" ]]; then
        echo "📦 安装依赖..."
        yarn install
    fi
    
    exec yarn dev:mp-toutiao

# 启动 App H5 开发服务器
app-dev-h5:
    #!/usr/bin/env bash
    set -euo pipefail

    if ! command -v yarn &> /dev/null; then
        echo "❌ 错误：未找到工具 'yarn'" >&2
        exit 1
    fi

    if [[ ! -d "app" ]]; then
        echo "❌ 错误：未找到 app 目录" >&2
        exit 1
    fi

    echo "🚀 启动 uni-app H5 开发服务器..."
    echo "======================================================================"
    echo ""
    echo "🌐 服务访问地址："
    echo "   • H5 应用: http://localhost:3002"
    echo ""
    echo "💡 提示："
    echo "   • 使用 Ctrl+C 停止开发服务器"
    echo "   • 修改代码后会自动热重载"
    echo ""
    echo "======================================================================"
    echo ""

    cd app
    
    if [[ ! -d "node_modules" ]]; then
        echo "📦 安装依赖..."
        yarn install
    fi
    
    exec yarn dev:h5

# 构建 App 小程序（微信）
app-build-weixin:
    #!/usr/bin/env bash
    set -euo pipefail

    if ! command -v yarn &> /dev/null; then
        echo "❌ 错误：未找到工具 'yarn'" >&2
        exit 1
    fi

    if [[ ! -d "app" ]]; then
        echo "❌ 错误：未找到 app 目录" >&2
        exit 1
    fi

    echo "🔨 构建 uni-app 微信小程序..."
    echo "======================================================================"

    cd app
    
    if [[ ! -d "node_modules" ]]; then
        echo "📦 安装依赖..."
        yarn install
    fi
    
    if yarn build:mp-weixin; then
        echo ""
        echo "✅ 微信小程序构建成功！"
        echo "📍 构建产物路径: app/dist/build/mp-weixin/"
        
        if [[ -d "dist/build/mp-weixin" ]]; then
            echo "📊 构建产物大小:"
            du -sh dist/build/mp-weixin/
        fi
    else
        echo "❌ 微信小程序构建失败" >&2
        exit 1
    fi

# 构建 App 小程序（抖音）
app-build-toutiao:
    #!/usr/bin/env bash
    set -euo pipefail

    if ! command -v yarn &> /dev/null; then
        echo "❌ 错误：未找到工具 'yarn'" >&2
        exit 1
    fi

    if [[ ! -d "app" ]]; then
        echo "❌ 错误：未找到 app 目录" >&2
        exit 1
    fi

    echo "🔨 构建 uni-app 抖音小程序..."
    echo "======================================================================"

    cd app
    
    if [[ ! -d "node_modules" ]]; then
        echo "📦 安装依赖..."
        yarn install
    fi
    
    if yarn build:mp-toutiao; then
        echo ""
        echo "✅ 抖音小程序构建成功！"
        echo "📍 构建产物路径: app/dist/build/mp-toutiao/"
        
        if [[ -d "dist/build/mp-toutiao" ]]; then
            echo "📊 构建产物大小:"
            du -sh dist/build/mp-toutiao/
        fi
    else
        echo "❌ 抖音小程序构建失败" >&2
        exit 1
    fi

# 构建 App H5
app-build-h5:
    #!/usr/bin/env bash
    set -euo pipefail

    if ! command -v yarn &> /dev/null; then
        echo "❌ 错误：未找到工具 'yarn'" >&2
        exit 1
    fi

    if [[ ! -d "app" ]]; then
        echo "❌ 错误：未找到 app 目录" >&2
        exit 1
    fi

    echo "🔨 构建 uni-app H5..."
    echo "======================================================================"

    cd app
    
    if [[ ! -d "node_modules" ]]; then
        echo "📦 安装依赖..."
        yarn install
    fi
    
    if yarn build:h5; then
        echo ""
        echo "✅ H5 构建成功！"
        echo "📍 构建产物路径: app/dist/build/h5/"
        
        if [[ -d "dist/build/h5" ]]; then
            echo "📊 构建产物大小:"
            du -sh dist/build/h5/
        fi
    else
        echo "❌ H5 构建失败" >&2
        exit 1
    fi

# ============================================================================
# Go API 测试命令
# ============================================================================

# 运行 Go API 测试
api-test *ARGS:
    #!/usr/bin/env bash
    set -euo pipefail

    if ! command -v go &> /dev/null; then
        echo "❌ 错误：未找到工具 'go'" >&2
        exit 1
    fi

    if [[ ! -d "services/api" ]]; then
        echo "❌ 错误：未找到 API 服务目录 services/api" >&2
        exit 1
    fi

    echo "🧪 运行 Go API 测试..."
    echo "======================================================================"

    cd services/api
    go test ./... {{ARGS}}

# 运行 Go API 测试（verbose 模式）
api-test-v:
    just api-test -v

# 运行 Go API 测试覆盖率
api-test-coverage:
    #!/usr/bin/env bash
    set -euo pipefail

    if ! command -v go &> /dev/null; then
        echo "❌ 错误：未找到工具 'go'" >&2
        exit 1
    fi

    if [[ ! -d "services/api" ]]; then
        echo "❌ 错误：未找到 API 服务目录 services/api" >&2
        exit 1
    fi

    echo "📊 运行 Go API 测试覆盖率..."
    echo "======================================================================"

    cd services/api

    # 创建覆盖率输出目录
    mkdir -p ../../debug/coverage

    # 运行测试并生成覆盖率报告
    go test ./... -coverprofile=../../debug/coverage/coverage.out -covermode=atomic

    # 生成 HTML 报告
    go tool cover -html=../../debug/coverage/coverage.out -o ../../debug/coverage/coverage.html

    echo ""
    echo "✅ 覆盖率报告已生成！"
    echo "📍 报告路径: debug/coverage/coverage.html"
    echo ""
    echo "📊 覆盖率摘要:"
    go tool cover -func=../../debug/coverage/coverage.out | tail -1

# 运行指定包的测试
api-test-pkg PKG *ARGS:
    #!/usr/bin/env bash
    set -euo pipefail

    if ! command -v go &> /dev/null; then
        echo "❌ 错误：未找到工具 'go'" >&2
        exit 1
    fi

    echo "🧪 运行 Go API 包测试: {{PKG}}..."
    echo "======================================================================"

    cd services/api
    go test ./internal/{{PKG}}/... -v {{ARGS}}

# 运行 App 测试
app-test:
    #!/usr/bin/env bash
    set -euo pipefail

    if ! command -v yarn &> /dev/null; then
        echo "❌ 错误：未找到工具 'yarn'" >&2
        exit 1
    fi

    if [[ ! -d "app" ]]; then
        echo "❌ 错误：未找到 app 目录" >&2
        exit 1
    fi

    echo "🧪 运行 uni-app 测试..."
    echo "======================================================================"

    cd app
    
    if [[ ! -d "node_modules" ]]; then
        echo "📦 安装依赖..."
        yarn install
    fi
    
    # 运行测试
    exec yarn test

# 运行 App 测试覆盖率
app-test-coverage:
    #!/usr/bin/env bash
    set -euo pipefail

    if ! command -v yarn &> /dev/null; then
        echo "❌ 错误：未找到工具 'yarn'" >&2
        exit 1
    fi

    if [[ ! -d "app" ]]; then
        echo "❌ 错误：未找到 app 目录" >&2
        exit 1
    fi

    echo "📊 运行 uni-app 测试覆盖率..."
    echo "======================================================================"

    cd app
    
    if [[ ! -d "node_modules" ]]; then
        echo "📦 安装依赖..."
        yarn install
    fi
    
    # 运行测试覆盖率
    exec yarn test:coverage

# 使用微信开发者工具 CLI 构建 npm
app-build-npm:
    #!/usr/bin/env bash
    set -euo pipefail

    WECHAT_CLI="/Applications/wechatwebdevtools.app/Contents/MacOS/cli"
    APP_DIR="$(pwd)/app"

    if [[ ! -f "$WECHAT_CLI" ]]; then
        echo "❌ 错误：未找到微信开发者工具" >&2
        echo "请安装微信开发者工具：https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html" >&2
        exit 1
    fi

    if [[ ! -d "app" ]]; then
        echo "❌ 错误：未找到 app 目录" >&2
        exit 1
    fi

    echo "📦 使用微信开发者工具 CLI 构建 npm..."
    echo "======================================================================"
    echo "⚠️  请确保已在微信开发者工具中开启服务端口："
    echo "   设置 → 安全设置 → 开启服务端口"
    echo ""

    if "$WECHAT_CLI" build-npm --project "$APP_DIR"; then
        echo ""
        echo "✅ npm 构建成功！"
        echo "📍 构建产物路径: app/miniprogram_npm/"
    else
        echo "❌ npm 构建失败" >&2
        echo "请检查：" >&2
        echo "  1. 微信开发者工具是否已开启服务端口" >&2
        echo "  2. app 目录是否有有效的 package.json" >&2
        exit 1
    fi
