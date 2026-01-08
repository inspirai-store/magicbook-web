# 需求文档：微信小程序渐进式开发

## 介绍

本文档定义了 Magic Book 微信小程序的渐进式开发需求。核心目标是在**不破坏现有模板结构**的前提下，逐步将通用社交模板改造为 AI 绘本阅读平台，复用现有的 TDesign 组件和页面框架。

### 现有模板资产

| 资产类型 | 可复用内容 |
|---------|-----------|
| 页面 | home（首页）、my（个人中心）、search（搜索）、login（登录）、setting（设置） |
| 组件 | card（卡片）、nav（导航栏）、custom-tab-bar（底部标签栏） |
| 基础设施 | request.js（API 请求）、eventBus（事件总线）、Mock 系统 |
| UI 框架 | TDesign Miniprogram v1.11.2 |

### 改造策略

采用「渐进替换」策略，分 4 个阶段逐步改造：
1. **Phase 1**：改造首页展示绘本列表（核心入口）
2. **Phase 2**：新增阅读器页面（核心体验）
3. **Phase 3**：改造个人中心 + 收藏功能
4. **Phase 4**：完善搜索、登录、设置等辅助功能

---

## 需求

### 需求 1：首页改造为绘本发现页

**User Story:** 作为家长用户，我希望在首页看到精选绘本推荐，以便快速找到适合孩子的绘本。

#### 验收标准

1. WHEN 用户打开小程序首页 THEN 系统 SHALL 展示绘本 Banner 轮播区（复用现有 t-swiper）
2. WHEN 用户查看首页 THEN 系统 SHALL 展示年龄段筛选标签（全部、0-3岁、3-6岁、6-9岁、9+），复用现有 t-tabs 组件
3. WHEN 用户切换年龄标签 THEN 系统 SHALL 筛选并展示对应年龄段的绘本列表
4. WHEN 用户查看绘本列表 THEN 系统 SHALL 以双列卡片形式展示（复用并扩展现有 card 组件）
5. WHEN 用户点击绘本卡片 THEN 系统 SHALL 跳转到阅读器页面
6. WHEN 用户点击卡片上的收藏按钮 THEN 系统 SHALL 将绘本添加到本地收藏
7. WHEN 用户下拉刷新 THEN 系统 SHALL 重新加载绘本推荐列表（复用现有 t-pull-down-refresh）
8. WHEN 用户上拉到底部 THEN 系统 SHALL 加载更多绘本（分页加载）
9. WHEN 用户点击搜索区域 THEN 系统 SHALL 跳转到搜索页（复用现有 nav 组件的搜索功能）

---

### 需求 2：绘本卡片组件扩展

**User Story:** 作为开发者，我希望扩展现有 card 组件以支持绘本展示，以便复用模板代码。

#### 验收标准

1. WHEN card 组件接收 book 属性 THEN 组件 SHALL 展示绘本封面图（coverUrl）
2. WHEN card 组件接收 book 属性 THEN 组件 SHALL 展示绘本标题（title），最多 2 行，超出省略
3. WHEN card 组件接收 book 属性 THEN 组件 SHALL 展示年龄段标签（ageRange）
4. IF showFavorite 属性为 true THEN 组件 SHALL 展示收藏按钮
5. WHEN 用户点击收藏按钮 THEN 组件 SHALL 触发 favorite 事件，传递 bookId
6. WHEN 用户点击卡片主体 THEN 组件 SHALL 触发 tap 事件，传递 bookId
7. WHEN book.isFavorited 为 true THEN 收藏按钮 SHALL 显示已收藏状态（实心图标）

---

### 需求 3：阅读器页面开发

**User Story:** 作为家长或儿童，我希望在阅读器中翻阅绘本，体验沉浸式的图文阅读。

#### 验收标准

