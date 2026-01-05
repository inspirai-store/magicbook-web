/**
 * Magic Book 自定义 TabBar 组件
 */

Component({
  data: {
    value: '', // 初始值设置为空，避免第一次加载时闪烁
    list: [
      {
        icon: 'browse',
        value: 'gallery',
        label: '绘本馆',
      },
      {
        icon: 'user',
        value: 'my',
        label: '我的',
      },
    ],
  },

  lifetimes: {
    ready() {
      const pages = getCurrentPages();
      const curPage = pages[pages.length - 1];

      if (curPage) {
        const nameRe = /pages\/(\w+)\/index/.exec(curPage.route);
        if (nameRe && nameRe[1]) {
          this.setData({
            value: nameRe[1],
          });
        }
      }
    },
  },

  methods: {
    handleChange(e) {
      const { value } = e.detail;
      wx.switchTab({ url: `/pages/${value}/index` });
    },
  },
});
