import type { RecentProject } from '../types/editor';

const DB_NAME = 'clearsign_studio_local';
const STORE_NAME = 'projects';
const OPT_IN_KEY = 'clearsign_save_recent_opt_in';
const MAX_RECENT = 6;

export function getPersistenceOptIn(): boolean {
  try {
    return localStorage.getItem(OPT_IN_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setPersistenceOptIn(enabled: boolean): void {
  try {
    localStorage.setItem(OPT_IN_KEY, enabled ? 'true' : 'false');
    if (!enabled) {
      void clearIndexedDbProjects();
    }
  } catch {
    // Ignore storage quota errors
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSavedProjects(): Promise<RecentProject[]> {
  if (!getPersistenceOptIn()) return [];
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as RecentProject[]) || [];
        items.sort((a, b) => b.createdAt - a.createdAt);
        resolve(items.slice(0, MAX_RECENT));
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveProjectToDb(project: RecentProject): Promise<void> {
  if (!getPersistenceOptIn()) return;
  try {
    const db = await openDb();
    const existing = await loadSavedProjects();
    const filtered = [project, ...existing.filter((p) => p.id !== project.id)].slice(0, MAX_RECENT);
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    for (const item of filtered) {
      store.put(item);
    }
  } catch {
    // Fail silently if storage unavailable
  }
}

export async function clearIndexedDbProjects(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}