1. WHEN 用户从首页点击绘本进入 THEN 系统 SHALL 加载并展示绘本内容
2. WHEN 阅读器加载完成 THEN 系统 SHALL 展示当前页的插图（全屏）
3. WHEN 阅读器加载完成 THEN 系统 SHALL 展示当前页的中文文字
4. IF 用户设置显示英文 THEN 系统 SHALL 同时展示英文文字
5. WHEN 用户左滑或点击「下一页」THEN 系统 SHALL 切换到下一页
6. WHEN 用户右滑或点击「上一页」THEN 系统 SHALL 切换到上一页
7. WHEN 用户在第一页点击「上一页」THEN 系统 SHALL 保持在第一页不响应
8. WHEN 用户在最后一页点击「下一页」THEN 系统 SHALL 弹出阅读完成提示
9. WHEN 用户点击页面中央 THEN 系统 SHALL 切换控制栏的显示/隐藏
10. WHEN 用户点击导航栏返回按钮 THEN 系统 SHALL 返回上一页面
11. WHEN 用户点击导航栏收藏按钮 THEN 系统 SHALL 收藏/取消收藏当前绘本
12. WHEN 页面切换 THEN 系统 SHALL 预加载前后各 1 页的图片

---

### 需求 4：语音播放功能

**User Story:** 作为家长，我希望绘本能自动朗读，让孩子可以边听边看。

#### 验收标准

1. WHEN 用户点击语音播放按钮 THEN 系统 SHALL 播放当前页的语音
2. WHEN 语音正在播放时用户点击播放按钮 THEN 系统 SHALL 暂停播放
3. WHEN 用户翻页 THEN 系统 SHALL 停止当前页语音并预加载下一页语音
4. IF 用户开启自动播放 THEN 系统 SHALL 在翻页后自动播放新页面语音
5. WHEN 用户切换语言设置为英文 THEN 语音播放 SHALL 播放英文音频
6. WHEN 用户切换语言设置为中文 THEN 语音播放 SHALL 播放中文音频
7. IF 当前页没有音频资源 THEN 播放按钮 SHALL 显示为禁用状态

---

### 需求 5：个人中心改造

**User Story:** 作为用户，我希望在个人中心管理我的绘本收藏和阅读记录。

#### 验收标准

1. WHEN 用户打开「我的」页面 THEN 系统 SHALL 展示用户头像和昵称（复用现有布局）
2. IF 用户未登录 THEN 系统 SHALL 显示「点击登录」引导
3. WHEN 用户点击未登录区域 THEN 系统 SHALL 跳转到登录页
4. WHEN 用户查看个人中心 THEN 系统 SHALL 展示「我的收藏」入口
5. WHEN 用户查看个人中心 THEN 系统 SHALL 展示「阅读历史」入口
6. WHEN 用户查看个人中心 THEN 系统 SHALL 展示阅读统计（已读 X 本绘本）
7. WHEN 用户点击「我的收藏」THEN 系统 SHALL 跳转到收藏列表页
8. WHEN 用户点击「阅读历史」THEN 系统 SHALL 跳转到历史记录页

---

### 需求 6：收藏功能（本地优先）

**User Story:** 作为用户，我希望即使不登录也能收藏绘本，登录后自动同步。

#### 验收标准

1. WHEN 未登录用户点击收藏按钮 THEN 系统 SHALL 将收藏保存到本地存储（wx.storage）
2. WHEN 已登录用户点击收藏按钮 THEN 系统 SHALL 将收藏同步到服务端
3. WHEN 用户打开收藏列表 THEN 系统 SHALL 展示所有已收藏的绘本
4. WHEN 未登录用户登录成功后 THEN 系统 SHALL 自动将本地收藏同步到服务端
5. WHEN 用户在收藏列表点击取消收藏 THEN 系统 SHALL 从收藏列表中移除该绘本
6. WHEN 收藏列表为空 THEN 系统 SHALL 展示空状态提示（复用 t-empty 组件）
7. WHEN 用户点击收藏列表中的绘本 THEN 系统 SHALL 跳转到阅读器页面

---

