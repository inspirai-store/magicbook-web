/**
 * 绘本馆页面
 * 展示已发布的绘本列表，支持分页加载
 */

import { getPublishedBooks, preloadBookCovers } from '../../api/books';

Page({
  data: {
    books: [],
    page: 1,
    pageSize: 4,
    hasMore: true,
    loading: false,
    refreshing: false,
  },

  /**
   * 页面加载
   */
  onLoad() {
    this.loadBooks();
  },

  /**
   * 加载绘本列表
   */
  async loadBooks() {
    if (this.data.loading) return;

    this.setData({ loading: true });

    try {
      const res = await getPublishedBooks({
        page: this.data.page,
        page_size: this.data.pageSize,
      });

      const newBooks = this.data.page === 1
        ? res.books
        : [...this.data.books, ...res.books];

      this.setData({
        books: newBooks,
        hasMore: res.books.length === this.data.pageSize,
      });

      // 预加载封面图片
      if (res.books.length > 0) {
        preloadBookCovers(res.books);
      }
    } catch (err) {
      console.error('加载绘本失败:', err);
      wx.showToast({
        title: err.message || '加载失败',
        icon: 'none',
      });
    } finally {
      this.setData({ loading: false });
    }
  },

  /**
   * 加载更多
   */
  onLoadMore() {
    if (!this.data.hasMore || this.data.loading) return;

    this.setData({ page: this.data.page + 1 });
    this.loadBooks();
  },

  /**
   * 下拉刷新
   */
  async onPullDownRefresh() {
    this.setData({
      refreshing: true,
      page: 1,
      hasMore: true,
    });

    await this.loadBooks();

    this.setData({ refreshing: false });
  },

  /**
   * 点击绘本卡片
   */
  onBookTap(e) {
    const { id } = e.detail;
    wx.navigateTo({
      url: `/pages/reader/index?id=${id}`,
    });
  },

  /**
   * 页面分享
   */
  onShareAppMessage() {
    return {
      title: 'Magic Book - 精选绘本',
      path: '/pages/gallery/index',
    };
  },
});
