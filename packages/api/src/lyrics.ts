export interface LyricLine { timeMs: number | null; text: string }
export interface TrackLyrics { synced: boolean; lines: LyricLine[] }

/** Parses LRC text ([mm:ss.xx] lines). Falls back to unsynced lines if no timestamps. */
export function parseLrc(raw: string): TrackLyrics {
  const stamp = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const lines: LyricLine[] = [];
  let synced = false;
  for (const row of raw.split(/\r?\n/)) {
    const times: number[] = [];
    let m: RegExpExecArray | null;
    stamp.lastIndex = 0;
    while ((m = stamp.exec(row))) {
      const frac = m[3] ? Number(m[3].padEnd(3, "0").slice(0, 3)) : 0;
      times.push((Number(m[1]) * 60 + Number(m[2])) * 1000 + frac);
    }
    const text = row.replace(stamp, "").trim();
    if (times.length) { synced = true; for (const t of times) lines.push({ timeMs: t, text }); }
    else if (text && !/^\[[a-z]+:.*\]$/i.test(text)) lines.push({ timeMs: null, text });
  }
  if (synced) return { synced, lines: lines.filter((l) => l.timeMs != null).sort((a, b) => a.timeMs! - b.timeMs!) };
  return { synced: false, lines };
}

/** Index of the active synced line at positionMs, or -1. */
export function activeLine(l: TrackLyrics, positionMs: number): number {
  if (!l.synced) return -1;
  let lo = 0, hi = l.lines.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (l.lines[mid]!.timeMs! <= positionMs) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

/** LRCLIB lookup (https://lrclib.net). */
export async function fetchLyrics(
  t: { title: string; artist: string; album: string; duration: number },
  f: typeof fetch = fetch,
): Promise<TrackLyrics | null> {
  const q = new URLSearchParams({ track_name: t.title, artist_name: t.artist, album_name: t.album, duration: String(t.duration) });
  const res = await f(`https://lrclib.net/api/get?${q}`);
  if (!res.ok) return null;
  const j = (await res.json()) as { syncedLyrics?: string; plainLyrics?: string };
  if (j.syncedLyrics) return parseLrc(j.syncedLyrics);
  if (j.plainLyrics) return parseLrc(j.plainLyrics);
  return null;
}

interface Structured { synced?: boolean; offset?: number; line?: { start?: number; value?: string }[] }

/**
 * Lyrics as OpenSubsonic's getLyricsBySongId gives them: several versions (languages, synced or not).
 * A synced version wins; `offset` shifts every line, as the spec says.
 */
export function lyricsFromStructured(list: Structured[]): TrackLyrics | null {
  const usable = list.filter((l) => l.line?.some((x) => (x.value ?? "").trim()));
  const pick = usable.find((l) => l.synced) ?? usable[0];
  if (!pick?.line) return null;
  if (pick.synced) {
    const shift = pick.offset ?? 0;
    const lines = pick.line.filter((x) => typeof x.start === "number")
      .map((x) => ({ timeMs: Math.max(0, x.start! + shift), text: (x.value ?? "").trim() })).sort((a, b) => a.timeMs - b.timeMs);
    if (lines.length) return { synced: true, lines };
  }
  return { synced: false, lines: pick.line.map((x) => ({ timeMs: null, text: (x.value ?? "").trim() })) };
}

export interface LyricsSource { getLyricsBySongId?(id: string): Promise<TrackLyrics | null> }
const found = new Map<string, TrackLyrics | null>();

/**
 * Lyrics for a song: what the Navidrome server has first (tags or an .lrc next to the file), then LRCLIB.
 * Answers are kept for the session, but a failure is not, so a refresh tries again.
 */
export async function findLyrics(
  t: { id: string; title: string; artist: string; album: string; duration: number },
  server: LyricsSource | null,
  { f = fetch, refresh = false }: { f?: typeof fetch; refresh?: boolean } = {},
): Promise<TrackLyrics | null> {
  if (!refresh && found.has(t.id)) return found.get(t.id)!;
  let out: TrackLyrics | null = null;
  try { out = (await server?.getLyricsBySongId?.(t.id)) ?? null; } catch { /* an older server has no such call */ }
  if (!out) {
    try { out = await fetchLyrics(t, f); } catch { return null; }
  }
  found.set(t.id, out);
  return out;
}
