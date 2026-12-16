import type { OfflineFiles } from "@nava/core";
import type { FetchLike } from "@nava/api";

/**
 * Offline downloads in browsers and the Tauri webview via the Cache API (persistent, quota-managed).
 * Playback uses blob: URLs created on demand (the previous one for a name is revoked).
 */
export function createBrowserOfflineFiles(fetchImpl?: FetchLike): OfflineFiles {
  const NAME = "nava-offline";
  const key = (n: string) => `https://nava.invalid/offline/${encodeURIComponent(n)}`;
  const cache = () => caches.open(NAME);
  const urls = new Map<string, string>();
  const doFetch: (u: string, s: AbortSignal) => Promise<Response> = fetchImpl
    ? (u, signal) => fetchImpl(u, { signal }) as unknown as Promise<Response> : (u, signal) => fetch(u, { signal });
  return {
    async init() { await cache(); },
    async fetchTo(name, url, { onProgress, signal }) {
      const res = await doFetch(url, signal);
      if (!res.ok) throw new Error(`Server returned HTTP ${res.status}`);
      const total = Number(res.headers.get("content-length") ?? 0);
      const chunks: Uint8Array[] = []; let got = 0;
      const reader = res.body?.getReader();
      if (reader) {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value); got += value.length;
          if (total > 0) onProgress(got / total);
        }
      } else { const b = new Uint8Array(await res.arrayBuffer()); chunks.push(b); got = b.length; }
      if (signal.aborted) throw new Error("cancelled");
      const type = res.headers.get("content-type") ?? "";
      const headers: Record<string, string> = { "content-type": type };
      const disp = res.headers.get("content-disposition"); if (disp) headers["content-disposition"] = disp;
      await (await cache()).put(key(name), new Response(new Blob(chunks as BlobPart[], { type }), { headers }));
      return { bytes: got, contentType: type, contentDisposition: disp ?? undefined };
    },
    async rename(from, to) {
      const c = await cache(); const r = await c.match(key(from)); if (!r) throw new Error("missing file");
      await c.put(key(to), r.clone()); await c.delete(key(from));
    },
    async exists(n) { return !!(await (await cache()).match(key(n))); },
    async delete(n) { const u = urls.get(n); if (u) { URL.revokeObjectURL(u); urls.delete(n); } await (await cache()).delete(key(n)); },
    async urlFor(n) {
      const existing = urls.get(n); if (existing) return existing;
      const r = await (await cache()).match(key(n)); if (!r) throw new Error("missing file");
      const u = URL.createObjectURL(await r.blob()); urls.set(n, u); return u;
    },
  };
}
