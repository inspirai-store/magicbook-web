# 会员体系与模型包装方案

> 创建时间：2026-01-28
> 状态：已确认

## 一、产品背景

将当前的 AI 生成模型进行品牌包装，建立会员订阅体系，实现商业化变现。

### 品牌命名

| 内部模型 | 对外名称 | 定位 | 描述 |
|---------|---------|------|------|
| Gemini 2.0 Flash | **奇绘3.0** | 旗舰版 | "顶级画质，细腻传神" |
| 千问 + 通义万相 | **奇绘2.0** | 标准版 | "高效稳定，创意无限" |
| CosyVoice | **奇声** | TTS | "自然流畅的配音体验" |
| CosyVoice 复刻 | **奇声·专属** | 声音复刻 | "用您的声音讲故事" |

> **重要**：不向用户暴露内部使用的具体模型名称，保持品牌独立性，便于后续模型切换和降级处理。

---

## 二、会员体系

### 2.1 会员等级总览

| 维度 | 免费用户 | 初级会员（6元/月） | 高级会员（39元/月） |
|------|---------|------------------|-------------------|
| **浏览绘本** | ✅ 中文免费 | ✅ 全部免费 | ✅ 全部免费 |
| **英文配音** | 🎬 看广告解锁5本 | ✅ 免广告 | ✅ 免广告 |
| **生成绘本** | ❌ | ✅ 奇绘2.0 | ✅ 奇绘2.0 + 奇绘3.0 |
| **奇绘点配额** | 0 | 50点/月 | 200点/月 |
| **声音复刻** | ❌ | ❌ | ✅ 5次/月 |
| **可生成数量** | 0 | ~3本/月 | ~6本(3.0)或13本(2.0)/月 |

### 2.2 会员权益详解

#### 免费用户
- 可浏览所有已发布的中文绘本
- 英文配音需要观看广告解锁（一次广告解锁 5 本）
- 不能生成绘本
- 不能使用声音复刻功能

#### 初级会员（6元/月）
- 每月获得 50 奇绘点
- 可使用奇绘2.0生成绘本（约 3 本/月）
- 免广告收听所有英文配音
- 不能使用奇绘3.0
- 不能使用声音复刻功能

#### 高级会员（39元/月）
- 每月获得 200 奇绘点
- 可使用奇绘2.0和奇绘3.0生成绘本
- 免广告收听所有英文配音
- 每月 5 次声音复刻配额
- 优先体验新功能

---

## 三、奇绘点系统

### 3.1 定价规则

**基础换算：1 奇绘点 = 0.1 元**

### 3.2 消耗规则

| 绘本配置 | 奇绘2.0 消耗 | 奇绘3.0 消耗 |
|---------|-------------|-------------|
| 纯图文（10页） | 15 点 | 30 点 |
| +中文配音 | +3 点 | +3 点 |
| +英文翻译配音 | +3 点 | +3 点 |
| 使用复刻声音配音 | +0 点 | +0 点 |

**消耗示例**：
- 奇绘2.0 纯图文绘本 = 15 点
- 奇绘2.0 中文配音绘本 = 15 + 3 = 18 点
- 奇绘2.0 中英双语绘本 = 15 + 3 + 3 = 21 点
- 奇绘3.0 纯图文绘本 = 30 点
- 奇绘3.0 中文配音绘本 = 30 + 3 = 33 点
- 奇绘3.0 中英双语绘本 = 30 + 3 + 3 = 36 点

### 3.3 成本核算基础

| 项目 | 奇绘2.0 成本 | 奇绘3.0 成本 |
|------|-------------|-------------|
| 故事文本生成 | ¥0.05 | ¥0.02 |
| 图片生成（10张） | ¥1.40 | ¥2.80 |
| 中文配音 | ¥0.20 | ¥0.20 |
| 英文翻译+配音 | ¥0.30 | ¥0.30 |
| **纯图文版合计** | **¥1.45** | **¥2.82** |
| **含中文配音** | **¥1.65** | **¥3.02** |
| **含中英双语配音** | **¥1.95** | **¥3.32** |

### 3.4 毛利率分析

| 会员类型 | 月费 | 配额价值 | 毛利率 |
|---------|------|---------|--------|
| 初级会员 | 6元 | ~5元 | ~17% |
| 高级会员 | 39元 | ~20元 | ~49% |

---

## 四、声音复刻功能

### 4.1 功能定位
- 高级会员专属功能
- 用户可上传自己或家人的声音样本
- 生成绘本时可选择使用复刻的声音进行配音

