# AI 隧道服务 Dockerfile
# 多阶段构建

# ========= Builder 阶段 =========
FROM golang:1.23-alpine AS builder

RUN apk add --no-cache git ca-certificates tzdata

WORKDIR /build

# 复制 go.mod 和 go.sum
COPY go.mod go.sum ./
RUN go mod download

# 复制源代码
COPY . .

# 编译
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build \
    -ldflags="-s -w" \
    -o /build/tunnel \
    ./cmd/tunnel

# ========= Runtime 阶段 =========
FROM alpine:3.19 AS runtime

RUN apk add --no-cache ca-certificates tzdata

ENV TZ=Asia/Shanghai

# 创建非 root 用户
RUN adduser -D -g '' appuser

WORKDIR /app

# 从 builder 阶段复制二进制文件
COPY --from=builder /build/tunnel /app/tunnel

# 使用非 root 用户
USER appuser

EXPOSE 13010

# 健康检查
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:13010/health || exit 1

CMD ["/app/tunnel"]
