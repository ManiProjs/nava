import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Artwork, Button, IconButton, Text, fmtTime, fonts, layout, useTheme } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";
import { groupAlbums, inAlbumOrder, type AlbumGroup } from "../library";
import { useApp, useOffline, usePlayer, usePlayerState } from "../runtime";
import { useArtwork } from "../hooks";
import { dragRegion, useNav } from "../nav";
import { ArtistImage, CoverCard, DownloadBadge, Shelf, Track } from "./common";

const WIDE = 640;
const TOP = 5;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const minutes = (tracks: MusicTrack[]) => `${Math.max(1, Math.round(tracks.reduce((s, t) => s + t.duration, 0) / 60))} min`;

/** Album or artist page. */
export function Collection({ of, track }: { of: "album" | "artist"; track: MusicTrack }) {
  const nav = useNav();
  const libraryTracks = useApp((s) => s.libraryTracks); const server = useApp((s) => s.library); const local = useApp((s) => s.localTracks);
  const byArtist = useMemo(() => libraryTracks().filter((t) => same(t.artist, track.artist)), [libraryTracks, server, local, track.artist]);
  const [width, setWidth] = useState(0);
  return (
    <View style={{ flex: 1 }}>
      <View {...dragRegion} style={{ flexDirection: "row", paddingRight: 12, paddingLeft: nav.titleInset || 12, paddingTop: 6 }}>
        <IconButton icon="back" label="Back" onPress={nav.close} />
      </View>
      {/* Keyed so that going from an album to its artist starts at the top. */}
      <ScrollView key={`${of}:${track.artist}:${of === "album" ? track.album : ""}`} contentContainerStyle={{ padding: 22, paddingTop: 8, paddingBottom: 40 }}>
        <View style={{ width: "100%", maxWidth: layout.contentMaxWidth, alignSelf: "center" }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {!width ? null : of === "artist" ? <Artist track={track} tracks={byArtist} width={width} /> : <Album track={track} byArtist={byArtist} width={width} />}
        </View>
      </ScrollView>
    </View>
  );
}

/** Portrait or cover beside the name on wide screens, above it on phones. */
function Header({ art, title, children, tracks, width }: { art: React.ReactNode; title: string; children: React.ReactNode; tracks: MusicTrack[]; width: number }) {
  const player = usePlayer(); const offline = useOffline(); const client = useApp((s) => s.client)();
  const wide = width >= WIDE;
  const remote = tracks.filter((t) => !t.id.startsWith("local:"));
  const missing = offline ? remote.filter((t) => !offline.has(t.id)) : [];
  const shuffle = () => { player.setShuffle(true); void player.playQueue(tracks, Math.floor(Math.random() * tracks.length)); };
  const play = () => { player.setShuffle(false); void player.playQueue(tracks, 0); };
  const { track: playing } = usePlayerState();
  return (
    <View style={{ flexDirection: wide ? "row" : "column", alignItems: wide ? "flex-end" : "center", gap: wide ? 30 : 20 }}>
      {art}
      <View style={{ flex: wide ? 1 : undefined, alignSelf: wide ? "flex-end" : "stretch", alignItems: wide ? "flex-start" : "center", gap: 10 }}>
        <Text accessibilityRole="header" numberOfLines={3} style={{ textAlign: wide ? "left" : "center", fontFamily: fonts.display, fontSize: wide ? 48 : 30, lineHeight: wide ? 54 : 36, letterSpacing: wide ? -1.6 : -1 }}>{title}</Text>
        {children}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: wide ? "flex-start" : "center", gap: 10, marginTop: 6 }}>
          <Button title="Play" icon="play" disabled={!tracks.length} onPress={play} />
          <Button title="Shuffle" variant="outlined" icon="shuffle" disabled={tracks.length < 2} onPress={shuffle} />
          {playing && tracks.length ? <>
            <Button title="Play next" variant="text" icon="next" onPress={() => player.playNextAll(tracks)} />
            <Button title="Add to queue" variant="text" icon="playlist" onPress={() => player.appendTracks(tracks)} />
          </> : null}
          {offline && client && remote.length ? (missing.length
            ? <Button title={missing.length === remote.length ? "Download" : `Download ${missing.length} more`} variant="text" icon="download" onPress={() => void offline.downloadAll(missing, client)} />
            : <Button title="Remove downloads" variant="text" icon="download-done" onPress={() => void Promise.all(remote.map((t) => offline.remove(t.id)))} />) : null}
        </View>
      </View>
    </View>
  );
}

function Facts({ children }: { children: string }) {
  const { c } = useTheme();
  return <Text style={{ fontSize: 13, color: c.muted, textAlign: "center" }}>{children}</Text>;
}

const Heading = ({ children }: { children: string }) => <Text accessibilityRole="header" style={{ fontFamily: fonts.bold, fontSize: 17, marginTop: 34, marginBottom: 10 }}>{children}</Text>;

