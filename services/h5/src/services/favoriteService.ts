/**
 * 此文件从 @yuni-ai/core 包迁移而来
 * 迁移时间: 2026-01-03T02:49:19.939Z
 * 原始路径: core/src/services/favoriteService.ts
 */
/**
 * 本地收藏服务（IndexedDB）
 * 支持离线收藏，登录后同步到服务器
 */

const DB_NAME = 'MagicBookDB_V3';
const STORE_FAVORITES = 'favorites';

// 打开数据库
const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_FAVORITES)) {
        db.createObjectStore(STORE_FAVORITES, { keyPath: 'bookId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

// 本地收藏项
export interface LocalFavorite {
  bookId: number;
  createdAt: number;
}

/**
 * 收藏服务 - 管理本地 IndexedDB 中的收藏
 */
export class FavoriteService {
  /**
   * 添加收藏
   */
  async addFavorite(bookId: number): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_FAVORITES, 'readwrite');
      const store = transaction.objectStore(STORE_FAVORITES);
      const favorite: LocalFavorite = {
        bookId,
        createdAt: Date.now(),
      };
      const request = store.put(favorite);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * 移除收藏
   */
  async removeFavorite(bookId: number): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_FAVORITES, 'readwrite');
      const store = transaction.objectStore(STORE_FAVORITES);
      const request = store.delete(bookId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * 检查是否已收藏
   */
  async isFavorite(bookId: number): Promise<boolean> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_FAVORITES, 'readonly');
      const store = transaction.objectStore(STORE_FAVORITES);
      const request = store.get(bookId);
      request.onsuccess = () => resolve(!!request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * 获取所有本地收藏
   */
  async getFavorites(): Promise<LocalFavorite[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_FAVORITES, 'readonly');
      const store = transaction.objectStore(STORE_FAVORITES);
      const request = store.getAll();
      request.onsuccess = () => {
        const favorites = (request.result as LocalFavorite[]).sort(
          (a, b) => b.createdAt - a.createdAt
        );
        resolve(favorites);
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * 获取所有收藏的绘本 ID 列表
   */
  async getFavoriteBookIds(): Promise<number[]> {
    const favorites = await this.getFavorites();
    return favorites.map((f) => f.bookId);
  }

  /**
   * 清空所有本地收藏
   */
  async clearFavorites(): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_FAVORITES, 'readwrite');
      const store = transaction.objectStore(STORE_FAVORITES);
      const request = store.clear();
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * 用服务器数据覆盖本地收藏
   */
  async replaceWithServerData(bookIds: number[]): Promise<void> {
    await this.clearFavorites();
    for (const bookId of bookIds) {
      await this.addFavorite(bookId);
    }
  }
}

// 导出单例
export const favoriteService = new FavoriteService();

