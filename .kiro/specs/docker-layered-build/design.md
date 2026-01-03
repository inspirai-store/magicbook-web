# 设计文档：Docker 镜像库叠加构建优化

## 概述

本设计文档描述了如何在保持现有服务版本号机制的前提下，实施 Docker 镜像库叠加策略。该方案通过多层镜像缓存和智能缓存失效机制，将构建时间减少 60-80%，同时确保与现有系统的完全兼容性。

## 架构

### 整体架构

系统采用四层镜像架构，每层都有独立的缓存策略：

```
┌─────────────────────────────────────────┐
│          最终镜像标签                      │
│  {git-version}-{env}-{service-tag}       │
└──────────────┬──────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│          运行时层                         │
│  - Alpine 基础镜像                        │
│  - 应用二进制文件                         │
│  - 运行时配置                             │
└──────────────┬──────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│          构建层                           │
│  - 应用源代码编译                         │
│  - 静态资源处理                           │
│  - 构建产物生成                           │
└──────────────┬──────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│          依赖层                           │
│  - Go modules / npm packages            │
│  - 第三方依赖库                           │
│  - 依赖缓存                               │
└──────────────┬──────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│          基础层                           │
│  - 系统运行时                             │
│  - 构建工具                               │
│  - 系统依赖                               │
└─────────────────────────────────────────┘
```

### 版本号双轨制设计

系统采用双轨制版本号管理：

1. **服务版本号**（保持不变）：
   - 格式：`{git-version}-{env}-{service-tag}`
   - 管理：现有的 `service_hash.sh` 和 `update_service_tag.sh`
   - 用途：最终镜像标签和部署标识

2. **层级版本号**（新增）：
   - 格式：`{layer-type}-{content-hash}`
   - 管理：新的 `layer_hash.sh` 脚本
   - 用途：中间层缓存标识

## 组件和接口

### 1. 层级 Hash 计算脚本

#### scripts/layer_hash.sh

**功能：** 计算不同层级的内容 hash

**接口：**
```bash
./scripts/layer_hash.sh SERVICE LAYER_TYPE
# 输出：layer_hash
```

**支持的层级类型：**
- `base`：基础层（Dockerfile 基础部分）
- `deps`：依赖层（go.mod/package.json）
- `build`：构建层（应用源代码）

**实现逻辑：**
```bash
case "$LAYER_TYPE" in
    base)
        # 计算 Dockerfile 中基础层相关内容的 hash
        hash=$(cat services/$SERVICE/Dockerfile | \
               sed -n '1,/# === DEPS LAYER ===/p' | \
               git hash-object --stdin)
        ;;
    deps)
        # 计算依赖文件的 hash
        if [[ "$SERVICE" == "api" ]]; then
            hash=$(cat services/api/go.mod services/api/go.sum | \
                   git hash-object --stdin)
        else
            hash=$(cat services/$SERVICE/package.json services/$SERVICE/yarn.lock | \
                   git hash-object --stdin)
        fi
        ;;
    build)
        # 复用现有的 service_hash.sh 逻辑
        hash=$(./scripts/service_hash.sh $SERVICE)
        ;;
esac
```

### 2. 分层构建管理脚本

#### scripts/layered_build.sh

**功能：** 管理分层构建流程

**接口：**
```bash
./scripts/layered_build.sh SERVICE ENV [--force-rebuild]
# 输出：最终镜像标签
```

**实现流程：**
1. 检查各层级缓存是否可用
2. 构建缺失的层级
3. 组装最终镜像
4. 更新缓存记录

### 3. 改进的 Dockerfile 结构

#### Go API 服务 Dockerfile

