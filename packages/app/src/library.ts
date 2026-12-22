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

export interface CarSection { id: string; title: string; tracks: MusicTrack[] }

/** The lists a car screen offers: short, and only songs that can actually be played. */
export function carSections(library: MusicTrack[], favorites: Set<string>, playlists: Record<string, string[]>, history: ListeningEvent[], limit = 100): CarSection[] {
  const byId = new Map(library.map((t) => [t.id, t]));
  const pick = (ids: Iterable<string>) => [...new Set(ids)].flatMap((id) => byId.get(id) ?? []).slice(0, limit);
  return [
    { id: "favorites", title: "Favorites", tracks: pick(favorites) },
    { id: "recent", title: "Recently played", tracks: pick([...history].reverse().map((e) => e.id)) },
    ...Object.entries(playlists).map(([name, ids]) => ({ id: `playlist:${name}`, title: name, tracks: pick(ids) })),
  ].filter((s) => s.tracks.length);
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

/**
 * Artists and albums whose name matches every word of the query. Names that start with the query come first,
 * then the rest alphabetically, so "beck" leads with Beck. Albums also match on the artist's name.
 */
export function searchGroups(tracks: MusicTrack[], q: string, limit = 12): { artists: ArtistGroup[]; albums: AlbumGroup[] } {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return { artists: [], albums: [] };
  const needle = words.join(" ");
  const pick = <T,>(list: T[], name: (x: T) => string, hay: (x: T) => string) => list
    .filter((x) => { const h = hay(x).toLowerCase(); return words.every((w) => h.includes(w)); })
    .sort((a, b) => Number(!name(a).toLowerCase().startsWith(needle)) - Number(!name(b).toLowerCase().startsWith(needle))
      || name(a).localeCompare(name(b), undefined, { sensitivity: "base" }))
    .slice(0, limit);
  return {
    artists: pick(groupArtists(tracks), (a) => a.artist, (a) => a.artist),
    albums: pick(groupAlbums(tracks), (a) => a.album, (a) => a.album),
  };
}

// Ported from the Flutter app (lib/src/home_data.dart).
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
  // Songs that were once on repeat and then went quiet: three or more plays, the last more than half a year ago.
  const rediscover = [...counts].filter(([id, n]) => n >= 3 && (last.get(id) ?? 0) < now - 180 * 86_400_000)
    .sort((a, b) => b[1] - a[1]).slice(0, 50).map(([id]) => byId.get(id)!);
  return [
    { id: "recently-played", title: "Recently played", description: "Your latest listening, in order", tracks: recent },
    { id: "most-played", title: "Most played", description: "The tracks you return to most", tracks: most },
    { id: "never-played", title: "Never played", description: "A fresh corner of your library", tracks: library.filter((t) => !counts.has(t.id)) },
    { id: "forgotten-favorites", title: "Forgotten favorites", description: "Favorites you have not played in 30 days", tracks: forgotten },
    { id: "rediscover", title: "Rediscover", description: "Songs you once played a lot, not heard in six months", tracks: rediscover },
    { id: "short-and-sweet", title: "Short & sweet", description: "Tracks under three minutes", tracks: library.filter((t) => t.duration > 0 && t.duration <= 180) },
  ].filter((l) => l.tracks.length);
}

const DAY = 86_400_000;
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

/** One true thing from this device's history about a song in the running order. */
export function trackNote(track: { id: string; artist: string }, history: ListeningEvent[], favorites: Set<string>, now = Date.now()): string {
  const plays = history.filter((e) => e.id === track.id);
  const favorite = favorites.has(track.id);
  const say = (fact: string) => (favorite ? `Favorite, ${fact.charAt(0).toLowerCase()}${fact.slice(1)}` : fact);
  if (!plays.length) {
    const artist = track.artist.toLowerCase();
    return !favorite && history.some((e) => e.artist.toLowerCase() === artist) ? "New to you from an artist you play" : say("Never played");
  }
  const last = new Date(Math.max(...plays.map((e) => e.playedAt)));
  if (now - last.getTime() > 30 * DAY) {
    const year = last.getFullYear() === new Date(now).getFullYear() ? "" : ` ${last.getFullYear()}`;
    return say(`Not heard since ${last.toLocaleString("en-US", { month: "long" })}${year}`);
  }
  const hour = new Date(now).getHours();
  const around = plays.filter((e) => { const d = Math.abs(new Date(e.playedAt).getHours() - hour); return Math.min(d, 24 - d) <= 2; });
  if (around.length >= 2 && !favorite) return "You play this around now";
  return say(`Played ${times(plays.length)}`);
}

