import React from "react";
import { Animated, FlatList, Pressable, ScrollView, View } from "react-native";
import { Artwork, Icon, IconButton, Text, TrackRow, fonts, layout, useAppear, usePressStyle, useTheme } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";
import { useApp, useAppActions, useOffline, usePlayer, usePlayerState } from "../runtime";
import { useArtistPicture, useArtwork } from "../hooks";
import { useNav } from "../nav";

export const PAGE = { paddingHorizontal: layout.pagePadding, paddingTop: 28, paddingBottom: 30 } as const;
const centered = { width: "100%", maxWidth: layout.contentMaxWidth, alignSelf: "center" } as const;

export function Page({ children }: { children: React.ReactNode }) {
  return <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[PAGE, centered]} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
}

export function PageTitle({ children, sub, size = 35 }: { children: string; sub?: string; size?: number }) {
  const { c } = useTheme();
  return (
    <View>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: size, letterSpacing: size > 40 ? -2 : -1.5, lineHeight: size * 1.18 }}>{children}</Text>
      {sub ? <Text style={{ marginTop: 6, fontSize: 13, lineHeight: 21, color: c.muted }}>{sub}</Text> : null}
    </View>
  );
}

/** Download state glyph for a row: nothing until a download exists / is in progress. */
export function DownloadBadge({ id }: { id: string }) {
  const { c } = useTheme(); const o = useOffline();
  if (!o) return null;
  const st = o.statusOf(id);
  if (st === "none") return null;
  if (st === "downloaded") return <View accessibilityLabel="Downloaded" style={{ padding: 4 }}><Icon name="download-done" size={16} color={c.lime} /></View>;
  if (st === "failed") return <View accessibilityLabel="Download failed" style={{ padding: 4 }}><Icon name="download" size={16} color={c.danger} /></View>;
  const p = o.progressOf(id);
  return <Text variant="caption" accessibilityLabel="Downloading" style={{ color: c.lime, minWidth: 30, textAlign: "right" }}>{st === "queued" ? "…" : `${Math.round((p ?? 0) * 100)}%`}</Text>;
}

/** One track row wired to play / menu / artist / album. */
export function Track({ track, queue, index, extra, onPlay }: { track: MusicTrack; queue: MusicTrack[]; index: number; extra?: React.ReactNode; onPlay?: () => void }) {
  const player = usePlayer(); const nav = useNav();
  const art = useArtwork(track, 128);
  const { track: playing } = usePlayerState();
  const { c } = useTheme();
  const menu = () => nav.open({ kind: "menu", track });
  return (
    <TrackRow title={track.title} artist={track.artist} album={track.album} artwork={art} index={index} duration={track.duration} active={playing?.id === track.id}
      onPress={() => { onPlay?.(); void player.playQueue(queue, index); }} onLongPress={menu}
      onArtist={() => nav.open({ kind: "collection", of: "artist", track })} onAlbum={() => nav.open({ kind: "collection", of: "album", track })}
      trailing={<View style={{ flexDirection: "row", alignItems: "center" }}>
        <DownloadBadge id={track.id} />{extra}
        <IconButton icon="more" size={20} color={c.muted} label={`More actions for ${track.title}`} onPress={menu} />
      </View>} />
  );
}

