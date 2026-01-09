# Magic Book 微信小程序后端 API 需求文档

> 版本：v1.0.0 | 更新日期：2026-01-08

## 一、概述

### 1.1 文档目的
定义微信小程序所需的后端 API 接口，基于现有 `services/api` Go 后端进行扩展。

### 1.2 技术架构
| 层级 | 技术 | 说明 |
|------|------|------|
| 框架 | Go 1.23 + Gin | HTTP 路由 |
| ORM | GORM | 数据库操作 |
| 缓存 | Redis 7 | 会话缓存、热点数据 |
| 存储 | MinIO / 阿里云 OSS | 图片、音频存储 |
| 认证 | JWT | C 端用户 7 天有效期 |

### 1.3 基础约定

**请求格式**：
```
Content-Type: application/json
Authorization: Bearer <token>  // 需认证的接口
```

**响应格式**：
```json
{
  "code": 0,           // 0 成功，非 0 失败
  "message": "success",
  "data": { ... }
}
```

**错误码规范**：
| 错误码 | 说明 |
|--------|------|
| 0 | 成功 |
| 400 | 参数错误 |
| 401 | 未授权 / Token 失效 |
| 403 | 权限不足 |
| 404 | 资源不存在 |
| 500 | 服务器内部错误 |

---

## 二、API 路由总览

### 2.1 C 端路由（小程序用户）

| 路由 | 方法 | 认证 | 说明 |
|------|------|------|------|
| `/api/c/auth/wechat-login` | POST | 无 | 微信登录 |
| `/api/c/auth/refresh` | POST | JWT | 刷新 Token |
| `/api/c/user/profile` | GET | JWT | 获取用户信息 |
| `/api/c/user/profile` | PUT | JWT | 更新用户信息 |
| `/api/c/books` | GET | 无 | 绘本列表 |
| `/api/c/books/:id` | GET | 无 | 绘本详情 |
| `/api/c/books/:id/content` | GET | 无 | 绘本内容 |
| `/api/c/books/:id/audio/:page` | GET | 无 | 页面音频 |
| `/api/c/favorites` | GET | JWT | 收藏列表 |
| `/api/c/favorites` | POST | JWT | 添加收藏 |
| `/api/c/favorites/:book_id` | DELETE | JWT | 删除收藏 |
| `/api/c/favorites/sync` | POST | JWT | 同步本地收藏 |
| `/api/c/favorites/check` | POST | JWT | 批量检查收藏状态 |
| `/api/c/feedback` | POST | JWT | 提交反馈 |
| `/api/c/feedback/book/:id` | GET | JWT | 获取绘本反馈 |
| `/api/c/feedback/book/:id/stats` | GET | 无 | 绘本反馈统计 |
| `/api/c/reading/history` | GET | JWT | 阅读历史 |
| `/api/c/reading/progress/:book_id` | GET | JWT | 获取阅读进度 |
| `/api/c/reading/progress` | POST | JWT | 更新阅读进度 |
| `/api/c/search/hot` | GET | 无 | 热门搜索 |
| `/api/c/config` | GET | 无 | 客户端配置 |

---

## 三、认证相关 API

### 3.1 微信登录

**POST** `/api/c/auth/wechat-login`

**功能**：微信小程序登录，获取 JWT Token

**请求参数**：
```json
{
  "code": "wxcode123456",           // wx.login() 获取的 code
  "encrypted_data": "...",          // 用户信息加密数据（可选）
  "iv": "...",                      // 加密向量（可选）
  "user_info": {                    // 用户基本信息（可选）
    "nickname": "用户昵称",
    "avatar_url": "https://..."
  }
}
```

**响应**：
```json
{
  "code": 0,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "expires_at": 1704844800,        // Token 过期时间戳
    "user": {
      "id": 1001,
      "open_id": "ox1234567890",
      "nickname": "用户昵称",
      "avatar_url": "https://...",
      "is_new_user": false           // 是否新用户
    }
  }
}
```

**后端逻辑**：
1. 使用 code 调用微信 `code2Session` 接口
2. 获取 `openid` 和 `session_key`
3. 查询 `c_users` 表，不存在则创建
4. 生成 JWT Token（7 天有效期）
5. 缓存 `session_key` 到 Redis（用于解密）

**环境变量**：
```bash
WECHAT_MINI_APP_ID=wx123456789
WECHAT_MINI_APP_SECRET=secret123
```

---

### 3.2 刷新 Token

**POST** `/api/c/auth/refresh`

**功能**：Token 即将过期时刷新

**请求头**：
```
Authorization: Bearer <old_token>
```

