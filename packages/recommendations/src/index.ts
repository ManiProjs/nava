import type { ListeningEvent, MusicTrack } from "@nava/shared";

const DAY_MS = 86_400_000;
const lc = (s: string) => s.trim().toLowerCase();
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const bump = (m: Map<string, number>, k: string, by: number) => m.set(k, (m.get(k) ?? 0) + by);
const bumpMax = (m: Map<string, number>, k: string, v: number) => m.set(k, Math.max(m.get(k) ?? 0, v));

/** Deterministic PRNG (mulberry32) so seeded Flow queues are reproducible. */
export function seededRandom(seed?: number): () => number {
  if (seed === undefined) return Math.random;
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface FlowOptions {
  tracks: MusicTrack[];
  history: ListeningEvent[];
  favoriteIds?: Set<string>;
  artistFeedback?: Record<string, number>;
  trackFeedback?: Record<string, number>;
  excludedArtistKeys?: Set<string>;
  excludedTrackIds?: Set<string>;
  excludedIds?: Set<string>;
  familiarity?: number;
  variety?: number;
  limit?: number;
  seed?: number;
  nowMillis?: number;
}

/** Port of `buildFlowQueue`: on-device personalised batch from metadata + listening signals only. */
export function buildFlowQueue(o: FlowOptions): MusicTrack[] {
  const limit = o.limit ?? 80;
  if (o.tracks.length === 0 || limit <= 0) return [];
  const favoriteIds = o.favoriteIds ?? new Set<string>();
  const artistFeedback = o.artistFeedback ?? {};
  const trackFeedback = o.trackFeedback ?? {};
  const familiarity = clamp(o.familiarity ?? 0.62, 0, 1);
  const variety = clamp(o.variety ?? 0.68, 0, 1);
  const now = o.nowMillis ?? Date.now();

  const artistAff = new Map<string, number>(), albumAff = new Map<string, number>(), genreAff = new Map<string, number>();
  const favArtist = new Map<string, number>(), favAlbum = new Map<string, number>(), favGenre = new Map<string, number>();
  const trackRec = new Map<string, number>(), artistRec = new Map<string, number>(), albumRec = new Map<string, number>();

  o.history.forEach((e, i) => {
    const ageDays = e.playedAt <= 0 ? o.history.length - i : Math.max(0, now - e.playedAt) / DAY_MS;
    const w = clamp(Math.exp(-ageDays / 45), 0.04, 1);
    const artist = lc(e.artist), album = `${lc(e.album)}::${artist}`, genre = lc(e.genre ?? "");
    bump(artistAff, artist, w); bump(albumAff, album, w);
    bumpMax(trackRec, e.id, w); bumpMax(artistRec, artist, w); bumpMax(albumRec, album, w);
    if (genre) bump(genreAff, genre, w);
  });

  for (const t of o.tracks) {
    if (!favoriteIds.has(t.id)) continue;
    const artist = lc(t.artist);
    bump(favArtist, artist, 1); bump(favAlbum, `${lc(t.album)}::${artist}`, 1);
    if (t.genre.trim()) bump(favGenre, lc(t.genre), 1);
  }

  const unique = new Map<string, MusicTrack>();
  for (const t of o.tracks) {
    if (!t.id || o.excludedIds?.has(t.id) || o.excludedTrackIds?.has(t.id) ||
      o.excludedArtistKeys?.has(lc(t.artist)) || (trackFeedback[t.id] ?? 0) <= -2) continue;
    if (!unique.has(t.id)) unique.set(t.id, t);
  }

  const candidates = [...unique.values()].map((track) => {
    const artist = lc(track.artist), album = `${lc(track.album)}::${artist}`, genre = lc(track.genre);
    const artistFam = (artistAff.get(artist) ?? 0) / 5 + (favArtist.get(artist) ?? 0) * 0.16;
    const albumFam = (albumAff.get(album) ?? 0) / 4 + (favAlbum.get(album) ?? 0) * 0.18;
    const famScore = clamp(artistFam * 0.68 + albumFam * 0.22 + (favoriteIds.has(track.id) ? 0.3 : 0), 0, 1);
    const tr = trackRec.get(track.id);
    const discovery = (1 - famScore) * 0.78 + (tr !== undefined ? -0.42 * tr : 0.18);
    const genreScore = genre ? clamp((genreAff.get(genre) ?? 0) / 5 + (favGenre.get(genre) ?? 0) * 0.12, 0, 1) * 0.22 : 0;
    const artistScore = clamp(artistFeedback[artist] ?? 0, -2, 2) * 0.24;
    const trackScore = clamp(trackFeedback[track.id] ?? 0, -2, 2) * 0.34;
    const recencyPenalty = (artistRec.get(artist) ?? 0) * 0.12 + (albumRec.get(album) ?? 0) * 0.08;
    const score = familiarity * famScore + (1 - familiarity) * discovery + genreScore + artistScore + trackScore - recencyPenalty;
    return { track, artist, album, score };
  });

  const remaining = [...candidates];
  const result: MusicTrack[] = [];
  const recentArtists = new Map<string, number>(), recentAlbums = new Map<string, number>();
  const rnd = seededRandom(o.seed);
  const dec = (m: Map<string, number>, k: string) => {
    const c = m.get(k) ?? 0;
    if (c <= 1) m.delete(k); else m.set(k, c - 1);
  };
  while (remaining.length && result.length < limit) {
    const scores = remaining.map((c) => c.score - (recentArtists.get(c.artist) ?? 0) * variety * 0.48 - (recentAlbums.get(c.album) ?? 0) * variety * 0.22);
    const max = Math.max(...scores);
    const temp = 0.22 + variety * 0.22;
    const weights = scores.map((s) => Math.exp((s - max) / temp));
    let draw = rnd() * weights.reduce((a, b) => a + b, 0);
    let sel = weights.length - 1;
    for (let i = 0; i < weights.length; i++) { draw -= weights[i]!; if (draw <= 0) { sel = i; break; } }
    const [pick] = remaining.splice(sel, 1);
    result.push(pick!.track);
    bump(recentArtists, pick!.artist, 1); bump(recentAlbums, pick!.album, 1);
    if (result.length > 4) {
      const ex = result[result.length - 5]!;
      const ea = lc(ex.artist);
      dec(recentArtists, ea); dec(recentAlbums, `${lc(ex.album)}::${ea}`);
    }
  }
  return result;
}

/** Port of `recommendTracks`: explainable, on-device scoring with no cloud service. */
export function recommendTracks(
  tracks: MusicTrack[], history: ListeningEvent[],
  opts: { currentId?: string; favoriteIds?: Set<string>; limit?: number } = {},
): MusicTrack[] {
  const limit = opts.limit ?? 10;
  if (tracks.length === 0 || limit <= 0) return [];
  const favoriteIds = opts.favoriteIds ?? new Set<string>();
  const recent = history.length > 120 ? history.slice(-120) : history;
  const artistC = new Map<string, number>(), albumC = new Map<string, number>(), trackC = new Map<string, number>();
  const libArtist = new Map<string, number>(), libAlbum = new Map<string, number>();
  const favArtists = new Map<string, number>(), favAlbums = new Map<string, number>();

  for (const t of tracks) {
    bump(libArtist, t.artist.toLowerCase(), 1);
    bump(libAlbum, `${t.album.toLowerCase()}::${t.artist.toLowerCase()}`, 1);
    if (favoriteIds.has(t.id)) { bump(favArtists, t.artist.toLowerCase(), 1); bump(favAlbums, t.album.toLowerCase(), 1); }
  }
  recent.forEach((e, i) => {
    const age = recent.length - i;
    const w = Math.max(0.25, 1 - age / Math.max(recent.length, 1));
    bump(artistC, e.artist.toLowerCase(), w); bump(albumC, e.album.toLowerCase(), w * 0.65); bump(trackC, e.id, w);
  });
  const played = new Set(recent.map((e) => e.id));

  const ranked = tracks.filter((t) => t.id !== opts.currentId).map((t) => {
    const artist = t.artist.toLowerCase(), album = t.album.toLowerCase(), key = `${album}::${artist}`;
    const tie = t.id ? [...t.id].reduce((s, c) => s + c.charCodeAt(0), 0) % 23 : 0;
    const score =
      (artistC.get(artist) ?? 0) * 2 + (albumC.get(album) ?? 0) * 1.5 +
      (favArtists.get(artist) ?? 0) * 2.8 + (favAlbums.get(album) ?? 0) * 1.8 -
      (trackC.get(t.id) ?? 0) * 1.5 + (favoriteIds.has(t.id) ? 2 : 0) +
      Math.min((libAlbum.get(key) ?? 1) - 1, 6) * 0.12 + ((libArtist.get(artist) ?? 1) > 1 ? 0.15 : 0) + tie / 100;
    return { track: t, score, wasPlayed: played.has(t.id) };
  }).sort((a, b) => b.score - a.score);

  const unplayed = ranked.filter((r) => !r.wasPlayed);
  const pool = unplayed.length >= Math.min(limit, tracks.length) ? unplayed : ranked;
  return pool.slice(0, limit).map((r) => r.track);
}
export * from "./flow";
