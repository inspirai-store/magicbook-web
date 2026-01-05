/**
 * BookCard 绘本卡片组件
 */

Component({
  options: {
    styleIsolation: 'apply-shared',
  },

  properties: {
    // 绘本数据
    book: {
      type: Object,
      value: {},
    },
  },

  data: {
    coverUrl: '',
  },

  observers: {
    'book': function(book) {
      if (book) {
        // 兼容两种封面字段名
        this.setData({
          coverUrl: book.cover_url || book.coverImageUrl || '',
        });
      }
    },
  },

  methods: {
    handleTap() {
      const { book } = this.properties;
      this.triggerEvent('tap', { id: book.id, book });
    },
  },
});
