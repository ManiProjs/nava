import { z } from "zod";

/** Mirrors lib/navidrome_client.dart `MusicTrack`. */
export const MusicTrackSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  artist: z.string(),
  album: z.string(),
  genre: z.string(),
  /** seconds */
  duration: z.number().int().nonnegative(),
  coverArt: z.string().nullable().optional(),
  coverUrl: z.string().nullable().optional(),
  localPath: z.string().nullable().optional(),
  localArtworkPath: z.string().nullable().optional(),
  localMetadataRead: z.boolean().optional(),
  localModifiedMillis: z.number().nullable().optional(),
  suffix: z.string().nullable().optional(),
  disc: z.number().nullable().optional(),
  track: z.number().nullable().optional(),
  trackGainDb: z.number().nullable().optional(),
  albumGainDb: z.number().nullable().optional(),
  trackPeak: z.number().nullable().optional(),
  albumPeak: z.number().nullable().optional(),
});
export type MusicTrack = z.infer<typeof MusicTrackSchema>;

export const CredentialsSchema = z.object({
  baseUrl: z.string().url(),
  username: z.string().min(1),
  password: z.string().min(1),
});
export type NavidromeCredentials = z.infer<typeof CredentialsSchema>;

export const ListeningEventSchema = z.object({
  id: z.string(),
  artist: z.string(),
  album: z.string(),
  /** epoch millis */
  playedAt: z.number(),
  genre: z.string().default(""),
});
export type ListeningEvent = z.infer<typeof ListeningEventSchema>;

export interface ServerPlaylist {
  id: string;
  name: string;
  owner?: string;
}

export type ThemeName = "dark" | "amoled" | "light";

export const isLocalTrack = (t: Pick<MusicTrack, "localPath">): boolean =>
  !!t.localPath && t.localPath.length > 0;

const nonEmpty = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim().length > 0 ? v : undefined;

/** Lenient parse of a Subsonic `song` object (port of MusicTrack.fromJson). */
export function trackFromSubsonic(json: Record<string, unknown>): MusicTrack {
  const rg = parseReplayGainObject(json.replayGain);
  return {
    id: String(json.id ?? ""),
    title: String(json.title ?? "Untitled"),
    artist: nonEmpty(json.artist) ?? "Unknown artist",
    album: nonEmpty(json.album) ?? "Unknown album",
    genre: typeof json.genre === "string" ? json.genre.trim() : "",
    duration: typeof json.duration === "number" ? Math.round(json.duration) : 0,
    coverArt: typeof json.coverArt === "string" ? json.coverArt : null,
    suffix: typeof json.suffix === "string" ? json.suffix : null,
    disc: typeof json.discNumber === "number" ? json.discNumber : null,
    track: typeof json.track === "number" ? json.track : null,
    trackGainDb: rg.trackGainDb ?? parseReplayGainDb(json.trackGainDb),
    albumGainDb: rg.albumGainDb ?? parseReplayGainDb(json.albumGainDb),
    trackPeak: rg.trackPeak ?? parseReplayGainDb(json.trackPeak),
    albumPeak: rg.albumPeak ?? parseReplayGainDb(json.albumPeak),
  };
}

export function parseReplayGainDb(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+))/.exec(value);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

export function parseReplayGainObject(value: unknown): {
  trackGainDb: number | null; albumGainDb: number | null; trackPeak: number | null; albumPeak: number | null;
} {
  const g = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    trackGainDb: parseReplayGainDb(g.trackGain),
    albumGainDb: parseReplayGainDb(g.albumGain),
    trackPeak: parseReplayGainDb(g.trackPeak),
    albumPeak: parseReplayGainDb(g.albumPeak),
  };
}

/** Linear volume [0,1] from ReplayGain dB metadata (port of replayGainVolume). */
export function replayGainVolume(
  t: Pick<MusicTrack, "trackGainDb" | "albumGainDb" | "trackPeak" | "albumPeak">,
  opts: { useAlbumGain?: boolean; preampDb?: number } = {},
): number {
  const album = opts.useAlbumGain ?? false;
  const gain = album ? (t.albumGainDb ?? t.trackGainDb) : t.trackGainDb;
  if (gain == null || !Number.isFinite(gain)) return 1;
  const peak = album ? (t.albumPeak ?? t.trackPeak) : t.trackPeak;
  let adjusted = gain + (opts.preampDb ?? 0);
  if (peak != null && peak > 0 && Number.isFinite(peak)) {
    adjusted = Math.min(adjusted, (-20 * Math.log(peak)) / Math.LN10);
  }
  return Math.min(1, Math.max(0, 10 ** (adjusted / 20)));
}
