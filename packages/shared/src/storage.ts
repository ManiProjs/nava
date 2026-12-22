/** Async key/value store; implemented per platform (AsyncStorage, localStorage, Tauri store). */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

import type { MusicTrack } from "./models";

/** KeyValueStore plus an optional bulk library cache (SQLite table where available). */
export interface AppStorage extends KeyValueStore {
  loadLibrary?(): Promise<MusicTrack[]>;
  saveLibrary?(tracks: MusicTrack[]): Promise<void>;
}

const CHUNK = 500;
/** Library cache on plain key/value storage: chunked JSON so no single value gets huge. */
export async function saveLibraryChunked(kv: KeyValueStore, tracks: MusicTrack[]): Promise<void> {
  const old = Number((await kv.get("nava.library.chunks")) ?? 0);
  const n = Math.ceil(tracks.length / CHUNK);
  for (let i = 0; i < n; i++) await kv.set(`nava.library.${i}`, JSON.stringify(tracks.slice(i * CHUNK, (i + 1) * CHUNK)));
  for (let i = n; i < old; i++) await kv.remove(`nava.library.${i}`);
  await kv.set("nava.library.chunks", String(n));
}
export async function loadLibraryChunked(kv: KeyValueStore): Promise<MusicTrack[]> {
  const n = Number((await kv.get("nava.library.chunks")) ?? 0);
  const out: MusicTrack[] = [];
  for (let i = 0; i < n; i++) {
    try { out.push(...(JSON.parse((await kv.get(`nava.library.${i}`)) ?? "[]") as MusicTrack[])); } catch { /* skip corrupt chunk */ }
  }
  return out;
}

export class MemoryStore implements KeyValueStore {
  private m = new Map<string, string>();
  async get(k: string) { return this.m.get(k) ?? null; }
  async set(k: string, v: string) { this.m.set(k, v); }
  async remove(k: string) { this.m.delete(k); }
}

/** Preference keys, identical to the Flutter app so exported data stays recognisable. */
export const Keys = {
  theme: "nava.theme", credentials: "nava.navidrome.credentials", history: "nava.listening.history",
  favorites: "nava.favorites", reduceMotion: "nava.reduce-motion", playlists: "nava.local.playlists",
  autoAdvance: "nava.playback.auto-advance", visualizer: "nava.playback.visualizer",
  shuffle: "nava.playback.shuffle", repeatAll: "nava.playback.repeat-all", repeatOne: "nava.playback.repeat-one",
  queue: "nava.playback.queue", speed: "nava.playback.speed",
  replayGainEnabled: "nava.playback.replay-gain.enabled", replayGainAlbum: "nava.playback.replay-gain.album-mode",
  replayGainPreamp: "nava.playback.replay-gain.preamp",
  syncEnabled: "nava.sync.enabled", syncState: "nava.sync.state.v1",
  localTracks: "nava.local.tracks", localFolders: "nava.local.folders", librarySource: "nava.library-source.v1",
  flowHidden: "nava.flow.hidden-tracks.v1", flowArtistFeedback: "nava.flow.artist-feedback.v1",
  flowExcluded: "nava.flow.excluded-tracks.v1", flowProtected: "nava.flow.protected-tracks.v1",
  recommendationDismissed: "nava.recommendations.dismissed", handoffSeen: "nava.handoff.seen", deviceName: "nava.device.name", deviceTag: "nava.device.tag", lastAccount: "nava.account.last", accounts: "nava.accounts.v1",
  scrobbleEnabled: "nava.scrobble.enabled", scrobbleQueue: "nava.scrobble.pending.v1",
  offlineIndex: "nava.offline.index.v1", tasteProfile: "nava.taste-profile.v1",
  searchHistory: "nava.search.history.v1", flowPreferences: "nava.flow.preferences.v1", flowSession: "nava.flow.session.v1",
} as const;