function Artist({ track, tracks, width }: { track: MusicTrack; tracks: MusicTrack[]; width: number }) {
  const nav = useNav();
  const history = useApp((s) => s.history);
  const [all, setAll] = useState(false);
  const albums = useMemo(() => groupAlbums(tracks).map((g) => ({ ...g, tracks: inAlbumOrder(g.tracks) })), [tracks]);
  const songs = useMemo(() => albums.flatMap((g) => g.tracks), [albums]);
  const top = useMemo(() => {
    const plays = new Map<string, number>();
    for (const e of history) plays.set(e.id, (plays.get(e.id) ?? 0) + 1);
    return songs.filter((t) => plays.has(t.id)).sort((a, b) => plays.get(b.id)! - plays.get(a.id)!).slice(0, TOP);
  }, [songs, history]);
  const shown = all ? songs : top.length ? top : songs.slice(0, TOP);
  const gap = 16;
  const columns = Math.max(2, Math.floor((width + gap) / (170 + gap)));
  const size = Math.floor((width - gap * (columns - 1)) / columns);
  if (!tracks.length) return <Text variant="muted" style={{ paddingVertical: 30 }}>No songs by this artist here.</Text>;
  return (
    <>
      <Header title={track.artist} tracks={songs} width={width} art={<ArtistImage track={tracks[0]!} size={width >= WIDE ? 240 : Math.min(220, width * 0.62)} />}>
        <Facts>{`${count(albums.length, "album")}, ${count(songs.length, "song")}`}</Facts>
      </Header>
      <Heading>{all || !top.length ? "Songs" : "Your most played"}</Heading>
      {shown.map((t, i) => <Track key={t.id} track={t} queue={shown} index={i} />)}
      {songs.length > shown.length || all ? <View style={{ alignItems: "flex-start", marginTop: 6 }}><Button title={all ? "Show fewer" : `Show all ${songs.length} songs`} variant="text" onPress={() => setAll(!all)} /></View> : null}
      <Heading>Albums</Heading>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
        {albums.map((g) => <CoverCard key={g.key} track={g.tracks[0]!} title={g.album} sub={count(g.tracks.length, "song")} size={size} onPress={() => nav.open({ kind: "collection", of: "album", track: g.tracks[0]! })} />)}
      </View>
    </>
  );
}

function Album({ track, byArtist, width }: { track: MusicTrack; byArtist: MusicTrack[]; width: number }) {
  const { c } = useTheme(); const nav = useNav();
  const art = useArtwork(track, 640);
  const tracks = useMemo(() => inAlbumOrder(byArtist.filter((t) => same(t.album, track.album))), [byArtist, track.album]);
  const others: AlbumGroup[] = useMemo(() => groupAlbums(byArtist.filter((t) => !same(t.album, track.album))), [byArtist, track.album]);
  const discs = new Set(tracks.map((t) => t.disc || 1)).size > 1;
  const wide = width >= WIDE;
  const genre = tracks.find((t) => t.genre)?.genre;
  return (
    <>
      <Header title={track.album} tracks={tracks} width={width} art={<Artwork uri={art} size={wide ? 280 : Math.min(300, width * 0.76)} radiusPx={14} seed={track.album} />}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Artist: ${track.artist}`} onPress={() => nav.open({ kind: "collection", of: "artist", track })} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <ArtistImage track={track} size={34} />
          <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 16 }}>{track.artist}</Text>
        </Pressable>
        <Facts>{[count(tracks.length, "song"), minutes(tracks), genre].filter(Boolean).join(", ")}</Facts>
      </Header>
      <View style={{ marginTop: 28 }}>
        {tracks.map((t, i) => (
          <React.Fragment key={t.id}>
            {discs && (i === 0 || (t.disc || 1) !== (tracks[i - 1]!.disc || 1)) ? <Text style={{ marginTop: i ? 18 : 0, marginBottom: 6, fontFamily: fonts.bold, fontSize: 13, color: c.muted }}>Disc {t.disc || 1}</Text> : null}
            <Song track={t} queue={tracks} index={i} />
          </React.Fragment>
        ))}
        {!tracks.length ? <Text variant="muted" style={{ paddingVertical: 30 }}>No songs from this album here.</Text> : null}
      </View>
      {others.length ? (
        <Shelf title={`More from ${track.artist}`}>
          {others.map((g) => <CoverCard key={g.key} track={g.tracks[0]!} title={g.album} sub={count(g.tracks.length, "song")} size={128} onPress={() => nav.open({ kind: "collection", of: "album", track: g.tracks[0]! })} />)}
        </Shelf>
      ) : null}
    </>
  );
}

/** A song on its album: its number stands in for the cover, which is already at the top. */
function Song({ track, queue, index }: { track: MusicTrack; queue: MusicTrack[]; index: number }) {
  const { c } = useTheme(); const nav = useNav(); const player = usePlayer();
  const playing = usePlayerState().track?.id === track.id;
  const menu = () => nav.open({ kind: "menu", track });
  return (
    <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: c.border }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${track.title}, track ${track.track ?? index + 1}`} onPress={() => void player.playQueue(queue, index)} onLongPress={menu}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, backgroundColor: pressed || hovered ? c.surface : "transparent" })}>
        <Text style={{ width: 26, textAlign: "right", fontSize: 13, color: playing ? c.lime : c.muted, fontVariant: ["tabular-nums"] }}>{track.track ?? index + 1}</Text>
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: playing ? c.lime : c.text }}>{track.title}</Text>
        <Text style={{ fontSize: 12, color: c.muted, fontVariant: ["tabular-nums"] }}>{fmtTime(track.duration * 1000)}</Text>
      </Pressable>
      <DownloadBadge id={track.id} />
      <IconButton icon="more" size={20} color={c.muted} label={`More actions for ${track.title}`} onPress={menu} />
    </View>
  );
}
