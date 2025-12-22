# Admin 管理后台 Dockerfile
# 多阶段构建：builder + runtime（nginx）
#
# 构建命令：
#   docker build -t alexxiong/magic-book-admin:latest -f admin/Dockerfile admin
#
# 构建参数：
#   --build-arg VITE_API_URL=https://api.example.com

# ========= Builder 阶段 =========
FROM node:20-alpine AS builder

# 构建参数（可在构建时覆盖）
ARG VITE_API_URL=http://localhost:8080

WORKDIR /build

# 复制 package.json 和 lock 文件先安装依赖（利用 Docker 缓存）
COPY package.json yarn.lock ./

# 安装依赖
RUN yarn install --frozen-lockfile

# 复制源代码
COPY . ./

# 设置环境变量并构建
ENV VITE_API_URL=${VITE_API_URL}
RUN yarn build

# ========= Runtime 阶段 =========
FROM nginx:alpine AS runtime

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
COPY --from=builder /build/dist /usr/share/nginx/html

# 暴露端口
EXPOSE 80

# 健康检查
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost/health || exit 1

# 启动 nginx
CMD ["nginx", "-g", "daemon off;"]