### 4.2 配额规则
- 高级会员每月 5 次声音复刻配额
- 复刻的声音可永久使用
- 使用复刻声音生成配音不额外消耗奇绘点
- 超出配额后可使用奇绘点兑换（50点/次）

### 4.3 技术实现
- 底层使用阿里云 CosyVoice 声音复刻 API
- 复刻声音存储在用户账户下
- 支持管理已复刻的声音（查看、删除、重命名）

---

## 五、广告解锁机制

### 5.1 适用场景
- 免费用户收听绘本的英文配音

### 5.2 解锁规则
- 观看一次完整广告，解锁 5 本绘本的英文配音
- 解锁永久有效
- 记录用户已解锁的绘本列表

### 5.3 技术实现
- 集成微信小程序激励视频广告
- 广告观看完成后回调服务端记录解锁状态
- 前端根据解锁状态显示/隐藏英文配音按钮

---

## 六、模型降级策略

### 6.1 策略目标
- 保证系统稳定性
- 控制高峰期成本
- 不直接暴露内部模型切换给用户

### 6.2 降级规则

```
用户请求奇绘3.0
    ↓
检查系统负载
    ↓
┌─────────────────────────────────────┐
│  负载 < 80%？                        │
│  ├─ 是 → 使用奇绘3.0（Gemini）生成   │
│  └─ 否 → 进入排队/降级逻辑           │
│           ├─ 队列<5分钟 → 显示排队   │
│           │   用户可选：             │
│           │   - 等待使用奇绘3.0      │
│           │   - 立即使用奇绘2.0      │
│           └─ 队列>5分钟 → 静默降级   │
│               使用奇绘2.0，不通知用户 │
└─────────────────────────────────────┘
```

### 6.3 降级补偿
- 静默降级时按奇绘2.0价格扣费（节省用户点数）
- 降级记录保存用于后续分析

---

## 七、数据库设计

### 7.1 新增表结构

```sql
-- 1. 会员等级表
CREATE TABLE membership_levels (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(32) NOT NULL,           -- 'free', 'basic', 'premium'
    display_name VARCHAR(64) NOT NULL,   -- '免费用户', '初级会员', '高级会员'
    price_monthly DECIMAL(10,2),         -- 月费：0, 6, 39
    points_monthly INT DEFAULT 0,        -- 月配额：0, 50, 200
    voice_clone_monthly INT DEFAULT 0,   -- 声音复刻次数：0, 0, 5
    can_generate BOOLEAN DEFAULT FALSE,  -- 是否可生成
    can_use_v3 BOOLEAN DEFAULT FALSE,    -- 是否可用奇绘3.0
    ad_free BOOLEAN DEFAULT FALSE,       -- 是否免广告
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- 初始化会员等级数据
INSERT INTO membership_levels (name, display_name, price_monthly, points_monthly, voice_clone_monthly, can_generate, can_use_v3, ad_free) VALUES
('free', '免费用户', 0, 0, 0, FALSE, FALSE, FALSE),
('basic', '初级会员', 6.00, 50, 0, TRUE, FALSE, TRUE),
('premium', '高级会员', 39.00, 200, 5, TRUE, TRUE, TRUE);

-- 2. 用户订阅表
CREATE TABLE user_subscriptions (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,                -- 关联 c_users.id
    level_id INT NOT NULL,               -- 关联 membership_levels.id
    points_balance INT DEFAULT 0,        -- 当前奇绘点余额
    voice_clone_remaining INT DEFAULT 0, -- 剩余声音复刻次数
    started_at TIMESTAMP,                -- 订阅开始时间
    expires_at TIMESTAMP,                -- 订阅到期时间
    auto_renew BOOLEAN DEFAULT TRUE,     -- 是否自动续费
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE KEY uk_user (user_id),
    FOREIGN KEY (user_id) REFERENCES c_users(id),
    FOREIGN KEY (level_id) REFERENCES membership_levels(id)
);

-- 3. 奇绘点交易记录
CREATE TABLE points_transactions (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    amount INT NOT NULL,                 -- 正数=充值/赠送，负数=消耗
    balance_after INT NOT NULL,          -- 交易后余额
    type VARCHAR(32) NOT NULL,           -- 'monthly_grant', 'purchase', 'consume', 'refund', 'gift'
    reference_type VARCHAR(32),          -- 'book', 'subscription', 'voice_clone'
    reference_id INT,                    -- 关联的绘本/订阅ID
    description VARCHAR(256),
    created_at TIMESTAMP DEFAULT NOW(),
    INDEX idx_user_id (user_id),
    INDEX idx_type (type),
    INDEX idx_created_at (created_at)
);

-- 4. 广告解锁记录
CREATE TABLE ad_unlocks (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    book_ids JSON NOT NULL,              -- 解锁的绘本ID列表
    unlock_type VARCHAR(32) NOT NULL,    -- 'english_audio'
    ad_platform VARCHAR(32),             -- 广告平台：'wechat'
    ad_unit_id VARCHAR(64),              -- 广告单元ID
    created_at TIMESTAMP DEFAULT NOW(),
    INDEX idx_user_id (user_id),
    INDEX idx_unlock_type (unlock_type)
);

-- 5. 用户生成的绘本表
CREATE TABLE user_books (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,                -- 关联 c_users.id
    title VARCHAR(128) NOT NULL,
    child_name VARCHAR(64),
    theme VARCHAR(64),
    art_style VARCHAR(64),
    page_count INT DEFAULT 10,
    cover_url VARCHAR(512),
    content_key VARCHAR(256),            -- 对象存储 key
    model_tier VARCHAR(16) NOT NULL,     -- 'v2', 'v3'
    model_actual VARCHAR(64),            -- 实际使用的模型
    has_chinese_audio BOOLEAN DEFAULT FALSE,
    has_english_audio BOOLEAN DEFAULT FALSE,
    used_clone_voice BOOLEAN DEFAULT FALSE,
    clone_voice_id INT,                  -- 使用的复刻声音ID
    points_consumed INT DEFAULT 0,       -- 消耗的奇绘点
    was_downgraded BOOLEAN DEFAULT FALSE,-- 是否被降级
    status VARCHAR(32) DEFAULT 'draft',  -- 'draft', 'generating', 'completed', 'failed'
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    INDEX idx_user_id (user_id),
    INDEX idx_status (status)
);

-- 6. 用户复刻声音表
CREATE TABLE user_clone_voices (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,                -- 关联 c_users.id
    name VARCHAR(64) NOT NULL,           -- 声音名称
    voice_id VARCHAR(128) NOT NULL,      -- 阿里云返回的 voice_id
    sample_url VARCHAR(512),             -- 原始音频样本 URL
    status VARCHAR(32) DEFAULT 'pending',-- 'pending', 'ready', 'failed'
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    INDEX idx_user_id (user_id),
    INDEX idx_status (status)
);
```

