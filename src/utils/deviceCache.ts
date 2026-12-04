import {
  Conversation,
  DeviceCacheStats,
  HomeActionLog,
  MemoryEntry,
  NoteItem,
  PlanStatus,
  SmartDevice,
  UserPlan,
} from '../types';

export interface CachedUserDataSnapshot {
  uid: string;
  conversations?: Conversation[];
  memories?: MemoryEntry[];
  notes?: NoteItem[];
  smartDevices?: SmartDevice[];
  homeLogs?: HomeActionLog[];
  plan?: UserPlan;
  planStatus?: PlanStatus;
  lastSyncedAt?: string;
}

const DB_NAME = 'luci_device_cache_v1';
const DB_VERSION = 1;
const STORE_CACHE = 'user_snapshots';
const STORE_OFFLINE_ALERTS = 'offline_alerts';

function openDeviceDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE, { keyPath: 'uid' });
        }
        if (!db.objectStoreNames.contains(STORE_OFFLINE_ALERTS)) {
          const store = db.createObjectStore(STORE_OFFLINE_ALERTS, { keyPath: 'id' });
          store.createIndex('by_uid', 'uid', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function readDeviceCache(uid: string): Promise<CachedUserDataSnapshot | null> {
  if (!uid) return null;
  const db = await openDeviceDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CACHE, 'readonly');
      const store = tx.objectStore(STORE_CACHE);
      const req = store.get(uid);
      req.onsuccess = () => resolve((req.result as CachedUserDataSnapshot) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeDeviceCachePatch(
  uid: string,
  patch: Partial<Omit<CachedUserDataSnapshot, 'uid'>>
): Promise<void> {
  if (!uid) return;
  const db = await openDeviceDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CACHE, 'readwrite');
      const store = tx.objectStore(STORE_CACHE);
      const getReq = store.get(uid);
      getReq.onsuccess = () => {
        const existing = (getReq.result as CachedUserDataSnapshot | undefined) || { uid };
        const next: CachedUserDataSnapshot = {
          ...existing,
          ...patch,
          uid,
          lastSyncedAt: new Date().toISOString(),
        };
        store.put(next);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function queueOfflineSurveillanceAlert(
  uid: string,
  logEntry: HomeActionLog
): Promise<void> {
  if (!uid) return;
  const db = await openDeviceDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_OFFLINE_ALERTS, 'readwrite');
      tx.objectStore(STORE_OFFLINE_ALERTS).put({
        id: logEntry.id,
        uid,
        entry: logEntry,
        queuedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function drainOfflineSurveillanceAlerts(uid: string): Promise<HomeActionLog[]> {
  if (!uid) return [];
  const db = await openDeviceDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_OFFLINE_ALERTS, 'readwrite');
      const store = tx.objectStore(STORE_OFFLINE_ALERTS);
      const idx = store.index('by_uid');
      const req = idx.getAll(uid);
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        const entries: HomeActionLog[] = [];
        for (const r of rows) {
          if (r?.entry) entries.push(r.entry as HomeActionLog);
          if (r?.id) store.delete(r.id);
        }
        resolve(entries);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function getDeviceCacheStats(uid: string): Promise<DeviceCacheStats> {
  const snapshot = await readDeviceCache(uid);
  let queuedCount = 0;
  const db = await openDeviceDb();
  if (db && uid) {
    queuedCount = await new Promise<number>((resolve) => {
      try {
        const tx = db.transaction(STORE_OFFLINE_ALERTS, 'readonly');
        const idx = tx.objectStore(STORE_OFFLINE_ALERTS).index('by_uid');
        const req = idx.count(uid);
        req.onsuccess = () => resolve(Number(req.result || 0));
        req.onerror = () => resolve(0);
      } catch {
        resolve(0);
      }
    });
  }

  return {
    uid,
    conversationsCount: snapshot?.conversations?.length || 0,
    memoriesCount: snapshot?.memories?.length || 0,
    notesCount: snapshot?.notes?.length || 0,
    devicesCount: snapshot?.smartDevices?.length || 0,
    logsCount: snapshot?.homeLogs?.length || 0,
    queuedOfflineAlerts: queuedCount,
    lastSyncedAt: snapshot?.lastSyncedAt,
  };
}

export async function clearDeviceCacheForUser(uid: string): Promise<void> {
  if (!uid) return;
  const db = await openDeviceDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_CACHE, STORE_OFFLINE_ALERTS], 'readwrite');
      tx.objectStore(STORE_CACHE).delete(uid);
      const alertStore = tx.objectStore(STORE_OFFLINE_ALERTS);
      const idx = alertStore.index('by_uid');
      const req = idx.getAllKeys(uid);
      req.onsuccess = () => {
        const keys = Array.isArray(req.result) ? req.result : [];
        for (const k of keys) alertStore.delete(k);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
