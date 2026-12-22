import { md5 } from "js-md5";
import { z } from "zod";
import { lyricsFromStructured, type TrackLyrics } from "./lyrics";
import {
  type MusicTrack, type NavidromeCredentials, type ServerPlaylist, trackFromSubsonic,
} from "@nava/shared";

export interface ServerPlayQueue { tracks: MusicTrack[]; currentId: string; positionMs: number; changed: string; changedBy: string }

export interface ServerArtist { id: string; name: string; coverArt: string | null }

export class NavidromeError extends Error {
  constructor(message: string, readonly kind: "network" | "http" | "server" | "protocol", readonly status?: number) {
    super(message);
    this.name = "NavidromeError";
  }
  /** Retryable failures (offline, timeouts, 5xx). Used by the scrobble queue. */
  get transient(): boolean {
    return this.kind === "network" || (this.kind === "http" && (this.status ?? 0) >= 500);
  }
}

const Envelope = z.object({
  "subsonic-response": z.object({
    status: z.string(),
    error: z.object({ code: z.number().optional(), message: z.string().optional() }).optional(),
  }).passthrough(),
});

type Params = Record<string, string | string[]>;
export type FetchLike = (input: string, init?: { signal?: AbortSignal }) => Promise<{
  ok: boolean; status: number; json(): Promise<unknown>;
}>;

export interface ClientOptions {
  fetch?: FetchLike;
  clientName?: string;
  timeoutMs?: number;
  randomSalt?: () => string;
}

const defaultSalt = () => {
  const b = new Uint8Array(16);
  // React Native (Hermes) has no global `crypto`; the Subsonic salt only needs
  // to be unique per request, so fall back to Math.random there.
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(b);
  else for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
};

const arr = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : [];
const rec = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : undefined;

/** Port of lib/navidrome_client.dart `NavidromeClient` (Subsonic API 1.16.1, token auth). */
export class NavidromeClient {
  readonly baseUrl: string;
  private readonly f: FetchLike;
  private readonly clientName: string;
  private readonly timeoutMs: number;
  private readonly salt: () => string;
  private readonly coverUrls = new Map<string, string>();

  constructor(readonly credentials: NavidromeCredentials, opts: ClientOptions = {}) {
    this.baseUrl = credentials.baseUrl.trim().replace(/\/+$/, "");
    this.f = opts.fetch ?? ((u, i) => fetch(u, i));
    this.clientName = opts.clientName ?? "Nava";
    this.timeoutMs = opts.timeoutMs ?? 25_000;
    this.salt = opts.randomSalt ?? defaultSalt;
  }

  private authParams(): Record<string, string> {
    const s = this.salt();
    return { u: this.credentials.username, t: md5(this.credentials.password + s), s, v: "1.16.1", c: this.clientName, f: "json" };
  }