### 7.2 现有表改造

```sql
-- c_users 表增加会员相关快捷字段（可选，用于快速查询）
ALTER TABLE c_users ADD COLUMN membership_level VARCHAR(32) DEFAULT 'free';
ALTER TABLE c_users ADD COLUMN membership_expires_at TIMESTAMP NULL;
```

---

## 八、API 设计

### 8.1 新增接口

#### 会员相关
| 路由 | 方法 | 权限 | 说明 |
|------|------|------|------|
| `/api/c/membership/levels` | GET | 无 | 获取会员等级列表和价格 |
| `/api/c/membership/status` | GET | JWT | 获取当前会员状态和配额 |
| `/api/c/membership/subscribe` | POST | JWT | 订阅/升级会员 |
| `/api/c/membership/cancel` | POST | JWT | 取消自动续费 |

#### 奇绘点相关
| 路由 | 方法 | 权限 | 说明 |
|------|------|------|------|
| `/api/c/points/balance` | GET | JWT | 获取奇绘点余额 |
| `/api/c/points/transactions` | GET | JWT | 获取交易记录 |
| `/api/c/points/purchase` | POST | JWT | 购买奇绘点（预留） |

#### 绘本生成相关
| 路由 | 方法 | 权限 | 说明 |
|------|------|------|------|
| `/api/c/generate/estimate` | POST | JWT | 预估生成消耗点数 |
| `/api/c/generate/create` | POST | JWT | 创建生成任务 |
| `/api/c/generate/status/:id` | GET | JWT | 查询生成状态 |
| `/api/c/my-books` | GET | JWT | 获取我生成的绘本 |
| `/api/c/my-books/:id` | GET | JWT | 获取绘本详情 |
| `/api/c/my-books/:id` | DELETE | JWT | 删除绘本 |

#### 广告相关
| 路由 | 方法 | 权限 | 说明 |
|------|------|------|------|
| `/api/c/ad/unlock` | POST | JWT | 广告观看完成回调 |
| `/api/c/ad/unlocked-books` | GET | JWT | 获取已解锁的绘本列表 |