**响应**：
```json
{
  "code": 0,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "expires_at": 1704844800
  }
}
```

---

### 3.3 获取用户信息

**GET** `/api/c/user/profile`

**响应**：
```json
{
  "code": 0,
  "data": {
    "id": 1001,
    "open_id": "ox1234567890",
    "nickname": "用户昵称",
    "avatar_url": "https://...",
    "phone": "138****8888",
    "created_at": "2025-01-01T00:00:00Z",
    "stats": {
      "favorites_count": 12,
      "reading_count": 45,
      "feedback_count": 8
    }
  }
}
```

---

### 3.4 更新用户信息

**PUT** `/api/c/user/profile`

**请求**：
```json
{
  "nickname": "新昵称",
  "avatar_url": "https://new-avatar.jpg"
}
```

---

## 四、绘本相关 API

### 4.1 获取绘本列表

**GET** `/api/c/books`

**查询参数**：
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| page | int | 否 | 页码，默认 1 |
| page_size | int | 否 | 每页数量，默认 12，最大 50 |
| age_range | string | 否 | 年龄段筛选：0-3, 3-6, 6-9, 9+ |
| tag | string | 否 | 标签筛选 |
| keyword | string | 否 | 关键词搜索 |
| sort | string | 否 | 排序：newest(默认), popular |

**响应**：
```json
{
  "code": 0,
  "data": {
    "books": [
      {
        "id": 1,
        "title": "小兔子的森林冒险",
        "cover_url": "https://oss.../cover.jpg",
        "description": "一个关于勇气的故事",
        "age_range": "3-6",
        "page_count": 12,
        "tags": ["冒险", "友情"],
        "published_at": "2025-01-01T00:00:00Z",
        "stats": {
          "favorites_count": 128,
          "read_count": 1024
        }
      }
    ],
    "pagination": {
      "page": 1,
      "page_size": 12,
      "total": 100,
      "total_pages": 9
    }
  }
}
```

**缓存策略**：
- 列表结果缓存 5 分钟
- 缓存 Key：`books:list:{age_range}:{tag}:{sort}:{page}`

---

### 4.2 获取绘本详情

**GET** `/api/c/books/:id`

**响应**：
```json
{
  "code": 0,
  "data": {
    "id": 1,
    "title": "小兔子的森林冒险",
    "cover_url": "https://oss.../cover.jpg",
    "description": "一个关于勇气的故事，小兔子在森林中遇到了...",
    "age_range": "3-6",
    "page_count": 12,
    "tags": ["冒险", "友情", "勇气"],
    "art_style": "水彩画风",
    "author": "AI 创作",
    "published_at": "2025-01-01T00:00:00Z",
    "stats": {
      "favorites_count": 128,
      "read_count": 1024,
      "like_rate": 0.95
    }
  }
}
```

---

### 4.3 获取绘本内容

**GET** `/api/c/books/:id/content`

**功能**：获取绘本完整页面内容

**响应**：
```json
{
  "code": 0,
  "data": {
    "book_id": 1,
    "title": "小兔子的森林冒险",
    "page_count": 12,
    "pages": [
      {
        "page_number": 1,
        "image_url": "https://oss.../page1.jpg",
        "image_thumb_url": "https://oss.../page1_thumb.jpg",
        "text_cn": "在一个阳光明媚的早晨，小兔子决定去森林探险。",
        "text_en": "On a sunny morning, little bunny decided to explore the forest.",
        "audio_cn_url": "https://oss.../page1_cn.mp3",
        "audio_en_url": "https://oss.../page1_en.mp3"
      },
      {
        "page_number": 2,
        "image_url": "https://oss.../page2.jpg",
        "text_cn": "...",
        "text_en": "..."
      }
    ]
  }
}
```

**性能优化**：
- 图片返回缩略图 URL（阅读器再请求大图）
- 音频 URL 带签名，有效期 2 小时
- 完整内容从对象存储直接读取，减少 DB 压力

---

### 4.4 获取页面音频

**GET** `/api/c/books/:id/audio/:page`

**查询参数**：
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| lang | string | 否 | 语言：cn(默认), en |

**响应**：
```json
{
  "code": 0,
  "data": {
    "audio_url": "https://oss.../page1_cn.mp3?sign=xxx&expires=xxx",
    "duration": 15.5,    // 音频时长（秒）
    "expires_at": 1704844800
  }
}
```

---

## 五、收藏相关 API

### 5.1 获取收藏列表

**GET** `/api/c/favorites`

**查询参数**：
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| page | int | 否 | 页码 |
| page_size | int | 否 | 每页数量 |

