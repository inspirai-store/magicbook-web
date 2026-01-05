/**
 * 阅读器页面
 * 绘本逐页阅读，支持音频播放和双语文本
 */

import { getPublishedBook, getPublishedBookContent, fetchPagesFromSlots } from '../../api/books';
import { createAudioContext, stopAudio } from '../../utils/audio';

Page({
  data: {
    bookId: null,
    book: {},
    pages: [],
    currentPage: 0,
    loading: true,
    isPlaying: false,
    currentAudioPage: -1,
  },

  // 音频上下文
  audioContext: null,

  /**
   * 页面加载
   */
  onLoad(options) {
    const bookId = parseInt(options.id);
    if (!bookId) {
      wx.showToast({ title: '参数错误', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 1500);
      return;
    }

    this.setData({ bookId });
    this.loadBook(bookId);
  },

  /**
   * 页面卸载
   */
  onUnload() {
    this.stopCurrentAudio();
  },

  /**
   * 页面隐藏
   */
  onHide() {
    this.stopCurrentAudio();
  },

  /**
   * 加载绘本
   */
  async loadBook(bookId) {
    try {
      this.setData({ loading: true });

      // 1. 获取书籍元数据
      const book = await getPublishedBook(bookId);

      // 2. 获取内容插槽
      const content = await getPublishedBookContent(bookId);

      if (!content || !content.pages || content.pages.length === 0) {
        throw new Error('绘本内容为空');
      }

      // 3. 并发加载所有页面内容
      const pages = await fetchPagesFromSlots(content.pages);

      if (pages.length === 0) {
        throw new Error('页面加载失败');
      }

      this.setData({
        book,
        pages,
        loading: false,
      });
    } catch (err) {
      console.error('加载绘本失败:', err);
      wx.showToast({
        title: err.message || '加载失败',
        icon: 'none',
      });
      this.setData({ loading: false });
    }
  },

  /**
   * 重新加载
   */
  retryLoad() {
    if (this.data.bookId) {
      this.loadBook(this.data.bookId);
    }
  },

  /**
   * 页面切换
   */
  onPageChange(e) {
    const { current } = e.detail;
    this.setData({ currentPage: current });
    this.stopCurrentAudio();
  },

  /**
   * 上一页
   */
  prevPage() {
    if (this.data.currentPage > 0) {
      this.setData({ currentPage: this.data.currentPage - 1 });
      this.stopCurrentAudio();
    }
  },

  /**
   * 下一页
   */
  nextPage() {
    if (this.data.currentPage < this.data.pages.length - 1) {
      this.setData({ currentPage: this.data.currentPage + 1 });
      this.stopCurrentAudio();
    } else {
      // 最后一页，返回绘本馆
      this.stopCurrentAudio();
      wx.navigateBack();
    }
  },

  /**
   * 音频播放/暂停切换
   */
  onAudioToggle(e) {
    const { index } = e.currentTarget.dataset;
    const page = this.data.pages[index];

    // 优先使用中文音频，没有则使用英文音频
    const audioUrl = page.audioDataCn || page.audioDataEn;

    if (!audioUrl) {
      wx.showToast({ title: '暂无音频', icon: 'none' });
      return;
    }

    if (this.data.isPlaying && this.data.currentAudioPage === index) {
      // 暂停当前音频
      this.stopCurrentAudio();
    } else {
      // 播放新音频
      this.playAudio(audioUrl, index);
    }
  },

  /**
   * 播放音频
   */
  playAudio(audioUrl, pageIndex) {
    // 先停止当前音频
    this.stopCurrentAudio();

    // 创建新的音频上下文
    this.audioContext = createAudioContext(audioUrl);

    // 监听播放结束
    this.audioContext.onEnded(() => {
      this.setData({ isPlaying: false, currentAudioPage: -1 });
    });

    // 监听播放错误
    this.audioContext.onError((err) => {
      console.error('音频播放失败:', err);
      wx.showToast({ title: '播放失败', icon: 'none' });
      this.setData({ isPlaying: false, currentAudioPage: -1 });
    });

    // 开始播放
    this.audioContext.play();
    this.setData({ isPlaying: true, currentAudioPage: pageIndex });
  },

  /**
   * 停止当前音频
   */
  stopCurrentAudio() {
    if (this.audioContext) {
      stopAudio(this.audioContext);
      this.audioContext = null;
    }
    this.setData({ isPlaying: false, currentAudioPage: -1 });
  },

  /**
   * 返回上一页
   */
  goBack() {
    this.stopCurrentAudio();
    wx.navigateBack();
  },

  /**
   * 页面分享
   */
  onShareAppMessage() {
    const { book, bookId } = this.data;
    return {
      title: book.title || 'Magic Book 绘本',
      path: `/pages/reader/index?id=${bookId}`,
      imageUrl: book.cover_url || book.coverImageUrl,
    };
  },
});