### 需求 7：搜索功能改造

**User Story:** 作为用户，我希望能搜索绘本标题或主题，快速找到想看的绘本。

#### 验收标准

1. WHEN 用户打开搜索页 THEN 系统 SHALL 展示搜索输入框（复用现有页面结构）
2. WHEN 用户打开搜索页 THEN 系统 SHALL 展示搜索历史记录
3. WHEN 用户打开搜索页 THEN 系统 SHALL 展示热门搜索词
4. WHEN 用户输入关键词并提交 THEN 系统 SHALL 搜索匹配的绘本
5. WHEN 搜索完成 THEN 系统 SHALL 以绘本卡片列表展示结果
6. WHEN 搜索无结果 THEN 系统 SHALL 展示空状态提示
7. WHEN 用户点击搜索历史记录项 THEN 系统 SHALL 执行该历史关键词搜索
8. WHEN 用户点击「清空历史」THEN 系统 SHALL 清除所有搜索历史

---

### 需求 8：微信登录改造

**User Story:** 作为用户，我希望通过微信一键登录，方便快捷地使用小程序。

#### 验收标准

1. WHEN 用户打开登录页 THEN 系统 SHALL 展示 Magic Book Logo 和品牌标语
2. WHEN 用户打开登录页 THEN 系统 SHALL 展示「微信一键登录」按钮
3. WHEN 用户点击登录按钮 THEN 系统 SHALL 调用 wx.login 获取 code
4. WHEN 获取 code 成功 THEN 系统 SHALL 调用 wx.getUserProfile 获取用户信息
5. WHEN 获取用户信息成功 THEN 系统 SHALL 发送登录请求到后端
6. WHEN 后端返回 Token THEN 系统 SHALL 存储 Token 到本地
7. WHEN 登录成功 THEN 系统 SHALL 同步本地收藏到服务端
8. WHEN 登录完成 THEN 系统 SHALL 返回来源页面
9. IF 用户拒绝授权 THEN 系统 SHALL 提示用户需要授权才能登录

---

### 需求 9：底部导航栏改造

**User Story:** 作为用户，我希望底部导航栏清晰展示主要功能入口。

#### 验收标准

1. WHEN 用户查看底部导航 THEN 系统 SHALL 展示三个标签：发现、阅读、我的
2. WHEN 用户点击「发现」THEN 系统 SHALL 切换到首页（绘本列表）
3. WHEN 用户点击「阅读」THEN 系统 SHALL 切换到最近阅读/上次阅读的绘本
4. IF 用户没有阅读历史 WHEN 点击「阅读」THEN 系统 SHALL 展示推荐绘本引导
5. WHEN 用户点击「我的」THEN 系统 SHALL 切换到个人中心页
6. WHEN 用户在某个标签页 THEN 对应标签 SHALL 高亮显示

---

### 需求 10：Mock 数据系统扩展

**User Story:** 作为开发者，我希望扩展 Mock 数据系统以支持绘本相关接口，方便前端独立开发。

#### 验收标准

1. WHEN Mock 模式开启 THEN 系统 SHALL 拦截 /api/c/books 请求并返回绘本列表模拟数据
2. WHEN Mock 模式开启 THEN 系统 SHALL 拦截 /api/c/books/:id 请求并返回绘本详情模拟数据
3. WHEN Mock 模式开启 THEN 系统 SHALL 拦截 /api/c/books/:id/content 请求并返回绘本内容模拟数据
4. WHEN Mock 模式开启 THEN 系统 SHALL 拦截 /api/c/favorites 请求并返回收藏列表模拟数据
5. WHEN Mock 模式开启 THEN 系统 SHALL 拦截 /api/c/auth/wechat-login 请求并返回登录模拟数据
6. WHEN Mock 模式开启 THEN 系统 SHALL 拦截 /api/c/search/hot 请求并返回热门搜索模拟数据
7. WHEN 切换到真实模式 THEN 系统 SHALL 正常请求后端 API
