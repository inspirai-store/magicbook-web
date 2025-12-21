
import { Book, IStorageProvider } from "@yuni-ai/core";

const DB_NAME = 'MagicBookDB_V2';
const STORE_LOCAL = 'books_local';
const STORE_GDRIVE = 'books_gdrive';

const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = (event: any) => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_LOCAL)) {
        db.createObjectStore(STORE_LOCAL, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_GDRIVE)) {
        db.createObjectStore(STORE_GDRIVE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export class BaseIndexedDBProvider implements IStorageProvider {
  constructor(public name: string, private storeName: string) {}

  async saveBook(book: Book): Promise<void> {
    const db = await openDB();
    // 深度克隆，确保没有 Proxy 或不可序列化的属性
    const bookToSave = JSON.parse(JSON.stringify(book));
    
    // 校验音频是否存在
    const hasAudio = bookToSave.pages.some((p: any) => p.audioDataCn || p.audioDataEn);
    console.log(`[Storage] 正在保存到 ${this.name}, 是否包含音频: ${hasAudio ? '是' : '否'}`);

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(this.storeName, 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.put(bookToSave);
      request.onsuccess = () => {
        console.log(`[Storage] 保存成功: ${bookToSave.title}`);
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  async getBooks(): Promise<Book[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(this.storeName, 'readonly');
      const store = transaction.objectStore(this.storeName);
      const request = store.getAll();
      request.onsuccess = () => {
        const books = (request.result as Book[]).sort((a, b) => b.createdAt - a.createdAt);
        resolve(books);
      };
      request.onerror = () => reject(request.error);
    });
  }

  async deleteBook(id: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(this.storeName, 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }
}

export class GoogleDriveProvider extends BaseIndexedDBProvider {
  constructor() {
    super("Google Drive (云端)", STORE_GDRIVE);
  }
  
  isConnected(): boolean {
    return !!localStorage.getItem('gdrive_connected');
  }

  async saveBook(book: Book): Promise<void> {
    if (!this.isConnected()) throw new Error("NEED_AUTH");
    return super.saveBook(book);
  }

  connect() {
    localStorage.setItem('gdrive_connected', 'true');
    window.location.reload();
  }

  disconnect() {
    localStorage.removeItem('gdrive_connected');
    window.location.reload();
  }
}

export class StorageManager {
  private local = new BaseIndexedDBProvider("本地书架", STORE_LOCAL);
  private gdrive = new GoogleDriveProvider();

  getProvider(type?: 'local' | 'gdrive') {
    const t = type || this.getStorageType();
    return t === 'gdrive' ? this.gdrive : this.local;
  }

  setStorageType(type: 'local' | 'gdrive') {
    localStorage.setItem('preferred_storage', type);
  }

  getStorageType(): 'local' | 'gdrive' {
    return localStorage.getItem('preferred_storage') as any || 'local';
  }

  getGDrive() { return this.gdrive; }
}

export const storageManager = new StorageManager();
