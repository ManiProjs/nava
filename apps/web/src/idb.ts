import type { AppStorage } from "@nava/shared";
import { loadLibraryChunked, saveLibraryChunked } from "@nava/shared";

/** IndexedDB key/value store (no 5 MB localStorage ceiling, so large library caches fit). */
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open("nava", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const tx = <T,>(db: IDBDatabase, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) =>
  new Promise<T>((res, rej) => { const r = f(db.transaction("kv", mode).objectStore("kv")); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export function idbStorage(secure?: { keys: Set<string>; get(k: string): Promise<string | null>; set(k: string, v: string): Promise<void>; remove(k: string): Promise<void> }): AppStorage {
  const db = open();
  const kv: AppStorage = {
    async get(k) { if (secure?.keys.has(k)) return secure.get(k); return ((await tx(await db, "readonly", (s) => s.get(k))) as string | undefined) ?? null; },
    async set(k, v) { if (secure?.keys.has(k)) return secure.set(k, v); await tx(await db, "readwrite", (s) => s.put(v, k)); },
    async remove(k) { if (secure?.keys.has(k)) return secure.remove(k); await tx(await db, "readwrite", (s) => s.delete(k)); },
  };
  kv.loadLibrary = () => loadLibraryChunked(kv);
  kv.saveLibrary = (t) => saveLibraryChunked(kv, t);
  return kv;
}
