/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.940Z
 * 原始路径: core/src/types.ts
 */
/**
 * 前端共享类型定义（book/admin 共用）
 *
 * 说明：
 * - 目前来自原 book/types.ts（纯前端离线模式）；
 * - 后续接入后端 API 后，可逐步把 DTO/VO 与领域模型拆分（例如 BookMeta、BookContent 等）。
 */

// ================== 生成元数据类型 ==================

/**
 * 角色参考信息
 */
export interface CharacterRef {
  character_id?: number;
  character_name: string;
  image_url: string;
}

/**
 * 生成配置信息
 */
export interface GenerationConfig {
  art_style?: string;
  aspect_ratio?: string;
  image_size?: string;
  voice_cn?: string;
  voice_en?: string;
}

/**
 * GenerationMetadata 生成元数据
 * 记录每一页生成过程中使用的提示词、模型和配置信息
 */
export interface GenerationMetadata {
  // 使用的模型
  text_model?: string;
  image_model?: string;
  audio_model?: string;

  // 提示词
  story_prompt?: string;        // 故事生成提示词（整体）
  image_prompt?: string;        // 图片提示词
  audio_prompt_cn?: string;     // 中文配音提示词
  audio_prompt_en?: string;     // 英文配音提示词

  // 角色参考图
  character_refs?: CharacterRef[];

  // 生成配置
  config?: GenerationConfig;

  // 时间戳
  generated_at?: string;
}

// ================== 页面类型 ==================

export interface Page {
  textCn: string;
  textEn: string;
  imagePrompt: string;
  imageUrl?: string;
  audioDataCn?: string;
  audioDataEn?: string;
  // 生成元数据（可选，用于追溯和微调）
  metadata?: GenerationMetadata;
}

/**
 * Tag 标签
 */
export interface Tag {
  id: number;
  name: string;
  category: string; // art_style, story_type, emotion_tone, edu_theme, character_type, scene_setting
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
  rating?: number;          // 评分（0-5 星）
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
export type TaskStep = 'story' | 'character' | 'image' | 'audio' | '';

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
  character_ids?: number[];  // 历史角色 ID（可选，用于保持角色一致性）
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

// ================== 批任务相关类型 ==================

/** 批任务类型 */
export type BatchTaskType = 'characters' | 'books';

/** 批任务状态 */
export type BatchTaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

/** 批任务子项状态 */
export type BatchTaskItemStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

/**
 * BatchTask 批任务
 */
export interface BatchTask {
  id: number;
  type: BatchTaskType;
  status: BatchTaskStatus;
  current_index: number;
  total_items: number;
  success_count: number;
  failed_count: number;
  error_message?: string;
  created_at: string;
  updated_at: string;
}

/**
 * BatchTaskItem 批任务子项
 */
export interface BatchTaskItem {
  id: number;
  batch_task_id: number;
  item_index: number;
  status: BatchTaskItemStatus;
  error_message?: string;
  character_profile_id?: number;
  generation_task_id?: number;
  book_id?: number;
  created_at: string;
  updated_at: string;
}

/**
 * 创建批任务请求
 * - config 为不同批任务类型的配置 JSON
 */
export interface CreateBatchTaskRequest {
  type: BatchTaskType;
  config: any;
}

/**
 * 批任务列表响应
 */
export interface BatchTaskListResponse {
  tasks: BatchTask[];
  total: number;
  page: number;
  page_size: number;
}

/**
 * 批任务详情响应
 */
export interface BatchTaskDetailResponse {
  task: BatchTask;
  items: BatchTaskItem[];
}

// ================== 角色形象库相关类型 ==================

/**
 * CharacterProfile 角色形象
 */
export interface CharacterProfile {
  id: number;
  name: string;
  description: string;
  image_url: string;
  image_key?: string;
  traits?: string;           // JSON 字符串，包含角色特征
  art_style?: string;
  tags?: Tag[];              // 角色标签（画风偏好等）
  creator_id: number;
  book_id?: number;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * 创建角色请求
 */
export interface CreateCharacterRequest {
  name: string;
  description?: string;
  image_url?: string;
  image_key?: string;
  traits?: string;
  art_style?: string;
  tag_ids?: number[];        // 标签 ID 列表
  book_id?: number;
  is_public?: boolean;
}

/**
 * 更新角色请求
 */
export interface UpdateCharacterRequest {
  name?: string;
  description?: string;
  image_url?: string;
  image_key?: string;
  traits?: string;
  art_style?: string;
  tag_ids?: number[];        // 标签 ID 列表
  is_public?: boolean;
}

/**
 * 角色列表响应
 */
export interface CharacterListResponse {
  characters: CharacterProfile[];
  total: number;
  page: number;
  page_size: number;
}

/**
 * AI 生成角色请求
 */
export interface GenerateCharacterRequest {
  name: string;
  description: string;
  art_style?: string;
  tag_ids?: number[];        // 标签 ID 列表
}

/**
 * 推测角色请求
 */
export interface SuggestCharactersRequest {
  theme: string;
  character_type?: string;
  art_style?: string;
  count?: number;
}

/**
 * 推荐的角色
 */
export interface SuggestedCharacter {
  name: string;
  description: string;
}

/**
 * 推测角色响应
 */
export interface SuggestCharactersResponse {
  characters: SuggestedCharacter[];
}

/**
 * 优化角色描述请求
 */
export interface OptimizeCharacterPromptRequest {
  name: string;
  description: string;
}

/**
 * 优化角色描述响应
 */
export interface OptimizeCharacterPromptResponse {
  optimized_description: string;
}

// ================== 反馈系统相关类型 ==================

/**
 * FeedbackRecord 反馈记录
 */
export interface FeedbackRecord {
  id: number;
  book_id: number;
  user_id: number;
  is_liked: boolean;
  tags: string[];           // 反馈标签（如：["有趣", "图很美"]）
  created_at: string;
}

/**
 * 提交反馈请求参数
 */
export interface FeedbackParams {
  book_id: number;
  is_liked: boolean;
  tags: string[];
}

/**
 * 反馈历史响应
 */
export interface FeedbackListResponse {
  feedbacks: FeedbackRecord[];
  total: number;
  page?: number;
  page_size?: number;
}

// ================== 导入任务相关类型 ==================

/**
 * ImportTaskItem 导入任务子项
 */
export interface ImportTaskItem {
  id: number;
  import_task_id: number;
  item_index: number;
  status: 'pending' | 'running' | 'completed' | 'failed';
  book_folder: string;
  book_title?: string;
  book_id?: number;
  error_message?: string;
  created_at: string;
  updated_at: string;
}

/**
 * ImportTask 导入任务
 */
export interface ImportTask {
  id: number;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled' | 'cleaned';
  phase?: 'parsing' | 'processing';
  zip_filename: string;
  zip_size: number;
  zip_temp_key?: string;
  total_items: number;
  current_index: number;
  success_count: number;
  failed_count: number;
  error_message?: string;
  cleaned_at?: string;
  creator_id: number;
  items?: ImportTaskItem[];
  created_at: string;
  updated_at: string;
}

/**
 * 导入任务列表响应
 */
export interface ImportTaskListResponse {
  items: ImportTask[];
  total: number;
}

/**
 * 清理导入任务响应
 */
export interface CleanupImportTaskResponse {
  message: string;
  id: number;
  status: string;
  deleted_books: number;
  deleted_oss_objects: number;
  cleaned_at?: string;
}

