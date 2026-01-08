# 设计文档：微信小程序渐进式开发

## 概述

本文档描述 Magic Book 微信小程序的技术设计方案，采用渐进式改造策略，最大程度复用现有 TDesign 模板的组件和基础设施。

### 设计原则

1. **最小侵入**：优先扩展现有组件，而非重写
2. **向后兼容**：保留模板的 Mock 系统和开发工具
3. **分层解耦**：数据层、业务层、视图层分离
4. **本地优先**：核心功能离线可用

---

## 架构

### 整体架构图

```mermaid
graph TB
    subgraph 视图层
        A[pages/home] --> C1[book-card 组件]
        B[pages/reader] --> C2[audio-player 组件]
        D[pages/my] --> C3[复用现有组件]
        E[pages/favorites] --> C1
        F[pages/search] --> C1
    end

    subgraph 业务层
        S1[bookService] --> API
        S2[favoriteService] --> Storage
        S3[audioService] --> WxAudio
        S4[userService] --> API
    end

    subgraph 数据层
        API[api/request.js]
        Storage[wx.storage]
        WxAudio[wx.createInnerAudioContext]
        Mock[mock/*]
    end

    API --> Mock
    API --> Backend[后端 API]
```

### 目录结构变更

```
app/
├── api/
│   └── request.js          # 复用现有请求模块
├── components/
│   ├── card/               # 扩展为 book-card
│   │   ├── index.js        # 新增 book 相关属性
│   │   ├── index.wxml      # 调整布局
│   │   └── index.less
│   ├── nav/                # 复用现有导航组件
│   ├── audio-player/       # 新增：语音播放组件
│   │   ├── index.js
│   │   ├── index.wxml
│   │   └── index.less
│   └── empty-state/        # 新增：空状态组件
│       ├── index.js
│       ├── index.wxml
│       └── index.less
├── pages/
│   ├── home/               # 改造：绘本发现页
│   ├── reader/             # 新增：阅读器页面
│   │   ├── index.js
│   │   ├── index.wxml
│   │   ├── index.less
│   │   └── index.json
│   ├── favorites/          # 新增：收藏页（分包）
│   ├── my/                 # 改造：个人中心
│   ├── search/             # 改造：搜索页
│   ├── login/              # 改造：登录页
│   └── setting/            # 保留现有
├── services/               # 新增：业务服务层
│   ├── bookService.js      # 绘本数据服务
│   ├── favoriteService.js  # 收藏服务
│   ├── audioService.js     # 音频播放服务
│   └── userService.js      # 用户服务
├── mock/
│   ├── books/              # 新增：绘本 Mock 数据
│   │   ├── getBookList.js
│   │   ├── getBookDetail.js
│   │   └── getBookContent.js
│   ├── favorites/          # 新增：收藏 Mock 数据
│   └── search/             # 改造现有搜索 Mock
├── utils/
│   ├── eventBus.js         # 复用现有
│   └── storage.js          # 新增：本地存储工具
└── custom-tab-bar/         # 改造：调整标签项
```

---

## 组件与接口

### 1. book-card 组件（扩展现有 card）

**文件**：`components/card/index.js`

**扩展属性**：

```javascript
Component({
  properties: {
    // 保留原有属性
    url: String,
    desc: String,
    tags: Array,

    // 新增绘本属性
    book: {
      type: Object,
      value: null  // { id, title, coverUrl, ageRange, tags, isFavorited }
    },
    showFavorite: {
      type: Boolean,
      value: true
    },
    // 模式切换：兼容原有 card 和新的 book-card
    mode: {
      type: String,
      value: 'legacy'  // 'legacy' | 'book'
    }
  },

  methods: {
    onTap() {
      if (this.data.mode === 'book') {
        this.triggerEvent('tap', { bookId: this.data.book.id });
      }
    },
    onFavorite(e) {
      e.stopPropagation();
      this.triggerEvent('favorite', {
        bookId: this.data.book.id,
        isFavorited: !this.data.book.isFavorited
      });
    }
  }
});
```

**模板结构**：

```xml
<!-- 兼容模式：原有卡片 -->
<view wx:if="{{mode === 'legacy'}}" class="card">
  <t-image src="{{url}}" ... />
  <view class="desc">{{desc}}</view>
  <view class="tags">...</view>
</view>

<!-- 绘本模式：新卡片 -->
<view wx:else class="book-card" bindtap="onTap">
  <view class="cover-wrapper">
    <t-image src="{{book.coverUrl}}" mode="aspectFill" lazy-load />
    <view wx:if="{{showFavorite}}" class="favorite-btn" catchtap="onFavorite">
      <t-icon name="{{book.isFavorited ? 'heart-filled' : 'heart'}}"
              color="{{book.isFavorited ? '#e34d59' : '#fff'}}" />
    </view>
  </view>
  <view class="book-info">
    <text class="title">{{book.title}}</text>
    <t-tag size="small" variant="light">{{book.ageRange}}</t-tag>
  </view>
</view>
```

