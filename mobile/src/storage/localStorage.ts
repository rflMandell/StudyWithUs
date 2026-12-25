import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryClient } from '@tanstack/react-query';

export interface KeyValueStore {
  getString(key: string): string | null;
  set(key: string, value: string): void;
  delete(key: string): void;
  getAllKeys(): string[];
  clearAll(): void;
}

const DEFAULT_SQLITE_DB_NAME = 'studywithus_cache.db';
const QUERY_CACHE_KEY = 'swu.query.cache.v1';
const QUERY_STALE_TIME_MS = 60_000;
const QUERY_GC_TIME_MS = 24 * 60 * 60 * 1000;

export function createMemoryKeyValueStore(initial?: Record<string, string>): KeyValueStore {
  const map = new Map<string, string>(initial ? Object.entries(initial) : undefined);

  return {
    getString(key: string): string | null {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    set(key: string, value: string): void {
      map.set(key, value);
    },
    delete(key: string): void {
      map.delete(key);
    },
    getAllKeys(): string[] {
      return Array.from(map.keys());
    },
    clearAll(): void {
      map.clear();
    },
  };
}

export function createSqliteKeyValueStore(dbName = DEFAULT_SQLITE_DB_NAME): KeyValueStore {
  const fallback = createMemoryKeyValueStore();
  let db: SQLiteDatabase | null = null;

  try {
    const opened = openDatabaseSync(dbName);
    opened.execSync(
      'CREATE TABLE IF NOT EXISTS kv_store (key TEXT PRIMARY KEY, value TEXT NOT NULL)'
    );
    db = opened;
  } catch {
    db = null;
  }

  return {
    getString(key: string): string | null {
      if (!db) {
        return fallback.getString(key);
      }
      try {
        const row = db.getFirstSync<{ value: string }>(
          'SELECT value FROM kv_store WHERE key = ?',
          key
        );
        return row ? row.value : fallback.getString(key);
      } catch {
        return fallback.getString(key);
      }
    },
    set(key: string, value: string): void {
      if (!db) {
        fallback.set(key, value);
        return;
      }
      try {
        db.runSync(
          'INSERT OR REPLACE INTO kv_store (key, value) VALUES (?, ?)',
          key,
          value
        );
      } catch {
        fallback.set(key, value);
      }
    },
    delete(key: string): void {
      fallback.delete(key);
      if (!db) {
        return;
      }
      try {
        db.runSync('DELETE FROM kv_store WHERE key = ?', key);
      } catch {
        // Already removed from fallback; ignore SQLite failure.
      }
    },
    getAllKeys(): string[] {
      if (!db) {
        return fallback.getAllKeys();
      }
      try {
        const rows = db.getAllSync<{ key: string }>('SELECT key FROM kv_store');
        const keys = new Set<string>(fallback.getAllKeys());
        for (const row of rows) {
          keys.add(row.key);
        }
        return Array.from(keys);
      } catch {
        return fallback.getAllKeys();
      }
    },
    clearAll(): void {
      fallback.clearAll();
      if (!db) {
        return;
      }
      try {
        db.execSync('DELETE FROM kv_store');
      } catch {
        // Already cleared fallback; ignore SQLite failure.
      }
    },
  };
}

export const appStorage: KeyValueStore = createSqliteKeyValueStore();

export const queryPersister = createSyncStoragePersister({
  storage: {
    getItem: (key: string) => appStorage.getString(key),
    setItem: (key: string, value: string) => appStorage.set(key, value),
    removeItem: (key: string) => appStorage.delete(key),
  },
  key: QUERY_CACHE_KEY,
});

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        networkMode: 'offlineFirst',
        staleTime: QUERY_STALE_TIME_MS,
        gcTime: QUERY_GC_TIME_MS,
        retry: 1,
      },
      mutations: {
        networkMode: 'offlineFirst',
      },
    },
  });
}
