import React, { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { Artwork, SectionTitle, StatTile, Text, fonts, useTheme } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";
import { mostPlayedAlbums } from "../library";
import { useApp, usePlayer } from "../runtime";
import { useArtwork } from "../hooks";
import { Page, PageTitle } from "./common";

export function Stats() {
  const { c } = useTheme(); const player = usePlayer();
  const history = useApp((s) => s.history); const favorites = useApp((s) => s.favorites);
  const libraryTracks = useApp((s) => s.libraryTracks); const library = useMemo(() => libraryTracks(), [libraryTracks, history]);
  const albums = mostPlayedAlbums(history, library, 5);
  const [width, setWidth] = useState(0);
  const columns = width >= 900 ? 3 : 2;
  const card = width ? (width - 10 * (columns - 1)) / columns : ("48%" as const);
  const stats: [number, string][] = [
    [library.length, "TRACKS IN LIBRARY"], [new Set(library.map((t) => `${t.album}::${t.artist}`)).size, "ALBUMS"],
    [new Set(library.map((t) => t.artist)).size, "ARTISTS"], [history.length, "RECORDED PLAYS"], [favorites.size, "FAVORITES"],
  ];
  return (
    <Page>
      <PageTitle sub="A little snapshot of your music world, stored locally.">Your listening</PageTitle>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 20, marginBottom: 28 }}>
        {stats.map(([v, l]) => <StatTile key={l} value={v} label={l} style={{ flex: undefined, width: card }} />)}
      </View>
      <SectionTitle title="Most played albums" />
      {albums.length
        ? albums.map((a) => <AlbumRow key={`${a.album}::${a.artist}`} {...a} onPress={() => void player.playQueue([a.track], 0)} />)
        : <Text style={{ fontSize: 11, lineHeight: 18, color: c.muted }}>Your most-played albums will appear after you start listening.</Text>}
    </Page>
  );
}

function AlbumRow({ album, artist, count, track, onPress }: { album: string; artist: string; count: number; track: MusicTrack; onPress: () => void }) {
  const { c } = useTheme(); const art = useArtwork(track, 128);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${album}, ${artist}`} onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 8 }}>
      <Artwork uri={art} size={44} seed={album} />
      <View style={{ flex: 1, gap: 3 }}><Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 14 }}>{album}</Text><Text numberOfLines={1} style={{ fontSize: 11, color: c.muted }}>{artist}</Text></View>
      <Text style={{ fontSize: 10, color: c.lime }}>{count} plays</Text>
    </Pressable>
  );
}
