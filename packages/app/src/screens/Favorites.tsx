import React, { useMemo } from "react";
import { View } from "react-native";
import { EmptyState } from "@nava/design-system";
import { useApp } from "../runtime";
import { PageTitle, TrackList } from "./common";

export function Favorites() {
  const index = useApp((s) => s.trackIndex); const favs = useApp((s) => s.favorites); const lib = useApp((s) => s.library); const local = useApp((s) => s.localTracks);
  const tracks = useMemo(() => { const m = index(); return [...favs].flatMap((id) => (m.get(id) ? [m.get(id)!] : [])); }, [index, favs, lib, local]);
  return <TrackList tracks={tracks}
    header={<View style={{ marginBottom: 22 }}><PageTitle sub="The tracks you saved with a heart.">Your favorites</PageTitle></View>}
    empty={<EmptyState title="No favorites yet" body="Play a track and tap the heart in the full-screen player to save it here." />} />;
}
