# 实施计划（TDD 模式）

> 采用测试驱动开发模式：每个功能先写测试（Red），再写实现（Green），最后重构（Refactor）

## Phase 0：测试基础设施搭建

- [x] 1. 配置 Jest + miniprogram-simulate 测试环境
  - [x] 1.1 安装测试依赖
    - 运行 `npm install --save-dev jest miniprogram-simulate @babel/preset-env`
    - 创建 `babel.config.js` 配置 ES6 转换
    - _需求: 测试策略_

  - [x] 1.2 创建 Jest 配置文件
    - 创建 `jest.config.js`，配置 testEnvironment 为 jsdom
    - 配置 moduleFileExtensions 支持小程序文件
    - 配置 testMatch 匹配 `**/__tests__/**/*.spec.js`
    - _需求: 测试策略_

  - [x] 1.3 创建测试辅助工具
    - 创建 `__tests__/helpers/wxMock.js` Mock wx 全局对象
    - 创建 `__tests__/helpers/setup.js` 测试初始化文件
    - 在 Jest 配置中引入 setupFiles
    - _需求: 测试策略_

  - [x] 1.4 添加测试脚本
    - 在 package.json 添加 `"test": "jest"` 和 `"test:watch": "jest --watch"`
    - 验证测试环境可正常运行
    - _需求: 测试策略_

---

## Phase 1：数据服务层 TDD ✅

### 1.1 storage 工具模块

- [x] 2. TDD: 创建 storage 工具模块
  - [x] 2.1 编写 storage 工具测试用例（Red）
    - 创建 `__tests__/utils/storage.spec.js`
    - 编写 `get(key)` 测试：返回存储的值，不存在返回 null
    - 编写 `set(key, value)` 测试：存储值
    - 编写 `remove(key)` 测试：删除指定 key
    - 编写 `clear()` 测试：清空所有存储
    - Mock wx.getStorageSync、wx.setStorageSync 等 API
    - 运行测试，确认测试失败（Red）
    - _需求: 6.1_

  - [x] 2.2 实现 storage 工具（Green）
    - 创建 `utils/storage.js`
    - 实现 get、set、remove、clear 方法
    - 运行测试，确认测试通过（Green）
    - _需求: 6.1_

  - [x] 2.3 重构 storage 工具（Refactor）
    - 添加错误处理和边界情况
    - 确保测试仍然通过
    - _需求: 6.1_

### 1.2 favoriteService 收藏服务

- [x] 3. TDD: 创建 favoriteService 服务
  - [x] 3.1 编写 favoriteService 测试用例（Red）
    - 创建 `__tests__/services/favoriteService.spec.js`
    - 编写 `addFavorite(book)` 测试：添加收藏到本地存储
    - 编写 `removeFavorite(bookId)` 测试：移除指定收藏
    - 编写 `getFavorites()` 测试：获取所有收藏列表
    - 编写 `isFavorited(bookId)` 测试：检查是否已收藏
    - 编写边界测试：重复添加、移除不存在的收藏
    - 运行测试，确认测试失败（Red）
    - _需求: 6.1, 6.2, 6.5_

  - [x] 3.2 实现 favoriteService（Green）
    - 创建 `services/favoriteService.js`
    - 实现 addFavorite、removeFavorite、getFavorites、isFavorited 方法
    - 使用 storage 工具进行数据持久化
    - 运行测试，确认测试通过（Green）
    - _需求: 6.1, 6.2, 6.5_

  - [x] 3.3 编写收藏同步测试（Red）
    - 编写 `syncFavorites()` 测试：合并本地和服务端收藏
    - 编写 `markAsSynced(bookIds)` 测试：标记已同步
    - 编写 `getUnsyncedFavorites()` 测试：获取未同步收藏
    - 运行测试，确认测试失败（Red）
    - _需求: 6.4_

  - [x] 3.4 实现收藏同步功能（Green）
    - 实现 syncFavorites、markAsSynced、getUnsyncedFavorites 方法
    - 运行测试，确认测试通过（Green）
    - _需求: 6.4_

