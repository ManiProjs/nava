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