```dockerfile
# ========= 基础层 =========
FROM yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/common/golang:1.23-alpine AS base
RUN apk add --no-cache git ca-certificates tzdata
WORKDIR /build

# ========= 依赖层 =========
FROM base AS deps
COPY services/api/go.mod services/api/go.sum ./
RUN go mod download

# ========= 构建层 =========
FROM deps AS builder
COPY services/api/ ./
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build \
    -ldflags="-s -w" \
    -o /build/api \
    ./cmd/api

# ========= 运行时层 =========
FROM yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/common/alpine:3.19 AS runtime
RUN apk add --no-cache ca-certificates tzdata
ENV TZ=Asia/Shanghai
RUN adduser -D -g '' appuser
WORKDIR /app
COPY --from=builder /build/api /app/api
USER appuser
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:8080/health || exit 1
CMD ["/app/api"]
```

#### 前端服务 Dockerfile

```dockerfile
# ========= 基础层 =========
FROM node:18-alpine AS base
RUN apk add --no-cache git
WORKDIR /build

# ========= 依赖层 =========
FROM base AS deps
COPY services/h5/package.json services/h5/yarn.lock ./
RUN yarn install --frozen-lockfile --production=false

# ========= 构建层 =========
FROM deps AS builder
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL
COPY services/h5/ ./
RUN yarn build

# ========= 运行时层 =========
FROM nginx:alpine AS runtime
COPY --from=builder /build/dist /usr/share/nginx/html
COPY services/h5/nginx.conf /etc/nginx/nginx.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

### 4. 缓存管理数据结构

#### .layer-cache.json

存储层级缓存信息：

```json
{
  "api": {
    "base": {
      "hash": "abc123...",
      "tag": "yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api:base-abc123",
      "created": "2024-01-15T10:30:00Z"
    },
    "deps": {
      "hash": "def456...",
      "tag": "yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api:deps-def456",
      "created": "2024-01-15T10:35:00Z"
    },
    "build": {
      "hash": "ghi789...",
      "tag": "yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api:build-ghi789",
      "created": "2024-01-15T10:40:00Z"
    }
  }
}
```

### 5. 集成到 Justfile

修改现有的构建命令：

```just
# 构建服务的 Docker 镜像（使用分层构建）
build SERVICE ENV:
    #!/usr/bin/env bash
    set -euo pipefail
    
    # 参数验证（保持不变）
    just _validate-service {{SERVICE}}
    just _validate-env {{ENV}}
    
    echo "🚀 开始分层构建 {{SERVICE}} 服务的 Docker 镜像 (环境: {{ENV}})..."
    
    # 使用分层构建脚本
    IMAGE_TAG=$(./scripts/layered_build.sh {{SERVICE}} {{ENV}})
    
    echo "✅ 分层构建完成！"
    echo "📦 最终镜像: $IMAGE_TAG"
    
    # 显示缓存使用统计
    ./scripts/build_stats.sh {{SERVICE}}
```

## 数据模型

### 层级缓存记录

```json
{
  "service": "api",
  "layer": "deps",
  "hash": "content_hash",
  "tag": "full_image_tag",
  "created": "timestamp",
  "size": "image_size_bytes",
  "build_time": "build_duration_seconds"
}
```

### 构建统计记录

```json
{
  "service": "api",
  "build_id": "uuid",
  "timestamp": "2024-01-15T10:40:00Z",
  "total_time": 120,
  "cache_hits": {
    "base": true,
    "deps": true,
    "build": false
  },
  "time_saved": 180,
  "layers_rebuilt": ["build", "runtime"]
}
```

## 正确性属性

正确性属性是关于系统行为的形式化陈述，应该在所有有效执行中保持为真。

### 属性 1：服务版本号一致性

*对于任何*服务，分层构建生成的最终镜像标签应该与传统构建方式生成的标签完全一致。

**验证：需求 2.3**

### 属性 2：层级缓存正确性

*对于任何*层级，如果层级内容未变化，那么应该复用现有缓存；如果层级内容变化，那么应该重建该层级。

**验证：需求 3.1, 3.2, 3.3**

### 属性 3：依赖关系正确性

*对于任何*层级重建，所有依赖该层级的上层都应该被重建，而不依赖该层级的其他层级应该保持不变。

**验证：需求 3.5**

### 属性 4：最终镜像功能等价性

*对于任何*服务，分层构建生成的最终镜像应该与传统构建生成的镜像在功能上完全等价。

**验证：需求 11.1**

### 属性 5：缓存失效准确性

*对于任何*内容变化，相关的层级缓存应该被正确标记为失效，而不相关的层级缓存应该保持有效。

**验证：需求 6.2, 6.3, 6.4**

## 错误处理

### 1. 缓存损坏处理

**策略：** 检测到缓存损坏时自动回退到完整重建

**实现：**
```bash
# 检查缓存镜像是否存在且可用
if ! docker manifest inspect "$CACHE_TAG" >/dev/null 2>&1; then
    echo "⚠️  缓存镜像不可用，执行完整重建"
    FORCE_REBUILD=true