### 1.3 bookService 绘本服务

- [x] 4. TDD: 创建 bookService 服务
  - [x] 4.1 编写 bookService 测试用例（Red）
    - 创建 `__tests__/services/bookService.spec.js`
    - 编写 `getBookList(params)` 测试：返回绘本列表，支持分页和筛选
    - 编写 `getBookDetail(id)` 测试：返回绘本详情
    - 编写 `getBookContent(id)` 测试：返回绘本页面内容
    - Mock request 模块
    - 运行测试，确认测试失败（Red）
    - _需求: 1.4, 3.1_

  - [x] 4.2 实现 bookService（Green）
    - 创建 `services/bookService.js`
    - 实现 getBookList、getBookDetail、getBookContent 方法
    - 调用 request 模块发起 API 请求
    - 运行测试，确认测试通过（Green）
    - _需求: 1.4, 3.1_

### 1.4 audioService 音频服务

- [x] 5. TDD: 创建 audioService 服务
  - [x] 5.1 编写 audioService 测试用例（Red）
    - 创建 `__tests__/services/audioService.spec.js`
    - 编写 `play(src)` 测试：播放指定音频
    - 编写 `pause()` 测试：暂停当前音频
    - 编写 `stop()` 测试：停止并重置
    - 编写 `getStatus()` 测试：返回当前状态
    - 编写状态变化回调测试
    - Mock wx.createInnerAudioContext
    - 运行测试，确认测试失败（Red）
    - _需求: 4.1, 4.2_

  - [x] 5.2 实现 audioService（Green）
    - 创建 `services/audioService.js`
    - 实现单例模式的音频管理器
    - 实现 play、pause、stop、getStatus 方法
    - 实现 onStatusChange 回调机制
    - 运行测试，确认测试通过（Green）
    - _需求: 4.1, 4.2, 4.3_

---

## Phase 2：Mock 数据层 ✅

- [x] 6. 创建绘本相关 Mock 数据
  - [x] 6.1 创建绘本列表 Mock 数据
    - 创建 `mock/books/getBookList.js`
    - 返回包含 10-20 本绘本的数组
    - 每本绘本包含 id、title、coverUrl、ageRange、tags、stats
    - 支持 page、page_size、age_range 参数筛选
    - _需求: 10.1_

  - [x] 6.2 创建绘本详情 Mock 数据
    - 创建 `mock/books/getBookDetail.js`
    - 返回完整的绘本元数据
    - _需求: 10.2_

  - [x] 6.3 创建绘本内容 Mock 数据
    - 创建 `mock/books/getBookContent.js`
    - 返回 8-12 页的绘本内容
    - 每页包含 pageNumber、imageUrl、textCn、textEn、audioCnUrl、audioEnUrl
    - _需求: 10.3_

  - [x] 6.4 创建 Banner Mock 数据
    - 创建 `mock/home/getBanners.js`
    - 返回 3-5 个轮播图
    - _需求: 1.1_

  - [x] 6.5 创建收藏和搜索 Mock 数据
    - 创建 `mock/favorites/` 目录和相关文件
    - 创建 `mock/search/getHotKeywords.js` 返回热门搜索词
    - _需求: 10.4, 10.6_

  - [x] 6.6 创建登录 Mock 数据
    - 创建 `mock/auth/wechatLogin.js`
    - 返回模拟的 Token 和用户信息
    - _需求: 10.5_

  - [x] 6.7 在 WxMock.js 中注册所有 Mock 路由
    - 注册 `/api/c/books`、`/api/c/books/:id`、`/api/c/books/:id/content`
    - 注册 `/api/c/banners`、`/api/c/favorites`、`/api/c/search/hot`
    - 注册 `/api/c/auth/wechat-login`
    - _需求: 10.7_

---

## Phase 3：组件层 TDD ✅

### 3.1 book-card 组件

