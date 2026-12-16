import { parseBlob, parseBuffer } from "music-metadata";
import type { MusicTrack } from "@nava/shared";

export interface LocalFolder { id: string; name: string; /** opaque to core: path, SAF uri, directory handle key… */ uri: string }
export interface LocalFileRef { name: string; uri: string; size: number; modified: number }

/** Per-platform folder access (Tauri fs, expo-file-system, File System Access API / <input webkitdirectory>). */
export interface LocalMusicBackend {
  pickFolder(): Promise<LocalFolder | null>;
  /** All audio-looking files under the folder, recursively. Throws if the folder no longer exists. */
  list(folder: LocalFolder): Promise<LocalFileRef[]>;
  open(ref: LocalFileRef): Promise<Blob>;
  /** Persist embedded cover art; return a loadable URL/path or null. */
  saveArtwork?(trackId: string, bytes: Uint8Array, mime: string): Promise<string | null>;
  /** URL the audio engine can play for a local file (e.g. convertFileSrc / file:// / blob:). */
  playbackUrl(ref: { uri: string }): Promise<string> | string;
}

export const AUDIO_EXTENSIONS = new Set(["mp3", "flac", "ogg", "oga", "opus", "m4a", "m4b", "aac", "wav", "wma", "aiff", "aif", "mp2"]);
export const isAudioName = (n: string) => AUDIO_EXTENSIONS.has(n.split(".").pop()?.toLowerCase() ?? "");

/** FNV-1a — stable, dependency-free id from a URI. */
export function hashId(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
export const localTrackId = (uri: string) => `local:${hashId(uri)}`;
export const isLocalId = (id: string) => id.startsWith("local:");

export interface ParsedTags {
  title?: string; artist?: string; album?: string; genre: string; duration?: number;
  artwork?: { data: Uint8Array; format: string };
  trackGainDb: number | null; albumGainDb: number | null; trackPeak: number | null; albumPeak: number | null;
}

/** Embedded tags incl. ReplayGain and front cover (port of `_readEmbeddedMetadata`). */
export async function readLocalTags(blob: Blob, name: string): Promise<ParsedTags> {
  const opts = { duration: true, skipPostHeaders: true } as const;
  const mimeType = blob.type || undefined;
  let md;
  try { md = await parseBlob(blob, { ...opts, ...(mimeType ? { mimeType } : {}) }); }
  catch { md = await parseBuffer(new Uint8Array(await blob.arrayBuffer()), { mimeType: mimeType ?? name, size: blob.size }, opts); }
  const c = md.common;
  const pic = c.picture?.find((p) => p.type === "Cover (front)") ?? c.picture?.[0];
  const n = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return {
    title: c.title, artist: c.artist ?? c.albumArtist, album: c.album, genre: c.genres?.[0] ?? "",
    duration: md.format.duration ? Math.round(md.format.duration) : undefined,
    artwork: pic ? { data: pic.data, format: pic.format } : undefined,
    trackGainDb: n(c.replayGainTrackGain?.dB), albumGainDb: n(c.replayGainAlbumGain?.dB),
    trackPeak: n(c.replayGainTrackPeak?.ratio), albumPeak: n(c.replayGainAlbumPeak?.ratio),
  };
}

const stem = (n: string) => n.replace(/\.[^.]+$/, "");

export interface ScanResult { tracks: MusicTrack[]; errors: string[]; scanned: number; reused: number }

/**
 * Scan folders, reusing metadata for files whose size/modified time are unchanged. A failing file is
 * kept with filename-derived metadata and never aborts the scan; a missing folder is reported.
 */
export async function scanLocalFolders(backend: LocalMusicBackend, folders: LocalFolder[], previous: MusicTrack[], onProgress?: (done: number, total: number) => void): Promise<ScanResult> {
  const prev = new Map(previous.map((t) => [t.id, t]));
  const errors: string[] = []; const refs: LocalFileRef[] = [];
  for (const f of folders) {
    try { refs.push(...(await backend.list(f))); } catch (e) { errors.push(`Could not read folder “${f.name}”: ${(e as Error).message}`); }
  }
  const seen = new Set<string>(); const tracks: MusicTrack[] = []; let reused = 0, scanned = 0, i = 0;
  for (const ref of refs) {
    onProgress?.(i++, refs.length);
    const id = localTrackId(ref.uri);
    if (seen.has(id)) continue; seen.add(id);
    const old = prev.get(id);
    if (old && old.localMetadataRead && old.localModifiedMillis === ref.modified) { tracks.push(old); reused++; continue; }
    scanned++;
    const base: MusicTrack = { id, title: stem(ref.name), artist: "Unknown artist", album: "Unknown album", genre: "", duration: 0, localPath: ref.uri, localModifiedMillis: ref.modified, localMetadataRead: true, suffix: ref.name.split(".").pop()?.toLowerCase() ?? null };
    try {
      const t = await readLocalTags(await backend.open(ref), ref.name);
      let art: string | null = old?.localArtworkPath ?? null;
      if (t.artwork && backend.saveArtwork) art = await backend.saveArtwork(id, t.artwork.data, t.artwork.format).catch(() => null);
      tracks.push({ ...base, title: t.title?.trim() || base.title, artist: t.artist?.trim() || base.artist, album: t.album?.trim() || base.album, genre: t.genre, duration: t.duration ?? 0, localArtworkPath: art, trackGainDb: t.trackGainDb, albumGainDb: t.albumGainDb, trackPeak: t.trackPeak, albumPeak: t.albumPeak });
    } catch (e) { errors.push(`Could not read tags of ${ref.name}: ${(e as Error).message}`); tracks.push(base); }
  }
  onProgress?.(refs.length, refs.length);
  return { tracks, errors, scanned, reused };
}