/** A cover with two lines under it, as used by every horizontal shelf. */
export function CoverCard({ track, title, sub, size, onPress, onLongPress }: { track: MusicTrack; title: string; sub: string; size: number; onPress: () => void; onLongPress?: () => void }) {
  const art = useArtwork(track, size * 2);
  const { c } = useTheme(); const press = usePressStyle();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${sub}`} onPress={onPress} onLongPress={onLongPress} style={({ pressed }) => [{ width: size }, press(pressed)]}>
      <Artwork uri={art} size={size} seed={track.album} />
      <Text numberOfLines={1} style={{ marginTop: 9, fontFamily: fonts.bold, fontSize: 12 }}>{title}</Text>
      <Text numberOfLines={1} style={{ marginTop: 3, fontSize: 10, color: c.muted }}>{sub}</Text>
    </Pressable>
  );
}

export function Row({ children }: { children: React.ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>{children}</ScrollView>;
}

/** Virtualised track list (library can be tens of thousands of tracks). */
export function TrackList({ tracks, header, empty, onPlay }: { tracks: MusicTrack[]; header?: React.ReactElement; empty?: React.ReactElement; onPlay?: () => void }) {
  return (
    <FlatList data={tracks} renderItem={({ item, index }) => <Track track={item} queue={tracks} index={index} onPlay={onPlay} />} keyExtractor={(t) => t.id}
      contentInsetAdjustmentBehavior="automatic" ListHeaderComponent={header} ListEmptyComponent={empty} contentContainerStyle={[PAGE, centered]} initialNumToRender={20} windowSize={9} maxToRenderPerBatch={20} keyboardShouldPersistTaps="handled" />
  );
}

/** Favorite toggle with a small pop when it changes. */
export function Heart({ track }: { track: MusicTrack }) {
  const { c } = useTheme(); const actions = useAppActions();
  const fav = useApp((x) => x.favorites.has(track.id));
  const pop = useAppear(fav, { duration: 200, from: 0.8 });
  return (
    <Animated.View style={pop}>
      <IconButton size={24} icon={fav ? "heart-filled" : "heart"} color={fav ? c.lime : c.muted} label={fav ? "Remove from favorites" : "Add to favorites"} onPress={() => void actions.toggleFavorite(track.id)} />
    </Animated.View>
  );
}

/** A titled horizontal row of covers. */
export function Shelf({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 30, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 28 }}>
        <Text accessibilityRole="header" style={{ flex: 1, fontFamily: fonts.bold, fontSize: 17 }}>{title}</Text>
        {action}
      </View>
      <Row>{children}</Row>
    </View>
  );
}

/** A suggested song and why it is there, with an optional time it would start. */
export function SongLine({ track, note, wide, time, label, onPress }: { track: MusicTrack; note: string; wide: boolean; time?: number; label: string; onPress: () => void }) {
  const { c } = useTheme(); const nav = useNav(); const press = usePressStyle();
  const art = useArtwork(track, 112);
  const clock = time === undefined ? null : new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return (
    <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: c.border }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${track.title}, ${track.artist}. ${note}`} onPress={onPress} onLongPress={() => nav.open({ kind: "menu", track })}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 9, backgroundColor: pressed || hovered ? c.surface : "transparent" }, press(pressed)]}>
        {clock ? <Text style={{ width: wide ? 64 : 54, fontSize: 12, color: c.muted, fontVariant: ["tabular-nums"] }}>{clock}</Text> : null}
        <Artwork uri={art} size={48} seed={track.album} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 14 }}>{track.title}</Text>
          <Text numberOfLines={1} style={{ fontSize: 12, color: c.muted }}>{track.artist}</Text>
          {wide || !note ? null : <Text numberOfLines={1} style={{ fontSize: 11, color: c.muted }}>{note}</Text>}
        </View>
        {wide && note ? <Text numberOfLines={1} style={{ width: 260, fontSize: 12, color: c.muted }}>{note}</Text> : null}
      </Pressable>
      <Heart track={track} />
      <IconButton icon="more" size={20} color={c.muted} label={`More actions for ${track.title}`} onPress={() => nav.open({ kind: "menu", track })} />
    </View>
  );
}

/** A round portrait from Navidrome; one of the artist's covers until (or unless) there is a picture. */
export function ArtistImage({ track, size }: { track: MusicTrack; size: number }) {
  const picture = useArtistPicture(track.artist, Math.round(size * 2));
  const cover = useArtwork(track, size * 2);
  return <Artwork uri={picture ?? cover} size={size} radiusPx={size / 2} seed={track.artist} />;
}
