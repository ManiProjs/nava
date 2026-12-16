import React, { useMemo } from "react";
import { ScrollView, View } from "react-native";
import { Artwork, Button, IconButton, Text, fonts, useTheme } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";
import { useApp, useOffline, usePlayer } from "../runtime";
import { useArtwork } from "../hooks";
import { dragRegion, useNav } from "../nav";
import { Track } from "./common";

/** Album or artist page (Flutter `_showCollectionDetails`). */
export function Collection({ of, track }: { of: "album" | "artist"; track: MusicTrack }) {
  const { c } = useTheme(); const nav = useNav(); const player = usePlayer(); const offline = useOffline();
  const client = useApp((s) => s.client)(); const libraryTracks = useApp((s) => s.libraryTracks);
  const art = useArtwork(track, 320);
  const isArtist = of === "artist";
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const tracks = useMemo(() => libraryTracks()
    .filter((t) => same(t.artist, track.artist) && (isArtist || same(t.album, track.album)))
    .sort((a, b) => (isArtist ? a.album.localeCompare(b.album) : 0) || a.title.localeCompare(b.title, undefined, { sensitivity: "base" })), [libraryTracks, track, isArtist]);
  const remote = tracks.filter((t) => !t.id.startsWith("local:"));
  const missing = offline ? remote.filter((t) => !offline.has(t.id)) : [];
  const label = { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 1.5, color: c.muted } as const;

  return (
    <View style={{ flex: 1 }}>
      <View {...dragRegion} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingRight: 12, paddingLeft: nav.titleInset || 12, paddingTop: 6 }}>
        <IconButton icon="back" label="Back" onPress={nav.close} />
        <Text style={label}>{of.toUpperCase()}</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 22, paddingTop: 12, paddingBottom: 32 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 20 }}>
          <Artwork uri={art} size={148} radiusPx={14} seed={isArtist ? track.artist : track.album} />
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 30, lineHeight: 34, letterSpacing: -1 }}>{isArtist ? track.artist : track.album}</Text>
            <Text style={{ marginTop: 8, fontSize: 12, color: c.muted }}>{isArtist ? "Artist" : track.artist}</Text>
            <Text style={{ marginTop: 5, fontSize: 12, color: c.muted }}>{tracks.length} {tracks.length === 1 ? "track" : "tracks"}</Text>
          </View>
        </View>
        <View style={{ alignItems: "flex-start", gap: 10, marginTop: 22, marginBottom: 18 }}>
          <Button title="Play all" icon="play" disabled={!tracks.length} onPress={() => void player.playQueue(tracks, 0)} />
          {offline && client && remote.length ? (missing.length
            ? <Button title={missing.length === remote.length ? "Download" : `Download ${missing.length} more`} variant="outlined" icon="download" onPress={() => void offline.downloadAll(missing, client)} />
            : <Button title="Remove downloads" variant="outlined" icon="download-done" onPress={() => void Promise.all(remote.map((t) => offline.remove(t.id)))} />) : null}
        </View>
        {isArtist ? <Text style={[label, { marginBottom: 10 }]}>DISCOGRAPHY</Text> : null}
        {tracks.map((t, i) => (
          <React.Fragment key={t.id}>
            {isArtist && (i === 0 || !same(t.album, tracks[i - 1]!.album)) ? <Text style={{ marginTop: i ? 14 : 0, paddingVertical: 5, fontFamily: fonts.bold, fontSize: 14 }}>{t.album}</Text> : null}
            <Track track={t} queue={tracks} index={i} />
          </React.Fragment>
        ))}
        {!tracks.length ? <Text variant="muted" style={{ paddingVertical: 30 }}>No tracks found in this collection.</Text> : null}
      </ScrollView>
    </View>
  );
}
