import { useMemo } from "react";
import { recommendTracks } from "@nava/recommendations";
import type { MusicTrack } from "@nava/shared";
import { useApp, usePlayerState } from "./runtime";

/** The library in the current mode plus the Flutter app's three discovery rows and recent plays. */
export function usePicks() {
  const libraryTracks = useApp((s) => s.libraryTracks); const server = useApp((s) => s.library); const local = useApp((s) => s.localTracks);
  const showLocal = useApp((s) => s.showLocal); const offlineMode = useApp((s) => s.offlineMode);
  const history = useApp((s) => s.history); const favorites = useApp((s) => s.favorites);
  const current = usePlayerState().track?.id;
  const library = useMemo(() => libraryTracks(), [libraryTracks, server, local, showLocal, offlineMode]);

  return useMemo(() => {
    const byId = new Map(library.map((t) => [t.id, t]));
    const recent = [...new Set([...history].reverse().map((e) => e.id))].flatMap((id) => byId.get(id) ?? []);
    const recommended = recommendTracks(library, history, { favoriteIds: favorites, limit: 24 });
    const lately = (n: number) => new Set(history.slice(-n).map((e) => e.id));

    const recent12 = lately(12);
    let different: MusicTrack[] = recommended.filter((t) => !recent12.has(t.id) && !favorites.has(t.id));
    if (!different.length) different = library.filter((t) => t.id !== current);

    const artists = new Map<string, number>();
    for (const e of history) artists.set(e.artist.toLowerCase(), (artists.get(e.artist.toLowerCase()) ?? 0) + 1);
    for (const id of favorites) { const t = byId.get(id); if (t) artists.set(t.artist.toLowerCase(), (artists.get(t.artist.toLowerCase()) ?? 0) + 3); }
    const top = new Set([...artists].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([a]) => a));
    const recent8 = lately(8);
    const fromArtists = library.filter((t) => top.has(t.artist.toLowerCase()) && !recent8.has(t.id));

    const favoriteTracks = [...favorites].flatMap((id) => byId.get(id) ?? []);
    return { library, recent, recommended, different, fromArtists: fromArtists.length ? fromArtists : recommended, favoriteTracks };
  }, [library, history, favorites, current]);
}