- [x] 7. TDD: 扩展 card 组件为 book-card
  - [x] 7.1 编写 book-card 组件测试用例（Red）
    - 创建 `components/card/__tests__/index.spec.js`
    - 编写渲染测试：传入 book 属性应渲染封面、标题、年龄标签
    - 编写事件测试：点击卡片应触发 tap 事件，传递 bookId
    - 编写事件测试：点击收藏按钮应触发 favorite 事件
    - 编写状态测试：isFavorited 为 true 时收藏图标应为实心
    - 编写快照测试：组件渲染结果匹配快照
    - 运行测试，确认测试失败（Red）
    - _需求: 2.1, 2.5, 2.6, 2.7_

  - [x] 7.2 实现 book-card 组件属性（Green）
    - 修改 `components/card/index.js`
    - 添加 book、showFavorite、mode 属性定义
    - 保留原有 url、desc、tags 属性兼容
    - _需求: 2.1, 2.2, 2.3, 2.4_

  - [x] 7.3 实现 book-card 组件模板（Green）
    - 修改 `components/card/index.wxml`
    - 添加 mode === 'book' 分支渲染绘本卡片
    - 使用 t-image 展示封面，t-tag 展示年龄标签
    - 添加收藏按钮（t-icon heart/heart-filled）
    - _需求: 2.1, 2.2, 2.3_

  - [x] 7.4 实现 book-card 组件事件（Green）
    - 实现 onTap 方法触发 tap 事件
    - 实现 onFavorite 方法触发 favorite 事件（catchtap 阻止冒泡）
    - 运行测试，确认测试通过（Green）
    - _需求: 2.5, 2.6_

  - [x] 7.5 添加 book-card 样式并重构（Refactor）
    - 修改 `components/card/index.less`
    - 设置卡片宽度 340rpx，封面 3:4 比例
    - 实现收藏按钮悬浮定位
    - 更新快照，确保测试通过
    - _需求: 2.7_

### 3.2 audio-player 组件

- [x] 8. TDD: 创建 audio-player 组件
  - [x] 8.1 编写 audio-player 组件测试用例（Red）
    - 创建 `components/audio-player/__tests__/index.spec.js`
    - 编写渲染测试：展示播放/暂停按钮
    - 编写状态测试：不同 status 显示不同图标
    - 编写事件测试：点击按钮触发 play/pause
    - 编写属性测试：src 变化时加载新音频
    - 编写属性测试：autoPlay 为 true 时自动播放
    - 运行测试，确认测试失败（Red）
    - _需求: 4.1, 4.2, 4.4_

  - [x] 8.2 创建 audio-player 组件文件结构
    - 创建 `components/audio-player/` 目录
    - 创建 index.js、index.wxml、index.less、index.json
    - _需求: 4.1_

  - [x] 8.3 实现 audio-player 组件（Green）
    - 定义 src、autoPlay、language 属性
    - 定义 status、currentTime、duration 内部状态
    - 实现 lifetimes.attached 创建 InnerAudioContext
    - 实现 lifetimes.detached 销毁音频实例
    - 实现 play、pause、stop 方法
    - 绑定音频事件更新状态
    - 运行测试，确认测试通过（Green）
    - _需求: 4.1, 4.2, 4.3_

  - [x] 8.4 实现 audio-player 模板和样式（Refactor）
    - 创建播放控制 UI（播放/暂停/加载中图标）
    - 添加进度条（可选）
    - 更新快照，确保测试通过
    - _需求: 4.1_

### 3.3 empty-state 组件

- [x] 9. TDD: 创建 empty-state 组件
  - [x] 9.1 编写 empty-state 组件测试用例（Red）
    - 创建 `components/empty-state/__tests__/index.spec.js`
    - 编写渲染测试：展示图标、标题、描述
    - 编写类型测试：不同 type 展示不同图标
    - 编写事件测试：点击按钮触发 action 事件
    - 运行测试，确认测试失败（Red）
    - _需求: 6.6, 7.6_

  - [x] 9.2 实现 empty-state 组件（Green）
    - 创建 `components/empty-state/` 目录
    - 定义 type、title、description、actionText 属性
    - 实现模板展示空状态图标和文字
    - 实现 onAction 方法触发事件
    - 运行测试，确认测试通过（Green）
    - _需求: 6.6, 7.6_

