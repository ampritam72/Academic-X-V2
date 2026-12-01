/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const DB_NAME = 'AcademicXCacheDb';
export const STORE_NAME = 'cache-store';

let cachedDbPromise: Promise<IDBDatabase> | null = null;

function getDB(): Promise<IDBDatabase> {
  if (cachedDbPromise) return cachedDbPromise;

  cachedDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedDbPromise = null;
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      db.onclose = () => {
        cachedDbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        cachedDbPromise = null;
      };
      resolve(db);
    };
    request.onerror = (event) => {
      cachedDbPromise = null;
      reject((event.target as IDBOpenDBRequest).error);
    };
  });

  return cachedDbPromise;
}

export async function setCacheData<T>(key: string, data: T): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put({ data, timestamp: Date.now() }, key);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.warn('IndexedDB setCacheData error:', error);
  }
}

export async function deleteCacheData(key: string): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(key);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.warn('IndexedDB deleteCacheData error:', error);
  }
}

export async function getCacheData<T>(
  key: string,
  options: { maxAgeMs?: number } = {}
): Promise<T | null> {
  try {
    const db = await getDB();
    const record = await new Promise<{ data: T; timestamp?: number } | null>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(key);

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });

    if (!record || typeof record !== 'object' || !('data' in record)) {
      if (record !== null) {
        await deleteCacheData(key);
      }
      return null;
    }

    if (options.maxAgeMs && record.timestamp && Date.now() - record.timestamp > options.maxAgeMs) {
      await deleteCacheData(key);
      return null;
    }

    return record.data as T;
  } catch (error) {
    console.warn('IndexedDB getCacheData error:', error);
    return null;
  }
}

/**
 * Clears session-scoped / user-private caches on logout while preserving
 * public non-sensitive university routine caches (`routine_*`) and historical CGPA records.
 */
export async function clearPrivateCaches(): Promise<void> {
  try {
    const db = await getDB();
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    for (const key of keys) {
      if (typeof key === 'string' && (key.startsWith('private_') || key.startsWith('user_'))) {
        await deleteCacheData(key);
      }
    }
  } catch {
    // ignore IndexedDB cleanup failures on logout
  }
}
