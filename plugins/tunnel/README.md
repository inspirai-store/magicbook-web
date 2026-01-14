# AI 隧道服务

一个独立的 AI 请求代理服务，部署在可访问 AI 提供商的区域服务器上，为受限网络环境提供 AI 转接能力。

## 目录

- [架构概览](#架构概览)
- [功能特性](#功能特性)
- [快速开始](#快速开始)
- [管理界面配置](#管理界面配置)
- [API 接口](#api-接口)
- [签名算法](#签名算法)
- [配置说明](#配置说明)
- [多节点故障转移](#多节点故障转移)
- [安全最佳实践](#安全最佳实践)
- [故障排查](#故障排查)

## 架构概览

```
                                    ┌─────────────────┐
                          ┌─────────│  Tunnel Nodes   │─────────┐
                          │  隧道   │  (香港/日本)     │         │
                          │         └─────────────────┘         ▼
┌─────────────────┐       │                              ┌─────────────┐
│  Magic Book API │───────┤                              │ Gemini      │
│  (阿里云集群)    │       │                              │ OpenAI      │
│                 │       │                              │ Claude      │
│ 每个提供商独立   │       │         直连                 │ (境外 AI)   │
│ 决定是否走隧道   │       │                              └─────────────┘
└─────────────────┘       │
                          │                              ┌─────────────┐
                          └──────────────────────────────│ DeepSeek    │
                                    直连                  │ 国产大模型  │
                                                         │ (可直连)    │
                                                         └─────────────┘
```

**核心特性**：隧道是**可选**的，每个 AI 提供商可以独立配置是否使用隧道。

**工作流程**：
1. Magic Book API 收到 AI 生成请求
2. 检查该 Provider 是否启用隧道：
   - **启用隧道**：通过隧道节点转发请求（适用于 Gemini、OpenAI 等境外服务）
   - **未启用隧道**：直接请求 AI 提供商（适用于 DeepSeek 等可直连服务）
3. 隧道服务验证签名后，将请求转发给真实的 AI 提供商
4. AI 响应原路返回

## 功能特性

- **多提供商支持**：Gemini、OpenAI、Claude、DeepSeek
- **安全认证**：HMAC-SHA256 签名验证，防止请求篡改和重放攻击
- **多节点支持**：配置多个隧道节点，按优先级自动故障转移
- **限流控制**：基于 API Key 的请求限流
- **自动重试**：指数退避重试策略
- **健康检查**：实时监控节点健康状态
- **Docker 部署**：开箱即用的容器化部署

## 快速开始

### 使用 Docker Compose（推荐）

```bash
cd plugins/tunnel

# 1. 复制配置文件
cp config.example.yaml config.yaml

# 2. 编辑配置（设置 HMAC 密钥和 API Keys）
vim config.yaml

# 3. 启动服务
docker-compose up -d

# 4. 查看日志
docker-compose logs -f

# 5. 验证服务
curl http://localhost:8080/health
```

### 使用环境变量启动

```bash
# 设置环境变量
export AUTH_HMAC_SECRET="your-strong-secret-key-here"
export AUTH_API_KEYS="tunnel-prod-key:magic-book-prod:gemini|openai|claude|deepseek:1000"

# 启动服务
docker-compose up -d
```

### 本地开发

```bash
cd plugins/tunnel

# 安装依赖
go mod tidy

# 设置环境变量
export AUTH_HMAC_SECRET="dev-secret-key"
export AUTH_API_KEYS="dev-key:dev-client:gemini|openai:1000"

# 运行服务
go run cmd/tunnel/main.go

# 或使用 air 热重载
air
```

## 管理界面配置

隧道服务需要在 Magic Book Admin 后台进行配置才能使用。

> **重要说明**：隧道是**可选功能**，不是所有 AI 提供商都需要走隧道。只有网络受限无法直接访问的 AI 提供商才需要启用隧道转发。

### 什么时候需要隧道？

| AI 提供商 | 国内直连 | 是否需要隧道 |
|-----------|---------|-------------|
| Google Gemini | ❌ 无法访问 | ✅ 需要 |
| OpenAI | ❌ 无法访问 | ✅ 需要 |
| Anthropic Claude | ❌ 无法访问 | ✅ 需要 |
| DeepSeek | ✅ 可直连 | ❌ 不需要 |
| 国产大模型 | ✅ 可直连 | ❌ 不需要 |

### 步骤 1：添加隧道节点

1. 登录 Admin 后台（如 `http://localhost:3001`）
2. 在左侧菜单点击 **"隧道节点"**
3. 点击 **"添加节点"** 按钮
4. 填写节点信息：
   - **名称**：如 "香港节点"
   - **地址**：隧道服务的完整 URL，如 `http://tunnel-hk.example.com:8080`
   - **API Key**：与隧道服务配置中的 API Key 对应
   - **区域**：如 "香港"、"日本"
   - **优先级**：数字越大优先级越高

5. 点击 **"测试连接"** 验证节点可用性
6. 保存节点配置

### 步骤 2：配置 AI 提供商（按需启用隧道）

1. 在左侧菜单点击 **"AI 设置"**
2. 首先为提供商配置 API Key（点击齿轮图标）
3. 配置完 API Key 后，会显示 **"隧道转发"** 配置区域
4. **根据需要**决定是否启用隧道：
   - **需要走隧道的**（如 Gemini、OpenAI、Claude）：
     - 开启 **"隧道转发"** 开关
     - 点击 **"选择节点"**
     - 勾选要使用的节点（可多选）
   - **不需要走隧道的**（如 DeepSeek）：
     - 保持隧道开关**关闭**即可
     - 系统会直接请求 AI 提供商

### 配置示例

```
✅ Gemini：启用隧道 → 选择香港节点
✅ OpenAI：启用隧道 → 选择香港节点、日本节点
✅ Claude：启用隧道 → 选择日本节点
❌ DeepSeek：不启用隧道（直连）
```

### 步骤 3：验证配置

配置完成后，可以通过以下方式验证：

1. 在 Admin 后台的 "AI 设置" 页面，在场景配置区域点击 **"测试"** 按钮
2. 或者直接创建一本测试绘本，观察 AI 生成是否正常工作

> **提示**：如果测试失败，检查以下几点：
> - 需要隧道的提供商是否启用了隧道？
> - 隧道节点是否健康（绿色状态点）？
> - API Key 是否正确配置？

## API 接口

### 健康检查

```bash
curl http://localhost:8080/health
```

响应：
```json
{
  "status": "ok",
  "timestamp": 1705234567,
  "endpoints": 4
}
```

### 代理请求

```bash
curl -X POST http://localhost:8080/proxy \
  -H "Content-Type: application/json" \
  -H "X-Tunnel-API-Key: your-api-key" \
  -H "X-Tunnel-Signature: {signature}" \
  -H "X-Tunnel-Timestamp: {timestamp}" \
  -H "X-Tunnel-Request-ID: {uuid}" \
  -d '{
    "provider": "gemini",
    "path": "/v1beta/models/gemini-2.0-flash:generateContent?key=your-gemini-key",
    "method": "POST",
    "headers": {
      "Content-Type": "application/json"
    },
    "body": "{\"contents\":[{\"parts\":[{\"text\":\"Hello\"}]}]}",
    "timestamp": 1705234567,
    "request_id": "uuid-here"
  }'
```

### 测试连接

```bash
curl -X POST http://localhost:8080/test \
  -H "Content-Type: application/json" \
  -H "X-Tunnel-API-Key: your-api-key" \
  -d '{"provider": "gemini"}'
```

响应：
```json
{
  "success": true,
  "latency": 150,
  "error": ""
}
```

## 签名算法

签名使用 HMAC-SHA256 算法，防止请求篡改和重放攻击。

### 签名规则

```
签名内容 = {method}|{path}|{timestamp}|{request_id}|{sha256(body)}
签名 = HMAC-SHA256(签名内容, HMAC密钥)
```

### Go 实现示例

```go
import (
    "crypto/hmac"
    "crypto/sha256"
    "encoding/hex"
    "fmt"
)

func Sign(method, path, body, secret string, timestamp int64, requestID string) string {
    bodyHash := sha256.Sum256([]byte(body))
    content := fmt.Sprintf("%s|%s|%d|%s|%x", method, path, timestamp, requestID, bodyHash)
    mac := hmac.New(sha256.New, []byte(secret))
    mac.Write([]byte(content))
    return hex.EncodeToString(mac.Sum(nil))
}
```

### TypeScript 实现示例

```typescript
import crypto from 'crypto';

function sign(
  method: string,
  path: string,
  body: string,
  secret: string,
  timestamp: number,
  requestId: string
): string {
  const bodyHash = crypto.createHash('sha256').update(body).digest('hex');
  const content = `${method}|${path}|${timestamp}|${requestId}|${bodyHash}`;
  return crypto.createHmac('sha256', secret).update(content).digest('hex');
}
```

## 配置说明

### 环境变量

| 变量 | 说明 | 默认值 | 必填 |
|------|------|--------|------|
| `SERVER_ADDR` | 服务监听地址 | `:8080` | 否 |
| `AUTH_HMAC_SECRET` | HMAC 签名密钥 | - | **是** |
| `AUTH_API_KEYS` | API Keys 配置 | - | **是** |
| `AUTH_TIMESTAMP_TOLERANCE` | 时间戳容忍度（秒） | `300` | 否 |
| `GEMINI_BASE_URL` | Gemini API 地址 | `https://generativelanguage.googleapis.com` | 否 |
| `OPENAI_BASE_URL` | OpenAI API 地址 | `https://api.openai.com` | 否 |
| `CLAUDE_BASE_URL` | Claude API 地址 | `https://api.anthropic.com` | 否 |
| `DEEPSEEK_BASE_URL` | DeepSeek API 地址 | `https://api.deepseek.com` | 否 |
| `LOG_LEVEL` | 日志级别 | `info` | 否 |

### API Keys 格式

```
key:name:providers:limit,key2:name2:providers2:limit2
```

字段说明：
- `key`: API Key 值（建议使用强随机字符串）
- `name`: 客户端名称（用于日志标识）
- `providers`: 允许的提供商（用 `|` 分隔）
- `limit`: 每分钟请求限制

示例：
```bash
# 单个 API Key
AUTH_API_KEYS="tunnel-prod-key:magic-book-prod:gemini|openai|claude|deepseek:1000"

# 多个 API Key
AUTH_API_KEYS="prod-key:prod:gemini|openai:1000,test-key:test:gemini:100"
```

### YAML 配置文件（可选）

```yaml
# config.yaml
server:
  addr: ":8080"
  read_timeout: 30s
  write_timeout: 120s

auth:
  hmac_secret: "your-strong-secret-key"
  timestamp_tolerance: 300
  api_keys:
    - key: "tunnel-prod-key"
      name: "magic-book-prod"
      allowed_providers: ["gemini", "openai", "claude", "deepseek"]
      rate_limit: 1000
    - key: "tunnel-test-key"
      name: "magic-book-test"
      allowed_providers: ["gemini"]
      rate_limit: 100

endpoints:
  gemini: "https://generativelanguage.googleapis.com"
  openai: "https://api.openai.com"
  claude: "https://api.anthropic.com"
  deepseek: "https://api.deepseek.com"

log:
  level: "info"
  format: "json"
```

## 多节点故障转移

系统支持配置多个隧道节点，当某个节点不可用时自动切换到其他节点。

### 故障转移策略

1. **优先级排序**：按节点优先级从高到低尝试
2. **健康检查**：跳过标记为不健康的节点
3. **超时切换**：单个节点请求超时后自动尝试下一个
4. **失败计数**：连续失败达到阈值后标记节点不健康

### 配置示例

在 Admin 后台添加多个节点：

| 名称 | 地址 | 优先级 | 区域 |
|------|------|--------|------|
| 香港主节点 | `http://hk-1.tunnel.example.com:8080` | 100 | 香港 |
| 香港备节点 | `http://hk-2.tunnel.example.com:8080` | 90 | 香港 |
| 日本节点 | `http://jp-1.tunnel.example.com:8080` | 50 | 日本 |

当香港主节点不可用时，系统会自动尝试香港备节点，再不可用则尝试日本节点。

## 安全最佳实践

### 1. HMAC 密钥

- 使用至少 32 字符的强随机字符串
- 定期轮换密钥
- 不要在代码仓库中明文存储密钥

```bash
# 生成强随机密钥
openssl rand -hex 32
```

### 2. API Key 管理

- 为不同环境使用不同的 API Key
- 限制每个 API Key 可访问的提供商
- 设置合理的请求限流

### 3. 网络安全

- 使用 HTTPS 进行通信
- 配置防火墙限制访问来源
- 在负载均衡器层面配置 DDoS 防护

### 4. 日志与监控

- 开启访问日志记录
- 监控异常请求模式
- 设置告警阈值

## 故障排查

### 连接测试失败

**症状**：Admin 后台测试连接返回失败

**排查步骤**：

1. 检查隧道服务是否运行：
   ```bash
   curl http://your-tunnel-server:8080/health
   ```

2. 检查 API Key 是否正确：
   - Admin 后台配置的 API Key 必须与隧道服务的 `AUTH_API_KEYS` 匹配

3. 检查网络连通性：
   ```bash
   # 从 Magic Book API 服务器测试
   curl -v http://your-tunnel-server:8080/health
   ```

4. 检查 HMAC 密钥是否一致：
   - Magic Book API 的 `TUNNEL_HMAC_SECRET` 必须与隧道服务的 `AUTH_HMAC_SECRET` 相同

### 签名验证失败

**症状**：请求返回 401 Unauthorized，错误信息包含 "signature"

**排查步骤**：

1. 检查时间同步：
   ```bash
   # 确保服务器时间准确
   date
   ntpdate -q pool.ntp.org
   ```

2. 检查 HMAC 密钥：
   - 两端密钥必须完全一致，注意空格和换行符

3. 检查请求 Body：
   - 签名时使用的 Body 必须与实际发送的完全一致

### AI 请求超时

**症状**：请求长时间无响应或返回超时错误

**排查步骤**：

1. 检查隧道服务到 AI 提供商的网络：
   ```bash
   # 在隧道服务器上测试
   curl -v https://generativelanguage.googleapis.com
   ```

2. 检查 DNS 解析：
   ```bash
   nslookup generativelanguage.googleapis.com
   ```

3. 增加超时时间：
   - 修改隧道服务的 `write_timeout` 配置

### 日志查看

```bash
# Docker Compose 部署
docker-compose logs -f tunnel

# 查看最近 100 行日志
docker-compose logs --tail=100 tunnel

# 过滤错误日志
docker-compose logs tunnel 2>&1 | grep -i error
```

## 部署建议

### 部署位置

将隧道服务部署在可以直接访问 AI 提供商 API 的区域：
- 香港
- 日本
- 新加坡
- 美国

### 高可用部署

1. 在不同区域部署多个隧道节点
2. 配置负载均衡
3. 使用健康检查自动剔除故障节点

### 资源配置

| 配置项 | 推荐值 |
|--------|--------|
| CPU | 1-2 核 |
| 内存 | 512MB - 1GB |
| 磁盘 | 10GB（日志存储） |

### Docker Compose 生产配置

```yaml
version: '3.8'
services:
  tunnel:
    image: magic-book/tunnel:latest
    restart: always
    ports:
      - "8080:8080"
    environment:
      - AUTH_HMAC_SECRET=${AUTH_HMAC_SECRET}
      - AUTH_API_KEYS=${AUTH_API_KEYS}
      - LOG_LEVEL=info
    deploy:
      resources:
        limits:
          cpus: '2'
          memory: 1G
        reservations:
          cpus: '0.5'
          memory: 256M
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8080/health"]
      interval: 30s
      timeout: 10s
      retries: 3
```

## 许可证

MIT License
