# Magic Book 本地开发服务 - 快速访问指南

## 服务状态

✅ **所有服务已成功启动并支持局域网访问！**

## 访问地址

### 本机访问
- **Go 后端 API**: http://localhost:13000
- **Book 用户前端**: http://localhost:13001
- **Admin 管理后台**: http://localhost:13002

### 局域网访问（手机/平板/其他设备）
- **Go 后端 API**: http://192.168.50.242:13000
- **Book 用户前端**: http://192.168.50.242:13001
- **Admin 管理后台**: http://192.168.50.242:13002

> 💡 **提示**: 确保你的手机/平板与电脑连接在同一个 WiFi 网络下

## 常用命令

### 启动服务
```bash
make start-all
```

### 停止服务
```bash
make stop-all
```

### 查看日志
```bash
# 查看 Go 后端日志
tail -f debug/log/go-backend.log

# 查看 Book 前端日志
tail -f debug/log/book-frontend.log

# 查看 Admin 后台日志
tail -f debug/log/admin-frontend.log
```

### 单独启动某个服务
```bash
make go-dev       # 只启动 Go 后端
make front-dev    # 只启动 Book 前端
make admin-dev    # 只启动 Admin 后台
```

## 测试功能

### 测试用户登录
**Admin 后台默认账号**:
- 用户名: `admin`
- 密码: `admin`

### 测试 C 端用户（Mock 微信登录）
访问 Book 前端后，可以使用 Mock 微信登录功能：
- 输入任意昵称即可创建测试用户

## 中间件连接信息

项目使用本地已有的中间件（不需要 docker-compose）：

| 中间件 | 连接信息 |
|--------|----------|
| MySQL | `root:root123@localhost:3306` |
| Redis | `localhost:6379`（无密码） |
| MinIO | `localhost:9000`（minioadmin/minioadmin123） |

## 防火墙配置

如果局域网访问失败，请检查防火墙设置：

### macOS
```bash
# 查看防火墙状态
sudo /usr/libexec/ApplicationFirewall/socketfilterfw --getglobalstate

# 如果防火墙开启，添加允许规则
# 系统偏好设置 > 安全性与隐私 > 防火墙 > 防火墙选项
# 添加 Go 和 Node 应用的允许规则
```

## 故障排查

### 服务启动失败
1. 检查端口是否被占用
```bash
lsof -i :13000
lsof -i :13001
lsof -i :13002
```

2. 查看详细日志
```bash
cat debug/log/go-backend.log
cat debug/log/book-frontend.log
cat debug/log/admin-frontend.log
```

### 局域网无法访问
1. 确认设备在同一 WiFi 网络
2. 检查本机防火墙设置
3. 尝试 ping 本机 IP
```bash
ping 192.168.50.242
```

### 前端 API 连接失败

**问题**：从其他设备访问时，前端无法连接到后端 API

**原因**：前端会自动检测访问地址并使用对应的 API 地址：
- 本机访问 `http://localhost:13001` → API: `http://localhost:13000`
- 局域网访问 `http://192.168.50.242:13001` → API: `http://192.168.50.242:13000`

**测试步骤**：
1. 在浏览器访问测试页面：
   - 本机：http://localhost:13001/test-api.html
   - 局域网：http://192.168.50.242:13001/test-api.html

2. 查看页面显示的 API 地址是否正确

3. 点击"测试 API 连接"按钮，查看连接结果

**常见问题**：
- ✅ **API 地址正确**：应显示为 `http://[当前访问IP]:13000`
- ❌ **API 地址错误**：如果显示 `http://localhost:13000` 但通过局域网访问，说明配置有问题
- ❌ **连接超时**：检查后端是否正常运行，防火墙是否阻止

**解决方案**：
1. 确保使用最新代码（已修复 API 地址硬编码问题）
2. 重启服务：`make stop-all && make start-all`
3. 清除浏览器缓存或使用无痕模式
4. 检查后端日志是否有 CORS 错误

### 后端 CORS 错误

如果看到类似错误：
```
Access to fetch at 'http://192.168.50.242:13000/...' from origin 'http://192.168.50.242:13001' has been blocked by CORS policy
```

**检查**：
1. 查看 Go 后端日志中是否有 CORS 相关配置
2. 确认后端已启用 CORS 中间件
3. 尝试清除浏览器缓存

### MinIO 相关问题

**问题**：如果绘本图片无法加载，可能是 MinIO 的问题

**诊断**：
1. 检查 MinIO 是否运行：
```bash
curl http://localhost:9000/minio/health/live
```

2. 检查 MinIO 配置：
```bash
# 查看后端日志中的 MinIO 连接信息
tail -f debug/log/go-backend.log | grep -i minio
```

3. 访问 MinIO Console：http://localhost:9001
   - 用户名：minioadmin
   - 密码：minioadmin123

**注意**：图片 URL 应该是预签名 URL，不受局域网访问影响。如果图片无法加载：
- 检查后端是否正确生成了预签名 URL
- 确认 MinIO 的 endpoint 配置正确
- 对于局域网访问，MinIO endpoint 应该使用本机 IP 而不是 localhost

## 项目架构

```
magic-book/
├── go/          # Go 后端 (Port 13000)
│   └── cmd/api/main.go
├── book/        # 用户前端 (Port 13001)
│   └── App.tsx
├── admin/       # 管理后台 (Port 13002)
│   └── App.tsx
└── core/        # 前端共享库
    └── src/api/
```

## 开发提示

1. **代码热重载**: 所有服务都支持热重载，修改代码后会自动刷新
2. **API 代理**: 前端已配置 CORS，可以直接调用后端 API
3. **本地优先**: 收藏等功能先存 IndexedDB，登录后自动同步
4. **中文注释**: 项目所有代码注释使用中文

---

**生成时间**: 2025-12-22 19:54
**本机 IP**: 192.168.50.242

