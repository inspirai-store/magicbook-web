/**
 * Magic Book 小程序 - 应用入口
 */

App({
  /**
   * 应用启动
   */
  onLaunch() {
    // 检查更新
    this.checkUpdate();

    // 获取系统信息
    this.getSystemInfo();
  },

  /**
   * 全局数据
   */
  globalData: {
    userInfo: null,
    systemInfo: null,
    statusBarHeight: 0,
    navBarHeight: 44,
  },

  /**
   * 检查小程序更新
   */
  checkUpdate() {
    if (!wx.getUpdateManager) return;

    const updateManager = wx.getUpdateManager();

    updateManager.onCheckForUpdate((res) => {
      // console.log('检查更新:', res.hasUpdate);
    });

    updateManager.onUpdateReady(() => {
      wx.showModal({
        title: '更新提示',
        content: '新版本已准备好，是否重启应用？',
        success(res) {
          if (res.confirm) {
            updateManager.applyUpdate();
          }
        },
      });
    });

    updateManager.onUpdateFailed(() => {
      console.warn('新版本下载失败');
    });
  },

  /**
   * 获取系统信息
   */
  getSystemInfo() {
    try {
      const systemInfo = wx.getSystemInfoSync();
      const menuButtonInfo = wx.getMenuButtonBoundingClientRect();

      this.globalData.systemInfo = systemInfo;
      this.globalData.statusBarHeight = systemInfo.statusBarHeight || 0;

      // 计算导航栏高度
      if (menuButtonInfo) {
        const navBarHeight = (menuButtonInfo.top - systemInfo.statusBarHeight) * 2 + menuButtonInfo.height;
        this.globalData.navBarHeight = navBarHeight;
      }
    } catch (e) {
      console.warn('获取系统信息失败:', e);
    }
  },
});
