import React from "react";
import { FlatList, Pressable, ScrollView, View } from "react-native";
import { Artwork, Icon, IconButton, SectionTitle, Text, TrackRow, fonts, layout, useTheme } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";
import { useApp, useOffline, usePlayer, usePlayerState } from "../runtime";
import { useArtwork } from "../hooks";
import { useNav } from "../nav";

export const PAGE = { paddingHorizontal: layout.pagePadding, paddingTop: 28, paddingBottom: 30 } as const;
const centered = { width: "100%", maxWidth: layout.contentMaxWidth, alignSelf: "center" } as const;

export function Page({ children }: { children: React.ReactNode }) {
  return <ScrollView contentContainerStyle={[PAGE, centered]} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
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
export function Track({ track, queue, index, extra }: { track: MusicTrack; queue: MusicTrack[]; index: number; extra?: React.ReactNode }) {
  const player = usePlayer(); const nav = useNav();
  const art = useArtwork(track, 128);
  const { track: playing } = usePlayerState();
  const { c } = useTheme();
  const menu = () => nav.open({ kind: "menu", track });
  return (
    <TrackRow title={track.title} artist={track.artist} album={track.album} artwork={art} index={index} duration={track.duration} active={playing?.id === track.id}
      onPress={() => void player.playQueue(queue, index)} onLongPress={menu}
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
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${sub}`} onPress={onPress} onLongPress={onLongPress} style={{ width: size }}>
      <Artwork uri={art} size={size} seed={track.album} />
      <Text numberOfLines={1} style={{ marginTop: 9, fontFamily: fonts.bold, fontSize: 12 }}>{title}</Text>
      <Text numberOfLines={1} style={{ marginTop: 3, fontSize: 10, color: c.muted }}>{sub}</Text>
    </Pressable>
  );
}

export function Row({ children }: { children: React.ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>{children}</ScrollView>;
}

/** Flutter `_recommendationShelf`: titled horizontal row of tracks with "Play mix". */
export function Shelf({ title, tracks, subtitle }: { title: string; tracks: MusicTrack[]; subtitle?: string }) {
  const player = usePlayer(); const nav = useNav(); const { c } = useTheme();
  const dismissed = useApp((s) => s.dismissedTracks);
  const picks = tracks.filter((t) => !dismissed.includes(t.id)).slice(0, 8);
  if (!picks.length) return null;
  return (
    <View style={{ marginBottom: 10 }}>
      <SectionTitle title={title} action="Play mix" onAction={() => void player.playQueue(picks, 0)} />
      {subtitle ? <Text style={{ marginTop: -8, marginBottom: 13, fontSize: 11, color: c.muted }}>{subtitle}</Text> : null}
      <Row>{picks.map((t, i) => <CoverCard key={t.id} track={t} title={t.title} sub={t.artist} size={136} onPress={() => void player.playQueue(picks, i)} onLongPress={() => nav.open({ kind: "menu", track: t })} />)}</Row>
    </View>
  );
}

/** Virtualised track list (library can be tens of thousands of tracks). */
export function TrackList({ tracks, header, empty }: { tracks: MusicTrack[]; header?: React.ReactElement; empty?: React.ReactElement }) {
  return (
    <FlatList data={tracks} renderItem={({ item, index }) => <Track track={item} queue={tracks} index={index} />} keyExtractor={(t) => t.id}
      ListHeaderComponent={header} ListEmptyComponent={empty} contentContainerStyle={[PAGE, centered]} initialNumToRender={20} windowSize={9} maxToRenderPerBatch={20} keyboardShouldPersistTaps="handled" />
  );
}