/** Clock time (epoch ms) each upcoming song starts, given what is left of the current one. */
export function startTimes(now: number, remainingMs: number, upcoming: { duration: number }[]): number[] {
  let at = now + Math.max(0, remainingMs);
  return upcoming.map((t) => { const start = at; at += t.duration * 1000; return start; });
}

/** What Home suggests beyond the picks: unplayed albums by artists you play, songs you have let slip, and albums never opened. */
export function discover(library: MusicTrack[], history: ListeningEvent[], favorites: Set<string>, now = Date.now(), limit = 12) {
  const plays = new Map<string, { count: number; last: number }>(); const artists = new Map<string, number>();
  for (const e of history) {
    const p = plays.get(e.id) ?? { count: 0, last: 0 };
    plays.set(e.id, { count: p.count + 1, last: Math.max(p.last, e.playedAt) });
    artists.set(e.artist.toLowerCase(), (artists.get(e.artist.toLowerCase()) ?? 0) + 1);
  }
  for (const t of library) if (favorites.has(t.id)) artists.set(t.artist.toLowerCase(), (artists.get(t.artist.toLowerCase()) ?? 0) + 3);
  const weight = (g: AlbumGroup) => artists.get(g.artist.toLowerCase()) ?? 0;
  const untouched = groupAlbums(library).filter((g) => g.tracks.every((t) => !plays.has(t.id) && !favorites.has(t.id)));
  const fromArtists = untouched.filter((g) => weight(g) > 0).sort((a, b) => weight(b) - weight(a)).slice(0, limit);
  const again = library.filter((t) => { const p = plays.get(t.id); return p && now - p.last > 30 * 86_400_000; })
    .sort((a, b) => plays.get(b.id)!.count - plays.get(a.id)!.count).slice(0, limit);
  const unplayed = untouched.filter((g) => weight(g) === 0).slice(0, limit);
  // Songs not yet heard come first, so a row leads with something new.
  const fresh = (list: MusicTrack[]) => [...list].sort((a, b) => Number(plays.has(a.id)) - Number(plays.has(b.id)));
  const group = (key: (t: MusicTrack) => string) => {
    const m = new Map<string, MusicTrack[]>();
    for (const t of library) { const k = key(t).toLowerCase(); if (k) m.set(k, [...(m.get(k) ?? []), t]); }
    return m;
  };
  const byArtist = group((t) => t.artist);
  const played = new Map<string, number>();
  for (const e of history) played.set(e.artist.toLowerCase(), (played.get(e.artist.toLowerCase()) ?? 0) + 1);
  const because = [...played].sort((a, b) => b[1] - a[1]).flatMap(([name]) => {
    const tracks = (byArtist.get(name) ?? []).filter((t) => !plays.has(t.id)).slice(0, limit);
    return tracks.length > 1 ? [{ artist: tracks[0]!.artist, tracks }] : [];
  }).slice(0, 2);
  const genreWeight = new Map<string, number>();
  for (const t of library) genreWeight.set(t.genre.toLowerCase(), (genreWeight.get(t.genre.toLowerCase()) ?? 0) + (plays.get(t.id)?.count ?? 0) * 10 + (favorites.has(t.id) ? 5 : 0) + 0.01);
  const genres = [...group((t) => t.genre)].sort((a, b) => genreWeight.get(b[0])! - genreWeight.get(a[0])!).slice(0, 2)
    .map(([, list]) => ({ genre: list[0]!.genre, tracks: fresh(list).slice(0, limit) }));
  const hour = (ms: number) => new Date(ms).getHours();
  const near = new Map<string, number>();
  for (const e of history) { const gap = Math.abs(hour(e.playedAt) - hour(now)); if (Math.min(gap, 24 - gap) <= 2) near.set(e.id, (near.get(e.id) ?? 0) + 1); }
  const aroundNow = library.filter((t) => (near.get(t.id) ?? 0) >= 2).sort((a, b) => near.get(b.id)! - near.get(a.id)!).slice(0, limit);
  const neglected = library.filter((t) => favorites.has(t.id) && now - (plays.get(t.id)?.last ?? 0) > 7 * 86_400_000).slice(0, limit);
  const newArtists = [...byArtist].filter(([name]) => !artists.has(name)).map(([, list]) => list[0]!).slice(0, limit);
  return { fromArtists, again, unplayed, because, genres, aroundNow, favorites: neglected, newArtists };
}

/** The order an album is meant to be heard in; songs without a number go last, by title. */
export function inAlbumOrder(tracks: MusicTrack[]): MusicTrack[] {
  const number = (t: MusicTrack) => (t.track ? (t.disc || 1) * 10_000 + t.track : Number.MAX_SAFE_INTEGER);
  return [...tracks].sort((a, b) => number(a) - number(b) || a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
}
