# 需求文档 - 后端 API 增强

## 简介

本文档定义了 Magic Book 后端 API 的增强需求，基于现有已实现功能与微信小程序需求文档的差距分析。项目目标是将后端从当前的 Mock 微信登录升级为完整的微信小程序后端支持，同时补充用户体验相关的功能模块。

### 已实现功能概览

| 功能模块 | 状态 | 说明 |
|---------|------|------|
| 管理员认证 | ✅ 已完成 | username/password + JWT |
| C端 Mock 登录 | ✅ 已完成 | Mock 微信登录 |
| 绘本 CRUD | ✅ 已完成 | 完整的创建、读取、更新、删除 |
| 绘本发布流程 | ✅ 已完成 | draft → published 状态机 |
| 用户收藏 | ✅ 已完成 | 支持本地优先 + 登录后同步 |
| AI 代理 | ✅ 已完成 | Gemini、OpenAI 等多提供商 |
| 生成任务 | ✅ 已完成 | 单任务/批任务，断点续传 |
| 角色形象库 | ✅ 已完成 | 创建、管理、AI 生成 |
| 标签系统 | ✅ 已完成 | 多分类标签 |
| 导入/导出 | ✅ 已完成 | ZIP 格式 |

### 待实现功能

| 功能模块 | 优先级 | 说明 |
|---------|--------|------|
| 真实微信登录 | P0 | 对接微信 code2Session |
| Token 刷新 | P0 | JWT 过期前刷新机制 |
| 收藏批量检查 | P1 | 批量查询收藏状态 |
| 用户反馈系统 | P1 | 绘本点赞/评价/标签 |
| 阅读记录 | P1 | 阅读进度与历史 |
| 热门搜索 | P2 | 搜索关键词统计 |
| 客户端配置 | P2 | 小程序运行时配置 |
| 缓存优化 | P2 | Redis 缓存策略完善 |
| 限流配置 | P2 | 接口限流防刷 |

---

## 需求列表

### 需求 1：真实微信登录

**用户故事**：作为微信小程序用户，我希望能够使用微信账号快速登录，以便获得个性化的服务体验。

#### 验收标准

1. WHEN 用户通过小程序调用 wx.login() 获取 code THEN 系统 SHALL 提供 `/api/c/auth/wechat-login` 接口接收 code
2. WHEN 系统收到有效的 code THEN 系统 SHALL 调用微信 code2Session 接口获取 openid 和 session_key
3. IF 用户为新用户 THEN 系统 SHALL 自动在 c_users 表创建用户记录
4. IF 用户为老用户 THEN 系统 SHALL 更新最后登录时间
5. WHEN 登录成功 THEN 系统 SHALL 返回 7 天有效期的 JWT Token
6. WHEN 请求包含 user_info（昵称、头像）THEN 系统 SHALL 更新用户资料
7. WHEN 微信 code 无效或过期 THEN 系统 SHALL 返回错误码 10001

---

### 需求 2：Token 刷新机制

**用户故事**：作为已登录用户，我希望在 Token 即将过期时能够自动刷新，以免频繁重新登录。

#### 验收标准

1. WHEN 用户携带有效 JWT 调用 `/api/c/auth/refresh` THEN 系统 SHALL 返回新的 JWT Token
2. IF Token 剩余有效期小于 1 天 THEN 系统 SHALL 允许刷新
3. IF Token 剩余有效期大于 1 天 THEN 系统 SHALL 拒绝刷新并返回当前 Token 信息
4. WHEN 刷新成功 THEN 系统 SHALL 返回新 Token 和过期时间戳
5. IF Token 已完全过期 THEN 系统 SHALL 返回 401 错误，要求重新登录

---

### 需求 3：收藏批量检查

**用户故事**：作为用户，我希望在浏览绘本列表时能快速看到哪些已收藏，以便管理我的收藏。

#### 验收标准

1. WHEN 用户调用 `/api/c/favorites/check` 并传入 book_ids 数组 THEN 系统 SHALL 返回每本书的收藏状态
2. WHEN 请求的 book_ids 超过 50 个 THEN 系统 SHALL 返回 400 错误
3. IF 用户未登录 THEN 系统 SHALL 返回 401 错误
4. WHEN 查询成功 THEN 系统 SHALL 返回 map 格式 `{ "book_id": true/false }`

---

### 需求 4：用户反馈系统

**用户故事**：作为用户，我希望能够对绘本进行评价和反馈，以帮助其他家长选择合适的绘本。

#### 验收标准

1. WHEN 用户调用 `/api/c/feedback` 提交反馈 THEN 系统 SHALL 保存反馈记录
2. WHEN 用户提交反馈 THEN 系统 SHALL 要求包含 book_id 和 is_liked 字段
3. IF 用户对同一绘本已有反馈 THEN 系统 SHALL 返回 400 错误（不允许重复反馈）
4. WHEN 反馈提交成功 THEN 系统 SHALL 更新绘本的喜欢率统计
5. WHEN 用户查询 `/api/c/feedback/book/:id` THEN 系统 SHALL 返回当前用户对该绘本的反馈
6. IF 用户未对该绘本反馈 THEN 系统 SHALL 返回 data: null

---

### 需求 5：阅读记录系统

**用户故事**：作为用户，我希望系统能记住我的阅读进度，以便下次继续阅读。

#### 验收标准

