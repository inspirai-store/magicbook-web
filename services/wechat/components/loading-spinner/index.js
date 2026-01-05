/**
 * LoadingSpinner 加载动画组件
 */

Component({
  options: {
    styleIsolation: 'apply-shared',
  },

  properties: {
    // 尺寸: small | medium | large
    size: {
      type: String,
      value: 'medium',
    },
    // 加载文字
    text: {
      type: String,
      value: '',
    },
    // 自定义类名
    customClass: {
      type: String,
      value: '',
    },
  },
});
