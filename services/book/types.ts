
export interface Page {
  textCn: string;
  textEn: string;
  imagePrompt: string;
  imageUrl?: string;
  audioDataCn?: string;
  audioDataEn?: string;
}

export interface Book {
  id: string;
  title: string;
  childName: string;
  pages: Page[];
  theme: string;
  artStyle: string;
  createdAt: number;
  coverImageUrl?: string;
}

export interface BookFormData {
  childName: string;
  age: string;
  theme: string;
  interests: string;
  artStyle: string;
}

export enum AppState {
  WELCOME = 'WELCOME',
  CREATING = 'CREATING',
  GENERATING = 'GENERATING',
  READING = 'READING',
  LIBRARY = 'LIBRARY'
}

export enum GenerationStep {
  WRITING = '正在编写中英双语故事...',
  ILLUSTRATING = '正在绘制精美插图...',
  VOICE = '正在录制双语配音...',
  FINISHED = '准备好阅读啦！'
}

export interface IStorageProvider {
  name: string;
  saveBook: (book: Book) => Promise<void>;
  getBooks: () => Promise<Book[]>;
  deleteBook: (id: string) => Promise<void>;
}
