import type { FetchLike } from "@nava/api";
import { Keys, type AppStorage } from "@nava/shared";
import { idbStorage } from "./idb";

declare global { interface Window { __TAURI_INTERNALS__?: unknown } }
export const isTauri = () => typeof window !== "undefined" && !!window.__TAURI_INTERNALS__;

/** Tauri's HTTP plugin runs in Rust, so Navidrome servers without browser CORS headers still work on desktop. */
export const tauriFetch: FetchLike = async (url, init) => {
  const { fetch } = await import("@tauri-apps/plugin-http");
  return fetch(url, init) as never;
};

/** Credentials live in the OS keychain (Rust `keyring` commands); everything else in IndexedDB. */
export function desktopStorage(): AppStorage {
  const invoke = async <T,>(cmd: string, args: Record<string, unknown>) => (await import("@tauri-apps/api/core")).invoke<T>(cmd, args);
  return idbStorage({
    keys: new Set<string>([Keys.credentials, Keys.accounts]),
    get: (key) => invoke<string | null>("secret_get", { key }),
    set: (key, value) => invoke<void>("secret_set", { key, value }),
    remove: (key) => invoke<void>("secret_delete", { key }),
  });
}
export const browserStorage = (): AppStorage => idbStorage();