**响应**：
```json
{
  "code": 0,
  "data": {
    "favorites": [
      {
        "id": 1,
        "book_id": 101,
        "book": {
          "id": 101,
          "title": "小兔子的森林冒险",
          "cover_url": "https://...",
          "age_range": "3-6"
        },
        "created_at": "2025-01-01T00:00:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total": 12
    }
  }
}
```

---

### 5.2 添加收藏

**POST** `/api/c/favorites`

**请求**：
```json
{
  "book_id": 101
}
```

**响应**：
```json
{
  "code": 0,
  "data": {
    "id": 1,
    "book_id": 101,
    "created_at": "2025-01-01T00:00:00Z"
  }
}
```

**业务逻辑**：
- 检查绘本是否存在且已发布
- 检查是否已收藏（幂等）
- 更新绘本收藏计数

---

### 5.3 删除收藏

**DELETE** `/api/c/favorites/:book_id`

**响应**：
```json
{
  "code": 0,
  "message": "删除成功"
}
```

---

### 5.4 同步本地收藏

**POST** `/api/c/favorites/sync`

**功能**：将本地 IndexedDB 的收藏同步到服务端

**请求**：
```json
{
  "book_ids": [101, 102, 103, 105],
  "last_sync_at": "2025-01-01T00:00:00Z"  // 上次同步时间（可选）
}
```

**响应**：
```json
{
  "code": 0,
  "data": {
    "synced": [101, 102, 103],      // 成功同步的
    "invalid": [105],                // 无效的（绘本不存在/未发布）
    "server_favorites": [            // 服务端所有收藏（用于覆盖本地）
      { "book_id": 101, "created_at": "..." },
      { "book_id": 102, "created_at": "..." },
      { "book_id": 103, "created_at": "..." },
      { "book_id": 200, "created_at": "..." }  // 服务端额外的
    ]
  }
}
```

**合并策略**：
1. 本地有、服务端无 → 添加到服务端
2. 服务端有、本地无 → 返回给客户端添加到本地
3. 两边都有 → 保留（幂等）

---

### 5.5 批量检查收藏状态

**POST** `/api/c/favorites/check`

**功能**：检查多本绘本是否已收藏（用于列表页显示状态）

**请求**：
```json
{
  "book_ids": [101, 102, 103, 104, 105]
}
```

**响应**：
```json
{
  "code": 0,
  "data": {
    "favorites": {
      "101": true,
      "102": true,
      "103": false,
      "104": false,
      "105": true
    }
  }
}
```

---

## 六、反馈相关 API

### 6.1 提交反馈

**POST** `/api/c/feedback`

**请求**：
```json
{
  "book_id": 101,
  "is_liked": true,
  "tags": ["有趣", "画面精美", "故事感人"],
  "comment": "孩子非常喜欢这个故事！"  // 可选
}
```

**响应**：
```json
{
  "code": 0,
  "data": {
    "id": 1,
    "book_id": 101,
    "is_liked": true,
    "tags": ["有趣", "画面精美", "故事感人"],
    "created_at": "2025-01-01T00:00:00Z"
  }
}
```

**业务逻辑**：
- 同一用户对同一绘本只能反馈一次
- 更新绘本的喜欢率统计

---

### 6.2 获取绘本反馈

**GET** `/api/c/feedback/book/:id`

**功能**：获取当前用户对某绘本的反馈

**响应**：
```json
{
  "code": 0,
  "data": {
    "id": 1,
    "is_liked": true,
    "tags": ["有趣", "画面精美"],
    "comment": "...",
    "created_at": "2025-01-01T00:00:00Z"
  }
}
```

如果未反馈，返回空：
```json
{
  "code": 0,
  "data": null
}
```

---

### 6.3 获取绘本反馈统计

**GET** `/api/c/feedback/book/:id/stats`

**功能**：获取绘本的反馈统计信息（公开接口，无需登录）

**路径参数**：
| 参数 | 类型 | 说明 |
|------|------|------|
| id | int | 绘本 ID |

**响应**：
```json
{
  "code": 0,
  "data": {
    "total_count": 128,     // 总反馈数
    "like_count": 115,      // 喜欢数
    "like_rate": 0.898      // 喜欢率
  }
}
```

---

## 七、阅读记录 API

### 7.1 获取阅读历史

**GET** `/api/c/reading/history`

**查询参数**：
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| page | int | 否 | 页码 |
| page_size | int | 否 | 每页数量 |

