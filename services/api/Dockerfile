# Go 后端 API Dockerfile
# 多阶段构建：builder + runtime
#
# 构建命令：
#   docker build -t yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api:latest -f services/api/Dockerfile .
#
# 注意：需要在项目根目录执行，因为使用 monorepo 构建上下文

# ========= Builder 阶段 =========
FROM yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/common/golang:1.23-alpine AS builder

# 安装必要的构建工具
RUN apk add --no-cache git ca-certificates tzdata

WORKDIR /build

# 复制 go.mod 和 go.sum 先下载依赖（利用 Docker 缓存）
COPY services/api/go.mod services/api/go.sum ./
RUN go mod download

# 复制源代码
COPY services/api/ ./

# 编译二进制文件
# CGO_ENABLED=0 用于静态链接
# -ldflags="-s -w" 用于减小二进制大小
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build \
    -ldflags="-s -w" \
    -o /build/api \
    ./cmd/api

# ========= Runtime 阶段 =========
FROM yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/common/alpine:3.19 AS runtime

# 安装运行时依赖（包括 ffmpeg 用于音频转换）
RUN apk add --no-cache ca-certificates tzdata ffmpeg

# 设置时区
ENV TZ=Asia/Shanghai

# 创建非 root 用户
RUN adduser -D -g '' appuser

WORKDIR /app

# 从 builder 阶段复制二进制文件
COPY --from=builder /build/api /app/api

# 切换到非 root 用户
USER appuser

# 暴露端口
EXPOSE 8080

# 健康检查
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:8080/health || exit 1

# 启动命令
CMD ["/app/api"]