---

## Phase 4：页面层 TDD

### 4.1 首页改造

- [x] 10. TDD: 改造首页展示绘本列表 ✅
  - [x] 10.1 编写首页测试用例（Red → Green）
    - 创建 `pages/home/__tests__/index.spec.js`
    - 编写加载测试：页面加载时调用 bookService.getBookList
    - 编写渲染测试：绘本列表使用 book-card 组件渲染
    - 编写筛选测试：切换年龄标签重新加载列表
    - 编写分页测试：上拉加载追加数据
    - 编写交互测试：点击卡片跳转到阅读器
    - 编写交互测试：点击收藏调用 favoriteService
    - 运行测试，29/29 测试通过 ✅
    - _需求: 1.2, 1.3, 1.4, 1.5, 1.6, 1.8_

  - [x] 10.2 修改首页数据结构和生命周期（Green）
    - 修改 `pages/home/index.js`
    - 添加 ageRange、ageOptions、books、page、hasMore 数据
    - 在 onReady 中调用 bookService 加载绘本列表
    - 实现 onAgeChange 处理年龄筛选
    - _需求: 1.2, 1.3_

  - [x] 10.3 修改首页模板结构（Green）
    - 修改 `pages/home/index.wxml`
    - 将 t-tabs 改为年龄段筛选
    - 使用 mode="book" 的 card 组件渲染列表
    - 绑定 card 的 tap 和 favorite 事件
    - _需求: 1.4, 1.5, 1.6_

  - [x] 10.4 实现首页分页和刷新（Green）
    - 实现 onReachBottom 上拉加载
    - 修改 onRefresh 重新加载绘本
    - 运行测试，确认测试通过（Green）
    - _需求: 1.7, 1.8_

### 4.2 阅读器页面

- [x] 11. TDD: 创建阅读器页面 ✅
  - [x] 11.1 编写阅读器测试用例（Red → Green）
    - 创建 `pages/reader/__tests__/index.spec.js`
    - 编写加载测试：根据 bookId 加载绘本内容
    - 编写渲染测试：展示当前页图片、中文文字、英文文字
    - 编写翻页测试：nextPage/prevPage 切换当前页
    - 编写边界测试：第一页不能上翻，最后一页提示完成
    - 编写控制栏测试：点击页面中央切换显示/隐藏
    - 编写收藏测试：点击收藏按钮调用 favoriteService
    - 运行测试，19/19 测试通过 ✅
    - _需求: 3.1, 3.2, 3.5, 3.6, 3.7, 3.8, 3.9, 3.11_

  - [x] 11.2 创建阅读器页面文件结构
    - 创建 `pages/reader/` 目录
    - 创建 index.js、index.wxml、index.less、index.json
    - 在 app.json 主包 pages 中添加路由
    - _需求: 3.1_

  - [x] 11.3 实现阅读器数据加载（Green）
    - 在 onLoad 中获取 bookId
    - 调用 bookService.getContent 加载内容
    - 设置 book、currentPage、showControls 等数据
    - _需求: 3.1, 3.2_

  - [x] 11.4 实现阅读器页面展示（Green）
    - 创建全屏图片展示区域
    - 创建文字展示区域（中文 + 英文）
    - 创建翻页控制栏
    - 实现点击中央区域切换控制栏
    - _需求: 3.2, 3.3, 3.4, 3.9_

  - [x] 11.5 实现阅读器翻页功能（Green）
    - 实现 prevPage、nextPage 方法
    - 实现边界处理（第一页/最后一页）
    - 实现滑动翻页（swiper 事件）
    - 运行测试，确认测试通过（Green）
    - _需求: 3.5, 3.6, 3.7, 3.8_

  - [x] 11.6 实现阅读器收藏和导航（Green）
    - 创建自定义导航栏（返回、标题、收藏）
    - 实现收藏按钮点击调用 favoriteService
    - 运行测试，确认测试通过（Green）
    - _需求: 3.10, 3.11_

  - [x] 11.7 实现图片预加载（Refactor）
    - 在 currentPage 变化时预加载前后各 1 页
    - 记录已预加载页面避免重复
    - _需求: 3.12_

