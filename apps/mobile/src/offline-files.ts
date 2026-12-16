import * as FS from "expo-file-system/legacy";
import type { OfflineFiles } from "@nava/core";

/** Offline downloads on iOS/Android: app document directory, legacy resumable downloads for progress + cancel. */
export function createOfflineFiles(): OfflineFiles {
  const dir = () => `${FS.documentDirectory}offline/`;
  const path = (n: string) => dir() + n;
  return {
    async init() { await FS.makeDirectoryAsync(dir(), { intermediates: true }).catch(() => {}); },
    async fetchTo(name, url, { onProgress, signal }) {
      const dl = FS.createDownloadResumable(url, path(name), {}, (p) => {
        if (p.totalBytesExpectedToWrite > 0) onProgress(p.totalBytesWritten / p.totalBytesExpectedToWrite);
      });
      const abort = () => { void dl.pauseAsync().catch(() => {}); };
      signal.addEventListener("abort", abort);
      try {
        const res = await dl.downloadAsync();
        if (signal.aborted) throw new Error("cancelled");
        if (!res || res.status < 200 || res.status >= 300) throw new Error(`Server returned HTTP ${res?.status ?? "error"}`);
        const info = await FS.getInfoAsync(path(name));
        const h = res.headers ?? {};
        const get = (k: string) => h[k] ?? h[k.toLowerCase()] ?? h[k.replace(/(^|-)(\w)/g, (_, a, b) => a + b.toUpperCase())];
        return { bytes: info.exists ? info.size : 0, contentType: res.mimeType ?? get("content-type") ?? "", contentDisposition: get("content-disposition") };
      } finally { signal.removeEventListener("abort", abort); }
    },
    async rename(from, to) { await FS.deleteAsync(path(to), { idempotent: true }); await FS.moveAsync({ from: path(from), to: path(to) }); },
    async exists(n) { return (await FS.getInfoAsync(path(n))).exists; },
    async delete(n) { await FS.deleteAsync(path(n), { idempotent: true }); },
    async urlFor(n) { return path(n); },
  };
}