fi
```

### 2. 层级构建失败处理

**策略：** 单个层级构建失败时，清理相关缓存并重试

**实现：**
```bash
if ! docker build --target deps -t "$DEPS_TAG" .; then
    echo "❌ 依赖层构建失败，清理缓存并重试"
    docker rmi "$DEPS_TAG" 2>/dev/null || true
    # 重试逻辑
fi
```

### 3. 版本号冲突处理

**策略：** 确保层级版本号与服务版本号不冲突

**实现：**
```bash
# 检查标签冲突
if docker images | grep -q "$PROPOSED_TAG"; then
    if [[ "$PROPOSED_TAG" != *"-base-"* ]] && [[ "$PROPOSED_TAG" != *"-deps-"* ]]; then
        echo "⚠️  检测到标签冲突，使用时间戳后缀"
        PROPOSED_TAG="${PROPOSED_TAG}-$(date +%s)"
    fi
fi
```

## 测试策略

### 测试方法

采用双重测试方法验证分层构建的正确性：

1. **功能测试**：验证最终镜像功能与传统构建完全一致
2. **性能测试**：验证构建时间和缓存命中率达到预期

### 关键测试场景

1. **首次构建**：验证所有层级都被正确构建
2. **依赖变更**：验证依赖层及以上层级被重建
3. **代码变更**：验证仅构建层及运行时层被重建
4. **无变更构建**：验证所有层级都使用缓存
5. **缓存清理**：验证缓存清理后能正确重建

### 性能基准测试

```bash
# 测试脚本示例
#!/bin/bash
echo "=== 性能基准测试 ==="

# 清理所有缓存
just cache-clean --all

# 首次构建（无缓存）
time1=$(time just build api test 2>&1 | grep real | awk '{print $2}')

# 无变更重建（全缓存）
time2=$(time just build api test 2>&1 | grep real | awk '{print $2}')

# 代码变更重建（部分缓存）
echo "// test change" >> services/api/cmd/api/main.go
time3=$(time just build api test 2>&1 | grep real | awk '{print $2}')

echo "首次构建: $time1"
echo "缓存构建: $time2"
echo "部分重建: $time3"
```

## 迁移策略

### 阶段 1：准备阶段

1. 创建新的脚本和配置文件
2. 修改 Dockerfile 支持分层构建
3. 实施基础的缓存管理功能

### 阶段 2：测试阶段

1. 在测试环境验证分层构建功能
2. 对比传统构建和分层构建的结果
3. 性能测试和优化

### 阶段 3：生产部署

1. 逐步在生产环境启用分层构建
2. 监控构建性能和稳定性
3. 完全替换传统构建方式

### 回退策略

保留传统构建方式作为备选方案：

```just
# 传统构建方式（备用）
build-legacy SERVICE ENV:
    #!/usr/bin/env bash
    # 使用原有的构建逻辑
    docker build -f services/{{SERVICE}}/Dockerfile -t "$IMAGE_TAG" .
```