---

### 2. audio-player 组件（新增）

**文件**：`components/audio-player/index.js`

**接口定义**：

```javascript
Component({
  properties: {
    src: String,           // 音频 URL
    autoPlay: Boolean,     // 自动播放
    language: {
      type: String,
      value: 'cn'          // 'cn' | 'en'
    }
  },

  data: {
    status: 'idle',        // 'idle' | 'loading' | 'playing' | 'paused' | 'error'
    currentTime: 0,
    duration: 0
  },

  lifetimes: {
    attached() {
      this.audioContext = wx.createInnerAudioContext();
      this.bindAudioEvents();
    },
    detached() {
      this.audioContext?.destroy();
    }
  },

  observers: {
    'src': function(newSrc) {
      if (newSrc) {
        this.loadAudio(newSrc);
      }
    }
  },

  methods: {
    loadAudio(src) {
      this.audioContext.src = src;
      this.setData({ status: 'loading' });
    },
    play() {
      this.audioContext.play();
    },
    pause() {
      this.audioContext.pause();
    },
    stop() {
      this.audioContext.stop();
      this.setData({ status: 'idle', currentTime: 0 });
    },
    bindAudioEvents() {
      this.audioContext.onCanplay(() => {
        this.setData({
          status: 'idle',
          duration: this.audioContext.duration
        });
        if (this.data.autoPlay) {
          this.play();
        }
      });
      this.audioContext.onPlay(() => this.setData({ status: 'playing' }));
      this.audioContext.onPause(() => this.setData({ status: 'paused' }));
      this.audioContext.onEnded(() => {
        this.setData({ status: 'idle', currentTime: 0 });
        this.triggerEvent('ended');
      });
      this.audioContext.onError((err) => {
        this.setData({ status: 'error' });
        this.triggerEvent('error', err);
      });
    }
  }
});
```

---

### 3. 页面接口

#### 3.1 首页（pages/home）

**数据接口**：

```javascript
// 获取绘本列表
GET /api/c/books
Query: { page, page_size, age_range, tag }
Response: {
  books: [{ id, title, coverUrl, ageRange, tags, stats }],
  pagination: { page, pageSize, total }
}

// 获取 Banner
GET /api/c/banners
Response: {
  banners: [{ id, imageUrl, bookId, linkType }]
}
```

**页面数据结构**：

```javascript
Page({
  data: {
    // 复用现有
    enable: false,           // 下拉刷新状态
    swiperList: [],          // Banner 列表

    // 新增
    ageRange: 'all',         // 当前筛选年龄段
    ageOptions: [
      { value: 'all', label: '全部' },
      { value: '0-3', label: '0-3岁' },
      { value: '3-6', label: '3-6岁' },
      { value: '6-9', label: '6-9岁' },
      { value: '9+', label: '9岁以上' }
    ],
    books: [],               // 绘本列表
    page: 1,
    hasMore: true,
    loading: false
  }
});
```

#### 3.2 阅读器页面（pages/reader）

**数据接口**：

```javascript
// 获取绘本内容
GET /api/c/books/:id/content
Response: {
  book: {
    id, title, pageCount,
    pages: [{
      pageNumber,
      imageUrl,
      textCn,
      textEn,
      audioCnUrl,
      audioEnUrl
    }]
  }
}
```

**页面数据结构**：

```javascript
Page({
  data: {
    book: null,              // 绘本数据
    currentPage: 0,          // 当前页索引
    showControls: true,      // 显示控制栏
    isFavorited: false,      // 收藏状态

    // 阅读设置
    settings: {
      language: 'cn',        // 'cn' | 'en' | 'both'
      fontSize: 'medium',    // 'small' | 'medium' | 'large'
      autoPlay: false
    },

    // 音频状态
    audioStatus: 'idle',

    // 预加载状态
    preloadedPages: {}
  }
});
```

---

## 数据模型

### 本地存储结构

```javascript
// wx.storage Keys

// 用户 Token
'access_token': String

// 用户信息
'user_info': {
  id: Number,
  openId: String,
  nickname: String,
  avatarUrl: String
}

// 阅读设置
'reading_settings': {
  language: 'cn' | 'en' | 'both',
  fontSize: 'small' | 'medium' | 'large',
  autoPlay: Boolean
}

// 搜索历史
'search_history': String[]  // 最多 20 条

// 本地收藏（未登录时使用）
'local_favorites': [{
  bookId: Number,
  title: String,
  coverUrl: String,
  ageRange: String,
  createdAt: Number,  // timestamp
  synced: Boolean
}]

// 阅读进度
'reading_progress': {
  [bookId]: {
    currentPage: Number,
    lastReadAt: Number
  }
}
```

---

## 错误处理

### 错误类型与处理策略

