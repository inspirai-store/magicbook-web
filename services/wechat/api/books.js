/**
 * Magic Book 小程序 - 绘本 API
 * 对接后端 C 端绘本接口
 */

import { get } from './request';

/**
 * 获取已发布绘本列表
 * @param {object} params - 查询参数
 * @param {number} [params.page=1] - 页码
 * @param {number} [params.page_size=12] - 每页数量
 * @param {string} [params.age_range] - 年龄段筛选
 * @param {string} [params.theme] - 主题筛选
 * @param {string} [params.tag] - 标签筛选
 * @param {string} [params.keyword] - 关键词搜索
 * @returns {Promise<{books: Book[], total: number, page: number, page_size: number}>}
 */
export function getPublishedBooks(params = {}) {
  return get('/api/c/books', params);
}

/**
 * 获取单个已发布绘本详情
 * @param {number} id - 绘本 ID
 * @returns {Promise<Book>}
 */
export function getPublishedBook(id) {
  return get(`/api/c/books/${id}`);
}

/**
 * 获取绘本内容（插槽 URL 列表）
 * @param {number} id - 绘本 ID
 * @returns {Promise<{pages: PageSlot[], page_count: number}>}
 */
export function getPublishedBookContent(id) {
  return get(`/api/c/books/${id}/content`);
}

/**
 * 从插槽加载单页内容
 * @param {PageSlot} slot - 页面插槽
 * @returns {Promise<Page>}
 */
export function fetchPageFromSlot(slot) {
  return new Promise((resolve, reject) => {
    // 获取文本 JSON
    wx.request({
      url: slot.text_url,
      dataType: 'json',
      success(res) {
        if (res.statusCode !== 200) {
          reject(new Error(`获取页面文本失败: ${res.statusCode}`));
          return;
        }

        const textData = res.data;
        const page = {
          textCn: textData.textCn || textData.text_cn || '',
          textEn: textData.textEn || textData.text_en || '',
          imagePrompt: textData.imagePrompt || textData.image_prompt || '',
          imageUrl: slot.image_url || '',
          // 音频直接使用 URL（小程序 InnerAudioContext 支持网络地址）
          audioDataCn: slot.audio_cn_url || '',
          audioDataEn: slot.audio_en_url || '',
        };

        resolve(page);
      },
      fail(err) {
        reject(new Error(err.errMsg || '网络错误'));
      },
    });
  });
}

/**
 * 批量加载页面内容
 * @param {PageSlot[]} slots - 插槽数组
 * @param {number[]} [indices] - 可选，只加载指定索引的页面
 * @returns {Promise<Page[]>}
 */
export function fetchPagesFromSlots(slots, indices) {
  const targetSlots = indices
    ? indices.map(i => slots[i]).filter(Boolean)
    : slots;

  const promises = targetSlots.map(slot =>
    fetchPageFromSlot(slot).catch(err => {
      console.warn('加载页面失败:', err);
      return null;
    })
  );

  return Promise.all(promises).then(results => results.filter(Boolean));
}

/**
 * 预加载绘本封面图片
 * @param {Book[]} books - 绘本列表
 */
export function preloadBookCovers(books) {
  const urls = books
    .map(book => book.cover_url || book.coverImageUrl)
    .filter(Boolean);

  urls.forEach(url => {
    wx.getImageInfo({
      src: url,
      success() {},
      fail() {},
    });
  });
}