#### 声音复刻相关
| 路由 | 方法 | 权限 | 说明 |
|------|------|------|------|
| `/api/c/voice-clone/quota` | GET | JWT | 获取剩余复刻次数 |
| `/api/c/voice-clone/create` | POST | JWT | 创建声音复刻 |
| `/api/c/voice-clone/list` | GET | JWT | 获取我的复刻声音 |
| `/api/c/voice-clone/:id` | DELETE | JWT | 删除复刻声音 |

### 8.2 接口改造

| 接口 | 改造内容 |
|------|---------|
| `GET /api/c/books/:id` | 增加 `english_audio_locked` 字段标识是否需要解锁 |
| `POST /api/c/auth/mock-wechat` | 登录时自动初始化免费会员记录 |
| `GET /api/c/user/profile` | 增加会员等级、奇绘点余额等字段 |

---

## 九、前端改造

### 9.1 小程序端（app/）

#### 新增页面
| 页面 | 路径 | 说明 |
|------|------|------|
| 会员中心 | `/pages/membership/index` | 会员等级展示、订阅入口 |
| 创作中心 | `/pages/create/index` | 绘本生成入口 |
| 创作配置 | `/pages/create/config` | 选择模型、配音等选项 |
| 生成进度 | `/pages/create/progress` | 显示生成进度 |
| 我的作品 | `/pages/my-books/index` | 用户生成的绘本列表 |
| 声音管理 | `/pages/voices/index` | 管理复刻声音 |

#### 改造页面
| 页面 | 改造内容 |
|------|---------|
| 阅读页 | 英文配音增加锁定状态 + 广告解锁按钮 |
| 个人中心 | 显示会员等级徽章、奇绘点余额 |
| 设置页 | 增加会员订阅、声音管理入口 |

### 9.2 管理后台（admin/）

#### 新增页面
| 页面 | 说明 |
|------|------|
| 会员管理 | 查看用户订阅状态、手动调整等级 |
| 奇绘点管理 | 手动赠送、调整用户点数 |
| 生成统计 | 模型使用量、降级率、成本分析 |
| 订阅统计 | 会员转化率、续费率、收入分析 |

---

## 十、实施计划

### 10.1 优先级排序

| 阶段 | 内容 | 预估工作量 | 依赖 |
|------|------|-----------|------|
| **P0** | 数据库表结构 + 会员等级基础 | 2-3 天 | 无 |
| **P1** | 奇绘点系统 + 消费逻辑 | 3-4 天 | P0 |
| **P2** | C端生成绘本功能 | 5-7 天 | P1 |
| **P3** | 广告解锁机制 | 2-3 天 | P0 |
| **P4** | 声音复刻配额管理 | 1-2 天 | P1 |
| **P5** | 模型降级/排队策略 | 2-3 天 | P2 |
| **P6** | 前端会员中心 UI | 3-5 天 | P1 |
| **P7** | 管理后台统计页面 | 2-3 天 | P1 |

### 10.2 里程碑

| 里程碑 | 包含阶段 | 预计完成 |
|--------|---------|---------|
| M1: 会员基础 | P0 + P1 | 第 1 周 |
| M2: 生成功能 | P2 + P4 + P5 | 第 2-3 周 |
| M3: 商业化完善 | P3 + P6 + P7 | 第 4 周 |

---

## 十一、风险与应对

| 风险 | 影响 | 应对措施 |
|------|------|---------|
| API 成本超预期 | 毛利下降 | 监控成本，动态调整点数定价 |
| 模型服务不稳定 | 用户体验差 | 完善降级策略，多供应商备份 |
| 广告收入不足 | 免费用户成本覆盖不了 | 优化广告展示，考虑其他变现方式 |
| 用户付费意愿低 | 收入不达预期 | A/B 测试定价，增加促销活动 |

---

## 附录：关键决策记录

| 决策项 | 最终选择 | 决策日期 |
|--------|---------|---------|
| 计费方式 | 按模型分级（奇绘2.0/3.0 不同价格） | 2026-01-28 |
| 声音复刻计费 | 高级会员每月 5 次独立配额 | 2026-01-28 |
| 绘本配置方式 | 自定义（配音、英文翻译可选） | 2026-01-28 |
| 高级会员定价 | 39 元/月 | 2026-01-28 |
| 奇绘点定价 | 1 点 = 0.1 元 | 2026-01-28 |
| 初级会员配额 | 50 点/月 | 2026-01-28 |
| 高级会员配额 | 200 点/月 | 2026-01-28 |
| 广告解锁数量 | 一次解锁 5 本 | 2026-01-28 |
| 降级策略 | 静默降级 + 排队机制组合 | 2026-01-28 |
