/**
 * 前端共享类型定义（book/admin 共用）
 *
 * 说明：
 * - 目前来自原 book/types.ts（纯前端离线模式）；
 * - 后续接入后端 API 后，可逐步把 DTO/VO 与领域模型拆分（例如 BookMeta、BookContent 等）。
 */

export interface Page {
  textCn: string;
  textEn: string;
  imagePrompt: string;
  imageUrl?: string;
  audioDataCn?: string;
  audioDataEn?: string;
}

/**
 * Tag 标签
 */
export interface Tag {
  id: number;
  name: string;
  created_at?: string;
  updated_at?: string;
}

/**
 * Book（当前形态）
 * - hybrid 模式下，后端主要持久化元数据（id/title/theme/artStyle/createdAt 等）
 * - pages/audio 等大字段可逐步迁移到对象存储 + 预签名 URL
 */
export interface Book {
  id: number;               // 后端返回数字 ID
  title: string;
  pages: Page[];
  theme: string;
  artStyle?: string;        // 前端使用 camelCase
  art_style?: string;       // 后端返回 snake_case
  description?: string;     // 绘本简介
  age_range?: string;       // 年龄段: "0-3", "3-6", "6-9", "9+"
  tags?: Tag[];             // 标签数组
  child_name?: string;      // 主角名称（后端返回 snake_case）
  childName?: string;       // 主角名称（前端使用 camelCase）
  createdAt?: number;       // 前端使用 camelCase（时间戳）
  created_at?: string;      // 后端返回 snake_case（ISO 字符串）
  coverImageUrl?: string;   // 前端使用 camelCase
  cover_url?: string;       // 后端返回 snake_case
  status?: string;          // draft, reviewing, published, archived
  content_key?: string;     // 对象存储 key
  published_at?: string;    // 发布时间
  page_count?: number;      // 页数
  // 生成配置（可选，用于记录生成时的设置）
  age?: string;
}

/**
 * BookListResponse 绘本列表响应（分页）
 */
export interface BookListResponse {
  books: Book[];
  total: number;
  page: number;
  page_size: number;
}

/**
 * BookContentResponse 绘本内容响应（插槽 URL 列表）
 */
export interface BookContentResponse {
  pages: PageSlot[];
  page_count: number;
}

/**
 * PageSlot 页面插槽
 * 包含对象存储的公开 URL，前端按需获取
 */
export interface PageSlot {
  text_url: string;      // 文本 JSON URL
  image_url?: string;    // 图片 URL
  audio_cn_url?: string; // 中文音频 URL
  audio_en_url?: string; // 英文音频 URL
}

// 故事类型
export type StoryType = 'adventure' | 'education' | 'bedtime' | 'fable';
// 情感色调
export type EmotionTone = 'warm' | 'brave' | 'funny' | 'inspiring';
// 教育主题
export type EduTheme = 'kindness' | 'honesty' | 'courage' | 'sharing';
// 角色类型
export type CharacterType = 'animal' | 'human' | 'fantasy' | 'robot';
// 场景设定
export type SceneSetting = 'forest' | 'city' | 'space' | 'ocean' | 'magic';

export interface BookFormData {
  age: string;                          // 目标年龄
  theme: string;                        // 故事主题
  interests: string;                    // 兴趣爱好（自由文本补充）
  artStyle: string;                     // 画风偏好
  // 增强配置选项
  pageCount?: '5' | '8' | '10' | '12';  // 故事长度（页数）
  storyType?: StoryType;                // 故事类型
  emotionTone?: EmotionTone;            // 情感色调
  eduTheme?: EduTheme;                  // 教育主题
  characterType?: CharacterType;        // 角色类型
  sceneSetting?: SceneSetting;          // 场景设定
}

export enum AppState {
  WELCOME = "WELCOME",
  CREATING = "CREATING",
  GENERATING = "GENERATING",
  READING = "READING",
  LIBRARY = "LIBRARY",
}

export enum GenerationStep {
  WRITING = "正在编写中英双语故事...",
  ILLUSTRATING = "正在绘制精美插图...",
  VOICE = "正在录制双语配音...",
  FINISHED = "准备好阅读啦！",
}

export interface IStorageProvider {
  name: string;
  saveBook: (book: Book) => Promise<void>;
  getBooks: () => Promise<Book[]>;
  deleteBook: (id: string) => Promise<void>;
}

// ================== 生成任务相关类型 ==================

/** 任务状态 */
export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

/** 任务步骤 */
export type TaskStep = 'story' | 'image' | 'audio' | '';

/**
 * GenerationTask 生成任务
 */
export interface GenerationTask {
  id: number;
  status: TaskStatus;
  current_step: TaskStep;
  current_page: number;
  total_pages: number;
  progress: number;        // 进度百分比 0-100
  error_message?: string;
  book_id?: number;
  theme?: string;          // 从 request payload 提取的主题
  created_at: string;
  updated_at: string;
}

/**
 * 创建任务请求
 */
export interface CreateTaskRequest {
  age?: string;
  theme: string;
  interests?: string;
  art_style?: string;
  page_count?: string;
  story_type?: string;
  emotion_tone?: string;
  edu_theme?: string;
  character_type?: string;
  scene_setting?: string;
}

/**
 * 任务列表响应
 */
export interface TaskListResponse {
  tasks: GenerationTask[];
  total: number;
  page: number;
  page_size: number;
}

