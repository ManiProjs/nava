import type { ListeningEvent, MusicTrack } from "@nava/shared";

export interface AlbumGroup { key: string; album: string; artist: string; coverArt: string | null; tracks: MusicTrack[] }
export interface ArtistGroup { key: string; artist: string; albums: AlbumGroup[]; trackCount: number }

const key = (...p: string[]) => p.map((s) => s.trim().toLowerCase()).join("::");

export function groupAlbums(tracks: MusicTrack[]): AlbumGroup[] {
  const m = new Map<string, AlbumGroup>();
  for (const t of tracks) {
    const k = key(t.album, t.artist);
    let g = m.get(k);
    if (!g) { g = { key: k, album: t.album, artist: t.artist, coverArt: t.coverArt ?? null, tracks: [] }; m.set(k, g); }
    g.tracks.push(t);
  }
  return [...m.values()].sort((a, b) => a.album.localeCompare(b.album, undefined, { sensitivity: "base" }));
}

export function groupArtists(tracks: MusicTrack[]): ArtistGroup[] {
  const m = new Map<string, ArtistGroup>();
  for (const a of groupAlbums(tracks)) {
    const k = key(a.artist);
    let g = m.get(k);
    if (!g) { g = { key: k, artist: a.artist, albums: [], trackCount: 0 }; m.set(k, g); }
    g.albums.push(a); g.trackCount += a.tracks.length;
  }
  return [...m.values()].sort((a, b) => a.artist.localeCompare(b.artist, undefined, { sensitivity: "base" }));
}

export interface Stats { plays: number; minutes: number; topArtists: { artist: string; count: number }[]; topTracks: { track: MusicTrack; count: number }[] }
export function computeStats(history: ListeningEvent[], tracks: MusicTrack[], top = 5): Stats {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const artists = new Map<string, number>(), ids = new Map<string, number>();
  let seconds = 0;
  for (const e of history) {
    artists.set(e.artist, (artists.get(e.artist) ?? 0) + 1); ids.set(e.id, (ids.get(e.id) ?? 0) + 1);
    seconds += byId.get(e.id)?.duration ?? 0;
  }
  return {
    plays: history.length, minutes: Math.round(seconds / 60),
    topArtists: [...artists].map(([artist, count]) => ({ artist, count })).sort((a, b) => b.count - a.count || a.artist.localeCompare(b.artist)).slice(0, top),
    topTracks: [...ids].flatMap(([id, count]) => { const t = byId.get(id); return t ? [{ track: t, count }] : []; }).sort((a, b) => b.count - a.count).slice(0, top),
  };
}

/** Case-insensitive, multi-word AND match across title/artist/album, for offline/instant filtering. */
export function filterTracks(tracks: MusicTrack[], q: string, limit = 200): MusicTrack[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out: MusicTrack[] = [];
  for (const t of tracks) {
    const hay = `${t.title} ${t.artist} ${t.album}`.toLowerCase();
    if (words.every((w) => hay.includes(w))) { out.push(t); if (out.length >= limit) break; }
  }
  return out;
}

// Ported from the Flutter app (lib/src/home_data.dart).
export const greeting = (hour: number): string =>
  hour >= 5 && hour < 12 ? "Good morning." : hour >= 12 && hour < 17 ? "Good afternoon." : hour >= 17 && hour < 21 ? "Good evening." : "Good night.";

export function mostPlayedAlbums(history: ListeningEvent[], tracks: MusicTrack[], limit = 10) {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const m = new Map<string, { album: string; artist: string; count: number; track: MusicTrack }>();
  for (const e of history) {
    const track = byId.get(e.id);
    if (!track) continue;
    const k = `${e.album}::${e.artist}`;
    m.set(k, { album: e.album, artist: e.artist, count: (m.get(k)?.count ?? 0) + 1, track });
  }
  return [...m.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

export function mostPlayedArtists(history: ListeningEvent[], tracks: MusicTrack[], limit = 5) {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const m = new Map<string, { artist: string; count: number; track: MusicTrack }>();
  for (const e of history) {
    const track = byId.get(e.id);
    if (!track) continue;
    const k = e.artist.toLowerCase();
    const prev = m.get(k);
    m.set(k, { artist: e.artist, count: (prev?.count ?? 0) + 1, track: prev?.track ?? track });
  }
  return [...m.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

export interface SmartPlaylist { id: string; title: string; description: string; tracks: MusicTrack[] }
export function smartPlaylists(history: ListeningEvent[], library: MusicTrack[], favorites: Set<string>, now = Date.now()): SmartPlaylist[] {
  const byId = new Map(library.map((t) => [t.id, t]));
  const counts = new Map<string, number>(), last = new Map<string, number>();
  for (const e of history) {
    if (!byId.has(e.id)) continue;
    counts.set(e.id, (counts.get(e.id) ?? 0) + 1);
    last.set(e.id, Math.max(last.get(e.id) ?? 0, e.playedAt));
  }
  const recent = [...new Set([...history].reverse().map((e) => e.id))].flatMap((id) => byId.get(id) ?? []).slice(0, 50);
  const most = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 50).map(([id]) => byId.get(id)!);
  const forgotten = [...favorites].flatMap((id) => byId.get(id) ?? []).filter((t) => (last.get(t.id) ?? 0) < now - 30 * 86_400_000);
  return [
    { id: "recently-played", title: "Recently played", description: "Your latest listening, in order", tracks: recent },
    { id: "most-played", title: "Most played", description: "The tracks you return to most", tracks: most },
    { id: "never-played", title: "Never played", description: "A fresh corner of your library", tracks: library.filter((t) => !counts.has(t.id)) },
    { id: "forgotten-favorites", title: "Forgotten favorites", description: "Favorites you have not played in 30 days", tracks: forgotten },
    { id: "short-and-sweet", title: "Short & sweet", description: "Tracks under three minutes", tracks: library.filter((t) => t.duration > 0 && t.duration <= 180) },
  ].filter((l) => l.tracks.length);
}