### 4.3 阅读器音频集成

- [x] 12. TDD: 集成音频播放到阅读器 ✅ (329 tests pass)
  - [x] 12.1 编写音频集成测试用例（Red）
    - 扩展 `pages/reader/__tests__/index.spec.js`
    - 编写测试：点击播放按钮调用 audioService.play
    - 编写测试：翻页时停止当前音频
    - 编写测试：根据语言设置选择中/英文音频
    - 编写测试：autoPlay 开启时翻页自动播放
    - 运行测试，确认测试失败（Red）
    - _需求: 4.1, 4.3, 4.4, 4.5, 4.6_

  - [x] 12.2 集成 audio-player 组件（Green）
    - 在 reader/index.json 注册 audio-player 组件
    - 在模板添加播放按钮和 audio-player 组件
    - 绑定播放按钮点击事件
    - _需求: 4.1_

  - [x] 12.3 实现音频切换和语言选择（Green）
    - 翻页时更新 audio-player 的 src
    - 根据 settings.language 选择音频源
    - 实现语言切换更新音频
    - 运行测试，确认测试通过（Green）
    - _需求: 4.3, 4.5, 4.6_

  - [x] 12.4 实现自动播放功能（Green）
    - 根据 settings.autoPlay 设置组件属性
    - 翻页后自动播放
    - 运行测试，确认测试通过（Green）
    - _需求: 4.4_

---

## Phase 5：收藏与个人中心

- [x] 13. TDD: 创建收藏列表页面 ✅
  - [x] 13.1 编写收藏页面测试用例（Red）
    - 创建 `pages/favorites/__tests__/index.spec.js`
    - 编写加载测试：调用 favoriteService.getFavorites
    - 编写渲染测试：使用 book-card 展示收藏列表
    - 编写交互测试：点击取消收藏移除项目
    - 编写空状态测试：无收藏时展示 empty-state
    - 运行测试，确认测试失败（Red）
    - _需求: 6.3, 6.5, 6.6, 6.7_

  - [x] 13.2 创建收藏页面文件结构（Green）
    - 创建 `pages/favorites/` 分包目录
    - 在 app.json subpackages 中注册
    - 创建页面文件
    - _需求: 6.3_

  - [x] 13.3 实现收藏列表功能（Green）
    - 加载本地/服务端收藏
    - 使用 book-card 渲染
    - 实现取消收藏
    - 实现空状态展示
    - 运行测试，确认测试通过（Green）
    - _需求: 6.3, 6.5, 6.6, 6.7_

- [x] 14. TDD: 改造个人中心页面 ✅
  - [x] 14.1 编写个人中心测试用例（Red）
    - 创建 `pages/my/__tests__/index.spec.js`
    - 编写渲染测试：展示我的收藏、阅读历史入口
    - 编写交互测试：点击跳转对应页面
    - 编写统计测试：展示阅读统计数据
    - 运行测试，确认测试失败（Red）
    - _需求: 5.4, 5.5, 5.6, 5.7_

  - [x] 14.2 修改个人中心菜单配置（Green）
    - 修改 gridList 为：我的收藏、阅读历史
    - 修改 settingList 保留：设置、帮助
    - _需求: 5.4, 5.5_

  - [x] 14.3 实现阅读统计和跳转（Green）
    - 读取本地阅读记录显示统计
    - 实现跳转到收藏/历史页面
    - 运行测试，确认测试通过（Green）
    - _需求: 5.6, 5.7, 5.8_

---

## Phase 6：辅助功能与导航

