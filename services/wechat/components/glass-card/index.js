/**
 * GlassCard 毛玻璃卡片组件
 */

Component({
  options: {
    multipleSlots: true,
    styleIsolation: 'apply-shared',
  },

  properties: {
    // 是否使用渐变背景（true: 渐变白色, false: 透明）
    gradient: {
      type: Boolean,
      value: true,
    },
    // 是否可点击（添加点击效果）
    clickable: {
      type: Boolean,
      value: false,
    },
    // 自定义类名
    customClass: {
      type: String,
      value: '',
    },
    // 自定义样式
    customStyle: {
      type: String,
      value: '',
    },
  },

  methods: {
    handleTap(e) {
      this.triggerEvent('tap', e.detail);
    },
  },
});