| 错误类型 | 场景 | 处理策略 |
|---------|------|---------|
| 网络错误 | API 请求失败 | Toast 提示 + 重试按钮 |
| 资源加载失败 | 图片/音频加载失败 | 占位图 + 重试 |
| Token 过期 | 401 响应 | 清除 Token + 跳转登录 |
| 数据为空 | 列表无数据 | 展示 empty-state 组件 |
| 业务错误 | 收藏失败等 | Toast 提示错误信息 |

### 全局错误拦截

```javascript
// api/request.js 扩展
function request(url, method = 'GET', data = {}) {
  return new Promise((resolve, reject) => {
    wx.request({
      // ...existing config
      success(res) {
        if (res.statusCode === 401) {
          // Token 过期处理
          wx.removeStorageSync('access_token');
          wx.navigateTo({ url: '/pages/login/login' });
          reject(new Error('登录已过期'));
          return;
        }
        if (res.statusCode >= 400) {
          wx.showToast({ title: res.data.message || '请求失败', icon: 'none' });
          reject(res.data);
          return;
        }
        resolve(res);
      },
      fail(err) {
        wx.showToast({ title: '网络连接失败', icon: 'none' });
        reject(err);
      }
    });
  });
}
```

---

## 测试策略

### 测试层级

```mermaid
graph TB
    A[单元测试] --> B[组件测试]
    B --> C[页面测试]
    C --> D[E2E 测试]

    A1[services/*] --> A
    A2[utils/*] --> A

    B1[book-card] --> B
    B2[audio-player] --> B

    C1[home 页面] --> C
    C2[reader 页面] --> C

    D1[绘本浏览流程] --> D
    D2[收藏同步流程] --> D
```

### 测试框架

- 单元测试：Jest + miniprogram-simulate
- 组件测试：Jest 快照测试
- E2E 测试：微信小程序自动化 SDK

### 关键测试用例

| 模块 | 测试用例 | 类型 |
|------|---------|------|
| book-card | 点击卡片触发 tap 事件 | 组件 |
| book-card | 点击收藏按钮触发 favorite 事件 | 组件 |
| book-card | 渲染快照匹配 | 组件 |
| audio-player | 播放/暂停状态切换 | 组件 |
| favoriteService | 本地收藏 CRUD | 单元 |
| favoriteService | 登录后同步 | 单元 |
| home 页面 | 年龄筛选功能 | 页面 |
| reader 页面 | 翻页功能 | 页面 |

---

## 技术决策

### 1. 组件扩展 vs 新建

**决策**：扩展现有 card 组件，通过 `mode` 属性切换模式

**理由**：
- 保持向后兼容，不影响模板其他使用场景
- 减少重复代码
- 渐进式改造，风险可控

### 2. 本地收藏存储

**决策**：使用 wx.storage 而非 IndexedDB

**理由**：
- 小程序环境 IndexedDB 支持有限
- wx.storage 同步 API 更简单
- 收藏数据量不大，storage 足够

### 3. 音频管理

**决策**：封装为独立组件，单例音频上下文

**理由**：
- 避免多个音频实例冲突
- 统一管理播放状态
- 页面切换时自动停止

### 4. Mock 数据结构

**决策**：扩展现有 Mock 系统，保持相同拦截模式

**理由**：
- 复用模板的 WxMock.js 基础设施
- 前后端并行开发
- 测试更方便

---

## 性能考量

### 首屏优化

1. **分包加载**：reader、favorites、search 作为分包
2. **预加载配置**：
   ```json
   "preloadRule": {
     "pages/home/index": {
       "network": "all",
       "packages": ["pages/reader"]
     }
   }
   ```

### 图片优化

1. 列表封面：使用 400px 宽缩略图
2. 阅读器大图：按需加载，预加载前后 1 页
3. 使用 t-image 组件的 lazy-load 属性

### 音频优化

1. 当前页音频优先加载
2. 预加载下一页音频
3. 页面离开时销毁音频实例

---

## 兼容性

### 基础库版本

最低支持：2.6.5（与模板保持一致）

### API 兼容性

| API | 最低版本 | 降级方案 |
|-----|---------|---------|
| wx.getUserProfile | 2.10.4 | wx.getUserInfo |
| InnerAudioContext | 1.6.0 | - |
| wx.createSelectorQuery | 1.4.0 | - |

---

## 里程碑关系

```mermaid
gantt
    title 开发里程碑
    dateFormat  YYYY-MM-DD
    section Phase 1
    首页改造          :a1, 2026-01-09, 3d
    book-card 扩展    :a2, 2026-01-09, 2d
    Mock 数据         :a3, 2026-01-10, 2d
    section Phase 2
    阅读器页面        :b1, after a1, 4d
    audio-player     :b2, after a1, 2d
    翻页与预加载      :b3, after b1, 2d
    section Phase 3
    个人中心改造      :c1, after b1, 2d
    收藏功能          :c2, after c1, 3d
    section Phase 4
    搜索改造          :d1, after c2, 2d
    登录改造          :d2, after c2, 2d
    导航栏调整        :d3, after d1, 1d
```
