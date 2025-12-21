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
 * Book（当前形态）
 * - hybrid 模式下，后端主要持久化元数据（id/title/childName/theme/artStyle/createdAt 等）
 * - pages/audio 等大字段可逐步迁移到对象存储 + 预签名 URL
 */
export interface Book {
  id: number;               // 后端返回数字 ID
  title: string;
  childName?: string;       // 前端使用 camelCase
  child_name?: string;      // 后端返回 snake_case
  pages: Page[];
  theme: string;
  artStyle?: string;        // 前端使用 camelCase
  art_style?: string;       // 后端返回 snake_case
  createdAt?: number;       // 前端使用 camelCase（时间戳）
  created_at?: string;      // 后端返回 snake_case（ISO 字符串）
  coverImageUrl?: string;   // 前端使用 camelCase
  cover_url?: string;       // 后端返回 snake_case
  status?: string;          // draft, reviewing, published, archived
  content_key?: string;     // 对象存储 key
  published_at?: string;    // 发布时间
}

export interface BookFormData {
  childName: string;
  age: string;
  theme: string;
  interests: string;
  artStyle: string;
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