1. WHEN 用户调用 `/api/c/reading/progress` 更新阅读进度 THEN 系统 SHALL 保存当前页码
2. WHEN 用户首次阅读某绘本 THEN 系统 SHALL 创建阅读记录
3. WHEN 用户再次阅读 THEN 系统 SHALL 更新 last_page 和 last_read_at
4. IF completed 为 true THEN 系统 SHALL 增加绘本的阅读计数
5. WHEN 用户查询 `/api/c/reading/history` THEN 系统 SHALL 返回按最后阅读时间排序的历史
6. WHEN 返回历史记录 THEN 系统 SHALL 包含绘本基本信息和阅读进度百分比

---

### 需求 6：热门搜索

**用户故事**：作为用户，我希望能看到热门搜索词，以便快速发现热门内容。

#### 验收标准

1. WHEN 用户调用 `/api/c/search/hot` THEN 系统 SHALL 返回热门搜索关键词列表
2. WHEN 返回热门搜索 THEN 系统 SHALL 包含 hot_keywords 和 recommended_tags
3. WHEN 系统统计搜索日志 THEN 系统 SHALL 按搜索次数排序
4. WHEN 用户执行搜索 THEN 系统 SHALL 记录搜索日志（可为匿名）
5. WHEN 返回热门搜索 THEN 系统 SHALL 使用 1 小时缓存

---

### 需求 7：客户端配置

**用户故事**：作为小程序用户，我希望应用能获取最新配置，以便使用最新功能和获得更新提示。

#### 验收标准

1. WHEN 用户调用 `/api/c/config` THEN 系统 SHALL 返回客户端配置
2. WHEN 返回配置 THEN 系统 SHALL 包含版本信息（version, min_version）
3. WHEN 返回配置 THEN 系统 SHALL 包含反馈标签选项列表
4. WHEN 返回配置 THEN 系统 SHALL 包含年龄段选项列表
5. IF 有系统公告 THEN 系统 SHALL 在配置中包含 announcement
6. WHEN 返回配置 THEN 系统 SHALL 使用 10 分钟缓存

---

### 需求 8：缓存策略完善

**用户故事**：作为系统管理员，我希望关键数据能被适当缓存，以提高系统性能和降低数据库压力。

#### 验收标准

1. WHEN 系统返回用户信息 THEN 系统 SHALL 使用 `c:user:{id}` 键缓存 1 小时
2. WHEN 系统返回绘本详情 THEN 系统 SHALL 使用 `c:book:{id}` 键缓存 10 分钟
3. WHEN 系统返回绘本列表 THEN 系统 SHALL 使用 `c:books:list:{hash}` 键缓存 5 分钟
4. WHEN 用户添加或删除收藏 THEN 系统 SHALL 清除 `c:favorites:{user_id}` 缓存
5. WHEN 绘本状态变更 THEN 系统 SHALL 清除相关列表缓存

---

### 需求 9：限流配置

**用户故事**：作为系统管理员，我希望关键接口有限流保护，以防止恶意请求和系统过载。

#### 验收标准

1. WHEN 同一 IP 登录接口请求超过 10 次/分钟 THEN 系统 SHALL 返回 429 错误
2. WHEN 同一用户收藏接口请求超过 30 次/分钟 THEN 系统 SHALL 返回 429 错误
3. WHEN 同一用户反馈接口请求超过 10 次/分钟 THEN 系统 SHALL 返回 429 错误
4. WHEN 同一用户搜索接口请求超过 60 次/分钟 THEN 系统 SHALL 返回 429 错误
5. WHEN 限流触发 THEN 系统 SHALL 在响应头中返回 Retry-After 信息

---

### 需求 10：数据库模型扩展

**用户故事**：作为开发者，我需要扩展数据模型以支持新功能。

#### 验收标准

1. WHEN 系统启动 THEN 系统 SHALL 自动迁移 reading_records 表
2. WHEN 系统启动 THEN 系统 SHALL 自动迁移 search_logs 表
3. WHEN 系统启动 THEN 系统 SHALL 自动迁移 feedbacks 表
4. WHEN 迁移 c_users 表 THEN 系统 SHALL 添加 stats JSON 字段
5. WHEN 创建新表 THEN 系统 SHALL 包含适当的索引优化查询性能

---

### 需求 11：绘本内容 API 增强

**用户故事**：作为小程序用户，我希望能获取完整的绘本内容，包括缩略图和签名音频 URL。

#### 验收标准

1. WHEN 用户获取绘本内容 THEN 系统 SHALL 返回每页的缩略图 URL
2. WHEN 用户请求页面音频 `/api/c/books/:id/audio/:page` THEN 系统 SHALL 返回带签名的音频 URL
3. WHEN 返回音频 URL THEN 系统 SHALL 包含过期时间（2 小时有效）
4. IF 请求的页码不存在 THEN 系统 SHALL 返回 404 错误
5. WHEN 返回音频信息 THEN 系统 SHALL 包含音频时长（如果可用）

---

### 需求 12：用户统计信息

**用户故事**：作为用户，我希望能看到自己的使用统计，如收藏数、阅读数等。

#### 验收标准

1. WHEN 用户获取个人资料 THEN 系统 SHALL 返回 stats 字段
2. WHEN 返回 stats THEN 系统 SHALL 包含 favorites_count
3. WHEN 返回 stats THEN 系统 SHALL 包含 reading_count
4. WHEN 返回 stats THEN 系统 SHALL 包含 feedback_count
5. WHEN 用户操作变更统计 THEN 系统 SHALL 实时更新 stats