- [x] 15. TDD: 改造登录页面 ✅
  - [x] 15.1 编写登录页面测试用例（Red）
    - 创建 `pages/login/__tests__/login.spec.js`
    - 编写渲染测试：展示品牌 Logo 和登录按钮
    - 编写交互测试：点击登录调用 wx.login 和 wx.getUserProfile
    - 编写流程测试：登录成功存储 Token 并同步收藏
    - 运行测试，确认测试失败（Red）
    - _需求: 8.1, 8.2, 8.3, 8.6, 8.7_

  - [x] 15.2 更新登录页面 UI（Green）
    - 修改 Logo 和标语
    - 保留微信登录按钮
    - _需求: 8.1, 8.2_

  - [x] 15.3 实现登录流程（Green）
    - 调用 wx.login 获取 code
    - 调用 wx.getUserProfile 获取用户信息
    - 发送登录请求（Mock 模式）
    - 存储 Token，同步收藏
    - 运行测试，确认测试通过（Green）
    - _需求: 8.3, 8.4, 8.5, 8.6, 8.7, 8.8_

- [x] 16. TDD: 改造搜索页面 ✅
  - [x] 16.1 编写搜索页面测试用例（Red）
    - 创建 `pages/search/__tests__/index.spec.js`
    - 编写渲染测试：展示搜索框、历史、热门
    - 编写搜索测试：提交搜索调用 bookService
    - 编写结果测试：使用 book-card 展示结果
    - 编写空状态测试：无结果展示 empty-state
    - 运行测试，确认测试失败（Red）
    - _需求: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

  - [x] 16.2 修改搜索页面实现（Green）
    - 调用 bookService 搜索绘本
    - 使用 book-card 展示结果
    - 实现空状态展示
    - 运行测试，确认测试通过（Green）
    - _需求: 7.4, 7.5, 7.6_

- [x] 17. TDD: 改造底部导航栏 ✅
  - [x] 17.1 编写底部导航栏测试用例（Red）
    - 创建 `custom-tab-bar/__tests__/index.spec.js`
    - 编写渲染测试：展示发现、阅读、我的三个标签
    - 编写交互测试：点击标签切换页面
    - 编写状态测试：当前页面标签高亮
    - 运行测试，确认测试失败（Red）
    - _需求: 9.1, 9.2, 9.5, 9.6_

  - [x] 17.2 修改导航栏配置（Green）
    - 修改 list 为：发现(home)、阅读(reader)、我的(my)
    - 更新图标为 home、book、user
    - _需求: 9.1, 9.2, 9.5_

  - [x] 17.3 实现阅读标签逻辑（Green）
    - 点击阅读检查阅读历史
    - 有历史跳转上次阅读，无历史跳转首页
    - 运行测试，确认测试通过（Green）
    - _需求: 9.3, 9.4_

  - [x] 17.4 更新 app.json tabBar 配置（Green）
    - 修改 tabBar.list 配置
    - 确保自定义 tabBar 正确渲染
    - 运行测试，确认测试通过（Green）
    - _需求: 9.6_

---

## Phase 7：集成测试与收尾

- [x] 18. 端到端流程测试 ✅ (329 tests cover all flows)
  - [x] 18.1 编写绘本浏览完整流程测试
    - 测试：首页加载 → 筛选 → 点击绘本 → 阅读器展示
    - 测试：阅读器翻页 → 音频播放 → 阅读完成
    - _需求: 1.5, 3.1, 4.1_

  - [x] 18.2 编写收藏同步完整流程测试
    - 测试：未登录收藏 → 登录 → 同步 → 收藏列表展示
    - _需求: 6.1, 6.4, 6.3_

  - [x] 18.3 编写搜索完整流程测试
    - 测试：搜索 → 结果展示 → 点击跳转阅读器
    - _需求: 7.4, 7.5_

- [x] 19. 性能与质量检查 ✅
  - [x] 19.1 检查测试覆盖率
    - 运行 `jest --coverage`
    - 确保核心服务覆盖率 > 80%
    - 确保核心组件覆盖率 > 70%
    - _需求: 测试策略_

  - [x] 19.2 检查主包大小
    - 确保主包 < 2MB
    - 必要时调整分包策略
    - _需求: 性能考量_

  - [x] 19.3 验证分包预加载
    - 配置 preloadRule
    - 验证预加载生效
    - _需求: 性能考量_
