import * as SecureStore from "expo-secure-store";
import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import { sqlStorage, type SqlDriver } from "@nava/database";
import { Keys, type AppStorage } from "@nava/shared";

/**
 * Preferences + library cache live in SQLite (expo-sqlite ships with Expo Go and dev builds, unlike AsyncStorage v3
 * which needs a native module). Credentials go to Keychain/Keystore, like Flutter's secure_credentials channel.
 */
function driver(open: Promise<SQLiteDatabase>): SqlDriver {
  return {
    exec: async (sql) => (await open).execAsync(sql),
    run: async (sql, params = []) => { await (await open).runAsync(sql, params as never[]); },
    all: async <T,>(sql: string, params: unknown[] = []) => (await open).getAllAsync<T>(sql, params as never[]) as Promise<T[]>,
    transaction: async <T,>(fn: () => Promise<T>) => {
      const db = await open; let out!: T;
      await db.withExclusiveTransactionAsync(async () => { out = await fn(); });
      return out;
    },
  };
}

const secureKeys = new Set<string>([Keys.credentials, Keys.accounts]);
const secureId = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, "_");

export function createStorage(): AppStorage {
  const sql = sqlStorage(driver(openDatabaseAsync("nava.db")));
  return {
    loadLibrary: sql.loadLibrary, saveLibrary: sql.saveLibrary,
    get: (k) => (secureKeys.has(k) ? SecureStore.getItemAsync(secureId(k)) : sql.get(k)),
    set: (k, v) => (secureKeys.has(k) ? SecureStore.setItemAsync(secureId(k), v) : sql.set(k, v)),
    remove: (k) => (secureKeys.has(k) ? SecureStore.deleteItemAsync(secureId(k)) : sql.remove(k)),
  };
}
