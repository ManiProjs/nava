import { useEffect, useState } from "react";
import type { MusicTrack } from "@nava/shared";
import { isLocalTrack } from "@nava/shared";
import { useApp, useOffline } from "./runtime";

/** Artwork URL: embedded local art → downloaded copy (works offline) → server cover art. */
export function useArtwork(t: MusicTrack | null | undefined, size = 128): string | null {
  const client = useApp((s) => s.client)();
  const offline = useOffline();
  const id = t?.id; const has = !!(id && offline?.has(id));
  const [off, setOff] = useState<string | null>(null);
  useEffect(() => {
    let dead = false; setOff(null);
    if (id && has && offline) offline.artUrl(id).then((u) => !dead && setOff(u)).catch(() => {});
    return () => { dead = true; };
  }, [id, has, offline]);
  if (!t) return null;
  if (isLocalTrack(t)) return t.localArtworkPath ?? null;
  return off ?? client?.coverArtUrl(t.coverArt, size) ?? null;
}
export const fmtBytes = (n: number) => (n < 1024 ** 2 ? `${Math.round(n / 1024)} KB` : n < 1024 ** 3 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${(n / 1024 ** 3).toFixed(2)} GB`);