**响应**：
```json
{
  "code": 0,
  "data": {
    "history": [
      {
        "book_id": 101,
        "book": {
          "id": 101,
          "title": "小兔子的森林冒险",
          "cover_url": "https://...",
          "page_count": 12
        },
        "last_page": 8,
        "progress": 0.67,      // 阅读进度 (8/12)
        "last_read_at": "2025-01-01T12:00:00Z"
      }
    ],
    "pagination": { ... }
  }
}
```

---

### 7.2 获取阅读进度

**GET** `/api/c/reading/progress/:book_id`

**功能**：获取某绘本的阅读进度

**路径参数**：
| 参数 | 类型 | 说明 |
|------|------|------|
| book_id | int | 绘本 ID |

**响应**：
```json
{
  "code": 0,
  "data": {
    "progress": {
      "book_id": 101,
      "last_page": 8,
      "completed": false,
      "read_count": 3,
      "total_duration": 1800,
      "last_read_at": "2025-01-01T12:00:00Z"
    }
  }
}
```

如果未阅读过，返回：
```json
{
  "code": 0,
  "data": {
    "progress": null
  }
}
```

---

### 7.3 更新阅读进度

**POST** `/api/c/reading/progress`

**请求**：
```json
{
  "book_id": 101,
  "current_page": 8,
  "completed": false      // 是否读完
}
```

**响应**：
```json
{
  "code": 0,
  "message": "进度已保存"
}
```

**业务逻辑**：
- 创建或更新阅读记录
- 如果 `completed: true`，更新绘本阅读计数

---

## 八、搜索与配置 API

### 8.1 热门搜索

**GET** `/api/c/search/hot`

**响应**：
```json
{
  "code": 0,
  "data": {
    "hot_keywords": [
      "恐龙", "公主", "太空冒险", "睡前故事",
      "勇气", "友情", "小动物", "海洋"
    ],
    "recommended_tags": [
      { "name": "冒险", "icon": "🏔️" },
      { "name": "童话", "icon": "🏰" },
      { "name": "科普", "icon": "🔬" }
    ]
  }
}
```

**缓存策略**：
- 缓存 1 小时
- 基于用户搜索日志统计

---

### 8.2 客户端配置

**GET** `/api/c/config`

**功能**：获取小程序运行时配置

**响应**：
```json
{
  "code": 0,
  "data": {
    "version": "1.0.0",
    "min_version": "1.0.0",        // 最低支持版本
    "force_update": false,          // 是否强制更新
    "announcement": null,           // 公告内容（可选）
    "feedback_tags": [              // 反馈标签选项
      "有趣", "画面精美", "故事感人",
      "适合年龄", "语音清晰", "太短了"
    ],
    "age_ranges": [                 // 年龄段选项
      { "value": "0-3", "label": "0-3岁" },
      { "value": "3-6", "label": "3-6岁" },
      { "value": "6-9", "label": "6-9岁" },
      { "value": "9+", "label": "9岁以上" }
    ],
    "share_config": {               // 分享配置
      "title": "Magic Book - AI 绘本",
      "image_url": "https://..."
    }
  }
}
```

---

## 九、数据模型扩展

### 9.1 阅读记录表

```sql
CREATE TABLE reading_records (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    book_id BIGINT NOT NULL,
    last_page INT DEFAULT 1,
    completed BOOLEAN DEFAULT FALSE,
    read_count INT DEFAULT 1,
    total_duration INT DEFAULT 0,       -- 总阅读时长（秒）
    first_read_at DATETIME NOT NULL,
    last_read_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uk_user_book (user_id, book_id),
    INDEX idx_user_last_read (user_id, last_read_at DESC)
);
```

### 9.2 搜索日志表

```sql
CREATE TABLE search_logs (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT,                     -- 可为空（未登录用户）
    keyword VARCHAR(100) NOT NULL,
    result_count INT DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_keyword (keyword),
    INDEX idx_created_at (created_at)
);
```

### 9.3 扩展 c_users 表

```sql
ALTER TABLE c_users ADD COLUMN stats JSON DEFAULT NULL;
-- stats: { "favorites_count": 0, "reading_count": 0, "feedback_count": 0 }
```

---

## 十、中间件配置

### 10.1 认证中间件

**C 端 JWT 配置**：
```go
// middleware/c_auth.go
type CAuthClaims struct {
    UserID   uint   `json:"user_id"`
    OpenID   string `json:"open_id"`
    Platform string `json:"platform"`  // "wechat_mini"
    jwt.RegisteredClaims
}

// Token 有效期：7 天
// 刷新窗口：最后 1 天内可刷新
```

### 10.2 限流配置