  private url(endpoint: string, params: Params = {}): string {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...this.authParams(), ...params })) {
      if (Array.isArray(v)) v.forEach((x) => q.append(k, x)); else q.append(k, v);
    }
    return `${this.baseUrl}/rest/${endpoint}.view?${q.toString()}`;
  }

  private async request(endpoint: string, params: Params = {}): Promise<Record<string, unknown>> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      res = await this.f(this.url(endpoint, params), { signal: ctl.signal });
    } catch (e) {
      throw new NavidromeError(`Network error: ${(e as Error).message}`, "network");
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new NavidromeError(`HTTP ${res.status}`, "http", res.status);
    let body: unknown;
    try { body = await res.json(); } catch { throw new NavidromeError("Invalid JSON from server", "protocol"); }
    const parsed = Envelope.safeParse(body);
    if (!parsed.success) throw new NavidromeError("Unexpected server response", "protocol");
    const r = parsed.data["subsonic-response"];
    if (r.status !== "ok") throw new NavidromeError(r.error?.message ?? "Navidrome request failed", "server");
    return r as Record<string, unknown>;
  }

  async connect(): Promise<void> { await this.request("ping"); }

  async scrobble(id: string, opts: { time?: number; submission?: boolean } = {}): Promise<void> {
    await this.request("scrobble", {
      id, submission: String(opts.submission ?? true),
      ...(opts.time != null ? { time: String(opts.time) } : {}),
    });
  }

  async getServerPlaylists(): Promise<ServerPlaylist[]> {
    const r = await this.request("getPlaylists");
    return arr(rec(r.playlists)?.playlist)
      .map((p) => ({ id: String(p.id ?? ""), name: String(p.name ?? ""), owner: typeof p.owner === "string" ? p.owner : undefined }))
      .filter((p) => p.id !== "" && p.id !== "null" && p.name !== "");
  }

  async getServerPlaylistTrackIds(id: string): Promise<string[]> {
    const r = await this.request("getPlaylist", { id });
    return arr(rec(r.playlist)?.entry).map((e) => String(e.id ?? "")).filter(Boolean);
  }

  async createServerPlaylist(name: string, ids: string[]): Promise<string> {
    const r = await this.request("createPlaylist", { name, ...(ids.length ? { songId: ids } : {}) });
    const id = rec(r.playlist)?.id;
    if (id == null) throw new NavidromeError("Server did not return a playlist id", "protocol");
    return String(id);
  }

  async replaceServerPlaylist(id: string, ids: string[]): Promise<void> {
    await this.request("createPlaylist", { playlistId: id, ...(ids.length ? { songId: ids } : {}) });
    if (ids.length === 0) {
      const current = await this.getServerPlaylistTrackIds(id);
      if (current.length) await this.request("updatePlaylist", { playlistId: id, songIndexToRemove: current.map((_, i) => String(i)) });
    }
  }

  async deleteServerPlaylist(id: string): Promise<void> { await this.request("deletePlaylist", { id }); }

  async getStarredIds(): Promise<Set<string>> {
    const r = await this.request("getStarred2");
    return new Set(arr(rec(r.starred2)?.song).map((e) => String(e.id ?? "")).filter(Boolean));
  }
  async star(ids: Iterable<string>): Promise<void> { const l = [...ids]; if (l.length) await this.request("star", { id: l }); }
  async unstar(ids: Iterable<string>): Promise<void> { const l = [...ids]; if (l.length) await this.request("unstar", { id: l }); }

  /** OpenSubsonic: the lyrics Navidrome holds for a song, or null. Servers without the call answer with an error. */
  async getLyricsBySongId(id: string): Promise<TrackLyrics | null> {
    const r = await this.request("getLyricsBySongId", { id });
    return lyricsFromStructured(arr(rec(r.lyricsList)?.structuredLyrics) as Parameters<typeof lyricsFromStructured>[0]);
  }

  /** Every artist in one call; `coverArt` is what `coverArtUrl` takes to show their picture. */
  async getArtists(): Promise<ServerArtist[]> {
    const r = await this.request("getArtists");
    return arr(rec(r.artists)?.index).flatMap((i) => arr(i.artist))
      .map((a) => ({ id: String(a.id ?? ""), name: String(a.name ?? ""), coverArt: typeof a.coverArt === "string" ? a.coverArt : null }))
      .filter((a) => a.id && a.name);
  }

  async searchTracks(query: string, limit = 100): Promise<MusicTrack[]> {
    const q = query.trim();
    if (!q || limit <= 0) return [];
    const r = await this.request("search3", {
      query: q, songCount: String(Math.min(500, Math.max(1, limit))), songOffset: "0", albumCount: "0", artistCount: "0",
    });
    return arr(rec(r.searchResult3)?.song).map(trackFromSubsonic).filter((t) => t.id);
  }

  /** Pages through all albums, then loads tracks with bounded concurrency (8). */
  async getLibraryTracks(): Promise<MusicTrack[]> {
    const pageSize = 500;
    const albums: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    for (let offset = 0; ; offset += pageSize) {
      const r = await this.request("getAlbumList2", { type: "alphabeticalByName", size: String(pageSize), offset: String(offset) });
      const page = arr(rec(r.albumList2)?.album);
      const fresh = page.filter((a) => { const id = String(a.id ?? ""); return id !== "" && !seen.has(id) && !!seen.add(id); });
      albums.push(...fresh);
      if (page.length < pageSize || fresh.length === 0) break;
    }
    const out = new Map<string, MusicTrack>();
    for (let i = 0; i < albums.length; i += 8) {
      const batch = await Promise.all(albums.slice(i, i + 8).map(async (a) => {
        const r = await this.request("getAlbum", { id: String(a.id) });
        return arr(rec(r.album)?.song).map(trackFromSubsonic);
      }));
      for (const t of batch.flat()) if (t.id) out.set(t.id, t);
    }
    return [...out.values()];
  }

  /** Navidrome's one-per-user play queue (used for cross-device handoff). */
  async savePlayQueue(ids: string[], currentId: string, positionMs: number): Promise<void> {
    if (!ids.length) return;
    await this.request("savePlayQueue", { id: ids, current: currentId, position: String(Math.max(0, Math.round(positionMs))) });
  }
  async getPlayQueue(): Promise<ServerPlayQueue | null> {
    const r = await this.request("getPlayQueue");
    const q = rec(r.playQueue);
    if (!q) return null;
    const entries = arr(q.entry).map(trackFromSubsonic).filter((t) => t.id);
    if (!entries.length) return null;
    return {
      tracks: entries, currentId: String(q.current ?? entries[0]!.id), positionMs: Number(q.position ?? 0),
      changed: typeof q.changed === "string" ? q.changed : "", changedBy: typeof q.changedBy === "string" ? q.changedBy : "",
    };
  }

  coverArtUrl(id: string | null | undefined, size = 512): string | null {
    if (!id) return null;
    const key = `${id}:${size}`;
    let u = this.coverUrls.get(key);
    if (!u) { u = this.url("getCoverArt", { id, size: String(size) }); this.coverUrls.set(key, u); }
    return u;
  }
  streamUrl(id: string): string { return this.url("stream", { id }); }
  /** Original, untranscoded file for offline storage. */
  downloadUrl(id: string): string { return this.url("download", { id }); }
}
