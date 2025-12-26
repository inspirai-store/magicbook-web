# H5 绘本应用

移动端优先的儿童绘本阅读体验，采用梦幻风格设计。

## 功能特性

- 📱 **移动端优先**：专为手机浏览器设计，支持触摸操作
- 🎨 **梦幻 UI**：柔和渐变背景、毛玻璃卡片、流畅动画
- 📖 **沉浸式阅读**：全屏图片展示、双语文本、音频播放
- 💝 **收藏管理**：本地收藏，登录后同步
- 💬 **反馈系统**：标签式反馈，帮助改进内容

## 快速开始

### 安装依赖

```bash
# 在项目根目录
yarn install
```

### 开发模式

```bash
# 方式 1：使用 Makefile
make h5-dev

# 方式 2：直接使用 yarn
yarn workspace h5 dev
```

应用将在 `http://localhost:13002` 启动。

### 构建生产版本

```bash
# 方式 1：使用 Makefile
make h5

# 方式 2：直接使用 yarn
yarn workspace h5 build
```

构建产物在 `h5/dist` 目录。

## 移动端测试

### Chrome DevTools 模拟

1. 打开 Chrome DevTools (F12)
2. 点击设备工具栏图标 (Ctrl+Shift+M)
3. 选择设备：iPhone 12 Pro / iPhone SE / iPad
4. 测试触摸交互、滚动、安全区域

### 真机测试

1. 确保手机和电脑在同一局域网
2. 获取电脑 IP 地址：
   ```bash
   # macOS/Linux
   ifconfig | grep "inet "
   # Windows
   ipconfig
   ```
3. 在手机浏览器访问：`http://<电脑IP>:13002`

示例：`http://192.168.1.100:13002`

### 建议测试设备

- **iOS**: Safari (iPhone 12+, iPad)
- **Android**: Chrome (小米、华为、OPPO 等)

## 页面导航

```
/ (欢迎页)
├── /gallery (精选绘本)
│   └── /reader/:id (阅读器)
├── /favorites (收藏夹)
└── /feedback-history (反馈历史)
```

## 技术栈

- **框架**: React 19 + TypeScript
- **构建工具**: Vite 6
- **路由**: React Router v7
- **样式**: Tailwind CSS 3
- **动画**: Framer Motion
- **共享库**: `@yuni-ai/core` (API client, types, services)

## 项目结构

```
h5/
├── src/
│   ├── components/          # 可复用组件
│   │   ├── GlassCard.tsx
│   │   ├── H5BookCard.tsx
│   │   └── TagPickerModal.tsx
│   ├── pages/               # 页面组件
│   │   ├── WelcomePage.tsx
│   │   ├── GalleryPage.tsx
│   │   ├── ReaderPage.tsx
│   │   ├── FavoritesPage.tsx
│   │   └── FeedbackHistoryPage.tsx
│   ├── utils/               # 工具函数
│   │   ├── cn.ts
│   │   └── audioUtils.ts
│   ├── App.tsx
│   ├── AppRoutes.tsx
│   └── main.tsx
├── index.html
├── package.json
├── vite.config.ts
├── tailwind.config.js
└── tsconfig.json
```

## 设计参考

UI 设计参考位于 `ui/meta/` 目录：

- `导览页_欢迎界面.png` - 欢迎页设计
- `封面页_绘本列表.png` - 绘本展示柜
- `主绘本阅读页_文字版.png` - 阅读器界面
- `标签选择界面_喜欢选项.png` - 正面反馈标签
- `标签选择界面_不喜欢选项.png` - 负面反馈标签
- `收藏页_我的喜欢.png` - 收藏夹界面

## 注意事项

### 安全区域

已在 `index.html` 中配置安全区域适配：

```css
body {
  padding: env(safe-area-inset-top) env(safe-area-inset-right) 
           env(safe-area-inset-bottom) env(safe-area-inset-left);
}
```

### 性能优化

- 图片懒加载
- 路由级别代码分割
- Tailwind CSS 按需引入
- Framer Motion 动画优化

### 浏览器兼容性

- iOS Safari 14+
- Android Chrome 90+
- 支持现代 ES2022 特性

## API 集成

H5 应用通过 `@yuni-ai/core` 库调用后端 API：

- **绘本列表**: `getPublishedBooks()`
- **绘本详情**: `getBookById(id)`
- **收藏管理**: `addFavorite()`, `removeFavorite()`, `getFavorites()`
- **反馈提交**: `submitFeedback()`, `getFeedbackHistory()`

后端需要实现对应的 C 端 API 接口（见 `go/internal/handlers/`）。

## 故障排查

### 端口被占用

```bash
# 查看占用端口的进程
lsof -i :13002

# 杀死进程
kill -9 <PID>
```

### 依赖问题

```bash
# 清理并重新安装
yarn cache clean
rm -rf node_modules
yarn install
```

### 样式不生效

```bash
# 检查 Tailwind 配置
yarn workspace h5 dev

# 检查 postcss.config.js
cat postcss.config.js
```

## 后续计划

- [ ] PWA 支持（离线缓存）
- [ ] 微信小程序适配
- [ ] 抖音小程序适配
- [ ] 分享功能（生成海报）
- [ ] 阅读进度记录
- [ ] 更多个性化推荐