| 接口 | 限流规则 |
|------|---------|
| 登录接口 | 同一 IP 10 次/分钟 |
| 收藏接口 | 同一用户 30 次/分钟 |
| 反馈接口 | 同一用户 10 次/分钟 |
| 搜索接口 | 同一用户 60 次/分钟 |

### 10.3 CORS 配置

小程序不需要 CORS，但 H5 调试需要：
```go
// 开发环境允许
AllowOrigins: []string{"http://localhost:3000"}
```

---

## 十一、缓存策略

### 11.1 Redis Key 设计

| Key 模式 | TTL | 说明 |
|----------|-----|------|
| `c:user:{id}` | 1h | 用户信息缓存 |
| `c:book:{id}` | 10m | 绘本详情缓存 |
| `c:books:list:{hash}` | 5m | 列表缓存 |
| `c:favorites:{user_id}` | 5m | 收藏 ID 集合 |
| `c:hot:keywords` | 1h | 热门搜索词 |
| `c:config` | 10m | 客户端配置 |
| `wx:session:{open_id}` | 7d | 微信 session_key |

### 11.2 缓存失效策略

| 操作 | 失效的缓存 |
|------|-----------|
| 添加/删除收藏 | `c:favorites:{user_id}` |
| 提交反馈 | `c:book:{id}` |
| 绘本发布/下架 | `c:book:{id}`, `c:books:list:*` |

---

## 十二、错误处理

### 12.1 业务错误码

| 错误码 | 说明 | HTTP 状态 |
|--------|------|-----------|
| 10001 | 微信登录失败：code 无效 | 400 |
| 10002 | Token 已过期 | 401 |
| 10003 | 用户不存在 | 404 |
| 20001 | 绘本不存在 | 404 |
| 20002 | 绘本未发布 | 403 |
| 20003 | 内容加载失败 | 500 |
| 30001 | 已收藏，无需重复 | 200（幂等） |
| 30002 | 收藏不存在 | 404 |
| 40001 | 已反馈，无法重复 | 400 |

### 12.2 错误响应格式

```json
{
  "code": 10001,
  "message": "微信登录失败：code 无效或已过期",
  "data": null
}
```

---

## 十三、安全要求

### 13.1 接口安全

- [ ] 所有接口强制 HTTPS
- [ ] 敏感操作需要 Token 认证
- [ ] 请求参数校验（长度、格式、范围）
- [ ] SQL 注入防护（使用 ORM 参数化查询）
- [ ] XSS 防护（返回数据转义）

### 13.2 数据安全

- [ ] 用户 open_id 不对外暴露
- [ ] 音频/图片 URL 带签名，限时有效
- [ ] 敏感日志脱敏（手机号、open_id）

### 13.3 限流防刷

- [ ] 登录接口 IP 限流
- [ ] 高频接口用户限流
- [ ] 异常请求告警

---

## 十四、监控与日志

### 14.1 接口监控

- 请求量、成功率、P99 延迟
- 错误码分布统计
- 慢查询告警（>500ms）

### 14.2 业务埋点

| 事件 | 参数 |
|------|------|
| `user_login` | platform, is_new |
| `book_view` | book_id, source |
| `book_read_complete` | book_id, duration |
| `favorite_add` | book_id |
| `search` | keyword, result_count |

---

## 十五、开发里程碑

### Phase 1：核心接口（1 周）
- [ ] 微信登录接口
- [ ] 绘本列表/详情/内容
- [ ] 基础认证中间件

### Phase 2：用户功能（1 周）
- [ ] 收藏 CRUD
- [ ] 收藏同步
- [ ] 用户信息

### Phase 3：增强功能（1 周）
- [ ] 反馈系统
- [ ] 阅读记录
- [ ] 搜索功能
- [ ] 热门推荐

### Phase 4：优化上线（1 周）
- [ ] 缓存优化
- [ ] 限流配置
- [ ] 监控告警
- [ ] 性能测试

---

## 附录：环境变量

```bash
# 微信小程序配置
WECHAT_MINI_APP_ID=wx123456789
WECHAT_MINI_APP_SECRET=your_secret

# JWT 配置
JWT_SECRET=your_jwt_secret
JWT_C_USER_EXPIRE=168h        # 7 天

# 数据库
MYSQL_DSN=user:pass@tcp(host:3306)/magicbook

# Redis
REDIS_ADDR=localhost:6379
REDIS_PASSWORD=

# 对象存储（兼容 S3）
MINIO_ENDPOINT=s3.oss-cn-shenzhen.aliyuncs.com
MINIO_ACCESS_KEY=your_key
MINIO_SECRET_KEY=your_secret
MINIO_BUCKET=yunizeni-prd
MINIO_USE_SSL=true
```
