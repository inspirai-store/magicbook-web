# Admin 管理后台 Dockerfile
# 多阶段构建：builder + runtime（nginx）
#
# 构建命令（需要在项目根目录执行）：
#   docker build -t yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-admin:latest -f services/admin/Dockerfile .
#
# 构建参数：
#   --build-arg VITE_API_URL=https://api.example.com

# ========= Builder 阶段 =========
FROM yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/common/node:20-alpine AS builder

# 构建参数（可在构建时覆盖）
ARG VITE_API_URL=http://localhost:8080

WORKDIR /build

# 复制根目录的 package.json 和 yarn.lock（用于 workspace 解析）
COPY package.json yarn.lock ./

# 复制 core 包（本地依赖）
COPY core/ ./core/

# 复制 admin 包
RUN mkdir -p services/admin
COPY services/admin/package.json ./services/admin/

# 安装依赖（使用 workspace 模式）
RUN yarn install --frozen-lockfile

# 复制 admin 源代码
COPY services/admin/ ./services/admin/

# 设置环境变量并构建
ENV VITE_API_URL=${VITE_API_URL}
RUN yarn workspace admin build

# ========= Runtime 阶段 =========
FROM yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/common/nginx:alpine AS runtime

# 复制自定义 nginx 配置
RUN rm /etc/nginx/conf.d/default.conf
COPY <<EOF /etc/nginx/conf.d/default.conf
server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    # gzip 压缩
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript;

    # SPA 路由：所有路径都指向 index.html
    location / {
        try_files \$uri \$uri/ /index.html;
    }

    # 静态资源缓存
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # 健康检查
    location /health {
        access_log off;
        return 200 "ok";
        add_header Content-Type text/plain;
    }
}
EOF

# 从 builder 阶段复制构建产物
COPY --from=builder /build/services/admin/dist /usr/share/nginx/html

# 暴露端口
EXPOSE 80

# 健康检查
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost/health || exit 1

# 启动 nginx（先打印环境变量）
CMD ["sh", "-c", "echo '=== Admin Frontend Startup Config ===' && env | sort && echo '=====================================' && exec nginx -g 'daemon off;'"]
