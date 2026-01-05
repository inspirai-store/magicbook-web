/**
 * Magic Book 小程序 - 类型定义
 * 从 H5 types.ts 迁移的核心类型（使用 JSDoc 注释）
 *
 * 此文件用于 IDE 类型提示和代码补全
 */

/**
 * 绘本标签
 * @typedef {Object} Tag
 * @property {number} id
 * @property {string} name
 * @property {'art_style'|'story_type'|'emotion_tone'|'edu_theme'|'character_type'|'scene_setting'} category
 * @property {string} [created_at]
 * @property {string} [updated_at]
 */

/**
 * 绘本页面
 * @typedef {Object} Page
 * @property {string} textCn - 中文文本
 * @property {string} textEn - 英文文本
 * @property {string} [imagePrompt] - 图片生成提示词
 * @property {string} [imageUrl] - 图片 URL
 * @property {string} [audioDataCn] - 中文音频 URL 或 Data URL
 * @property {string} [audioDataEn] - 英文音频 URL 或 Data URL
 */

/**
 * 页面插槽（后端返回的 MinIO URL）
 * @typedef {Object} PageSlot
 * @property {string} text_url - 文本 JSON URL
 * @property {string} [image_url] - 图片 URL
 * @property {string} [audio_cn_url] - 中文音频 URL
 * @property {string} [audio_en_url] - 英文音频 URL
 */

/**
 * 绘本
 * @typedef {Object} Book
 * @property {number} id
 * @property {string} title
 * @property {Page[]} [pages] - 页面内容（详情时有）
 * @property {string} [theme] - 主题
 * @property {string} [art_style] - 艺术风格
 * @property {string} [description] - 描述
 * @property {string} [age_range] - 年龄段 "0-3" | "3-6" | "6-9" | "9+"
 * @property {Tag[]} [tags] - 标签列表
 * @property {string} [cover_url] - 封面 URL
 * @property {string} [coverImageUrl] - 封面 URL（兼容）
 * @property {'draft'|'reviewing'|'published'|'archived'} [status] - 状态
 * @property {string} [published_at] - 发布时间
 * @property {number} [page_count] - 页数
 * @property {string} [content_key] - MinIO 存储 key
 */

/**
 * 绘本列表响应
 * @typedef {Object} BookListResponse
 * @property {Book[]} books
 * @property {number} total
 * @property {number} page
 * @property {number} page_size
 */

/**
 * 绘本内容响应
 * @typedef {Object} BookContentResponse
 * @property {PageSlot[]} pages
 * @property {number} page_count
 */

/**
 * C 端用户
 * @typedef {Object} CUser
 * @property {number} id
 * @property {string} open_id
 * @property {string} [union_id]
 * @property {'wechat'|'douyin'|'mock'} platform
 * @property {string} nickname
 * @property {string} [avatar_url]
 * @property {string} [phone]
 * @property {string} created_at
 * @property {string} updated_at
 */

/**
 * 收藏项
 * @typedef {Object} Favorite
 * @property {number} id
 * @property {number} user_id
 * @property {number} book_id
 * @property {string} created_at
 */

/**
 * 反馈记录
 * @typedef {Object} FeedbackRecord
 * @property {number} id
 * @property {number} book_id
 * @property {number} user_id
 * @property {boolean} is_liked
 * @property {string[]} tags
 * @property {string} created_at
 */

/**
 * 反馈提交参数
 * @typedef {Object} FeedbackParams
 * @property {number} book_id
 * @property {boolean} is_liked
 * @property {string[]} tags
 */

// 导出空对象以确保此文件被识别为模块
export {};
