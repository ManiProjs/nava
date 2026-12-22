import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Artwork, Button, Chip, EmptyState, Field, IconButton, Text, fonts, fmtTime, useTheme } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";
import { isLocalId } from "@nava/core";
import { filterTracks, smartPlaylists } from "../library";
import { useApp, useAppActions, useOffline, usePlayer, usePlayerState } from "../runtime";
import { useArtwork } from "../hooks";
import { dragRegion, useNav } from "../nav";
import { Page, PageTitle, Track } from "./common";
import { NameDialog, useConfirm } from "./dialogs";

export function Playlists() {
  const { c } = useTheme(); const player = usePlayer(); const actions = useAppActions();
  const playlists = useApp((s) => s.playlists); const history = useApp((s) => s.history); const favorites = useApp((s) => s.favorites);
  const libraryTracks = useApp((s) => s.libraryTracks); const index = useApp((s) => s.trackIndex);
  const lib = useApp((s) => s.library); const loc = useApp((s) => s.localTracks); const showLocal = useApp((s) => s.showLocal);
  const library = useMemo(() => libraryTracks(), [libraryTracks, lib, loc, showLocal]);
  const byId = useMemo(() => index(), [index, lib, loc]);
  const smart = useMemo(() => smartPlaylists(history, library, favorites), [history, library, favorites]);
  const [creating, setCreating] = useState(false);
  const nameTaken = (n: string) => (Object.keys(playlists).some((p) => p.toLowerCase() === n.toLowerCase()) ? "A playlist with that name already exists." : null);

  return (
    <Page>
      <PageTitle>Playlists</PageTitle>
      <View style={{ height: 22 }} />
      {smart.length ? (
        <View style={{ marginBottom: 16 }}>
          <Text style={{ marginBottom: 6, fontFamily: fonts.bold, fontSize: 15 }}>From your listening</Text>
          {smart.map((p) => {
            const play = () => void player.playQueue(p.tracks, 0);
            return (
              <View key={p.id} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.border }}>
                <Pressable accessibilityRole="button" accessibilityLabel={p.title} onPress={play} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Mosaic tracks={p.tracks} size={48} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 13 }}>{p.title}</Text>
                    <Text numberOfLines={1} style={{ fontSize: 10, color: c.muted }}>{p.description} · {p.tracks.length} {p.tracks.length === 1 ? "track" : "tracks"}</Text>
                  </View>
                </Pressable>
                <IconButton icon="play" color={c.muted} label={`Play ${p.title}`} onPress={play} />
              </View>
            );
          })}
        </View>
      ) : null}
      <Chip icon="add" tint={c.lime} label="Create playlist" onPress={() => setCreating(true)} />
      <View style={{ height: 18 }} />
      {!Object.keys(playlists).length
        ? <EmptyState title="No playlists of your own yet" />
        : Object.entries(playlists).map(([name, ids]) => <PlaylistCard key={name} name={name} ids={ids} byId={byId} nameTaken={nameTaken} />)}
      {creating ? <NameDialog title="New playlist" action="Create" validate={nameTaken} onSubmit={(n) => void actions.savePlaylist(n, [])} onClose={() => setCreating(false)} /> : null}
    </Page>
  );
}

const PREVIEW = 20;
function PlaylistCard({ name, ids, byId, nameTaken }: { name: string; ids: string[]; byId: Map<string, MusicTrack>; nameTaken: (n: string) => string | null }) {
  const { c } = useTheme(); const player = usePlayer(); const actions = useAppActions(); const nav = useNav(); const { track: playing } = usePlayerState();
  const offline = useOffline(); const client = useApp((s) => s.client)();
  const [renaming, setRenaming] = useState(false); const [expanded, setExpanded] = useState(false);
  const confirm = useConfirm();
  const tracks = ids.flatMap((id) => byId.get(id) ?? []);
  const missing = ids.length - tracks.length;
  const remote = tracks.filter((t) => !isLocalId(t.id)); const have = remote.filter((t) => offline?.has(t.id)).length;
  const move = (from: number, to: number) => {
    const next = tracks.map((t) => t.id);
    next.splice(to, 0, ...next.splice(from, 1));
    void actions.savePlaylist(name, [...next, ...ids.filter((id) => !byId.has(id))]);
  };
  return (
    <View style={{ paddingVertical: 14, borderTopWidth: 1, borderTopColor: c.border }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", rowGap: 4 }}>
        <Mosaic tracks={tracks} size={52} />
        <Text numberOfLines={1} style={{ flex: 1, minWidth: 120, marginLeft: 12, fontFamily: fonts.bold, fontSize: 15 }}>{name}</Text>
        <View style={{ flexDirection: "row", marginLeft: "auto" }}>
        <IconButton icon="edit" label="Rename playlist" onPress={() => setRenaming(true)} />
        <IconButton icon="play" label="Play playlist" disabled={!tracks.length} onPress={() => void player.playQueue(tracks, 0)} />
        <IconButton icon="shuffle" label="Shuffle playlist" disabled={tracks.length < 2} onPress={() => { player.setShuffle(true); void player.playQueue(tracks, Math.floor(Math.random() * tracks.length)); }} />
        {playing && tracks.length ? <IconButton icon="queue" label="Add playlist to queue" onPress={() => player.appendTracks(tracks)} /> : null}
        {offline && client && remote.length ? (have === remote.length
          ? <IconButton icon="download-done" label="Remove downloads" active onPress={() => void Promise.all(remote.map((t) => offline.remove(t.id)))} />
          : <IconButton icon="download" label={`Download ${remote.length - have} tracks`} onPress={() => void offline.downloadAll(remote.filter((t) => !offline.has(t.id)), client)} />) : null}
        <IconButton icon="copy" label="Duplicate playlist" onPress={() => void actions.duplicatePlaylist(name)} />
        <IconButton icon="close" color={c.muted} label="Delete playlist" onPress={() => confirm.ask("Delete playlist?", `“${name}” will be removed. Your music files will not be affected.`, "Delete", () => void actions.deletePlaylist(name))} />
        </View>
      </View>
      <Text style={{ marginTop: 6, marginBottom: 8, fontSize: 11, color: c.muted }}>{tracks.length} {tracks.length === 1 ? "track" : "tracks"} · {fmtTime(tracks.reduce((s, t) => s + t.duration, 0) * 1000)}{missing > 0 ? ` · ${missing} unavailable` : ""}</Text>
      {(expanded ? tracks : tracks.slice(0, PREVIEW)).map((t, i) => (
        <Track key={t.id} track={t} queue={tracks} index={i} extra={<>
          <IconButton icon="up" size={16} box={28} color={c.muted} label={`Move ${t.title} up`} disabled={i === 0} onPress={() => move(i, i - 1)} />
          <IconButton icon="down" size={16} box={28} color={c.muted} label={`Move ${t.title} down`} disabled={i === tracks.length - 1} onPress={() => move(i, i + 1)} />
          <IconButton icon="minus" size={20} box={32} color={c.muted} label={`Remove ${t.title} from playlist`} onPress={() => void actions.savePlaylist(name, ids.filter((id) => id !== t.id))} />
        </>} />
      ))}
      <View style={{ alignItems: "flex-start", marginTop: 8 }}>
        {tracks.length > PREVIEW ? <Button title={expanded ? "Show fewer tracks" : `Show all ${tracks.length} tracks`} variant="text" onPress={() => setExpanded(!expanded)} /> : null}
        <Button title="Add tracks" variant="text" icon="add" onPress={() => nav.open({ kind: "add-tracks", playlist: name })} />
      </View>
      {renaming ? <NameDialog title="Rename playlist" initial={name} action="Save" validate={(n) => (n === name ? null : nameTaken(n))} onSubmit={(n) => { if (n !== name) void actions.renamePlaylist(name, n); }} onClose={() => setRenaming(false)} /> : null}
      {confirm.dialog}
    </View>
  );
}

export function Mosaic({ tracks, size }: { tracks: MusicTrack[]; size: number }) {
  return (
    <View style={{ width: size, height: size, flexDirection: "row", flexWrap: "wrap", borderRadius: 8, overflow: "hidden" }}>
      {[0, 1, 2, 3].map((i) => <MosaicCell key={i} track={tracks[i]} size={size / 2} seed={tracks[i]?.album ?? `playlist-${i}`} />)}
    </View>
  );
}
function MosaicCell({ track, size, seed }: { track?: MusicTrack; size: number; seed: string }) {
  const art = useArtwork(track, 64);
  return <Artwork uri={art} size={size} radiusPx={0} seed={seed} />;
}

/** Search the library and add tracks to a playlist (sheet). */
export function AddTracks({ playlist }: { playlist: string }) {
  const nav = useNav(); const { c } = useTheme();
  const tracks = useApp((s) => s.libraryTracks)(); const ids = useApp((s) => s.playlists[playlist]);
  const actions = useAppActions();
  const [q, setQ] = useState("");
  const results = useMemo(() => (q.trim() ? filterTracks(tracks, q, 40) : tracks.slice(0, 40)), [tracks, q]);
  const inList = new Set(ids ?? []);
  return (
    <ScrollView contentContainerStyle={{ padding: 18, gap: 10 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text variant="display" numberOfLines={1} style={{ flex: 1 }}>Add to {playlist}</Text>
        <IconButton icon="close" color={c.muted} label="Close add tracks" onPress={nav.close} />
      </View>
      <Field label="Search songs" value={q} onChangeText={setQ} placeholder="Songs, artists, albums" />
      {results.map((t) => (
        <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1 }}><Text variant="medium" numberOfLines={1}>{t.title}</Text><Text variant="caption" numberOfLines={1}>{t.artist}</Text></View>
          <IconButton icon={inList.has(t.id) ? "check" : "add"} label={inList.has(t.id) ? `${t.title} is in the playlist` : `Add ${t.title}`} active={inList.has(t.id)} disabled={inList.has(t.id)} onPress={() => void actions.addToPlaylist(playlist, [t.id])} />
        </View>
      ))}
      {!results.length ? <EmptyState title="No matches" /> : null}
    </ScrollView>
  );
}

/** One playlist on its own page, opened from Library. */
export function PlaylistPage({ name }: { name: string }) {
  const nav = useNav();
  const ids = useApp((s) => s.playlists[name]); const index = useApp((s) => s.trackIndex);
  const lib = useApp((s) => s.library); const loc = useApp((s) => s.localTracks); const playlists = useApp((s) => s.playlists);
  const byId = useMemo(() => index(), [index, lib, loc]);
  // Renamed here: follow it. Deleted: nothing left to show.
  const [known, setKnown] = useState(ids);
  useEffect(() => {
    if (ids) { setKnown(ids); return; }
    const renamed = Object.keys(playlists).find((n) => playlists[n] === known);
    if (renamed) nav.open({ kind: "playlist", name: renamed }); else nav.close();
  }, [ids, playlists]);
  if (!ids) return null;
  return (
    <View style={{ flex: 1 }}>
      <View {...dragRegion} style={{ flexDirection: "row", paddingRight: 12, paddingLeft: nav.titleInset || 12, paddingTop: 6 }}>
        <IconButton icon="back" label="Back" onPress={nav.close} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 22, paddingTop: 12, paddingBottom: 32 }}>
        <PlaylistCard name={name} ids={ids} byId={byId} nameTaken={(n) => (Object.keys(playlists).some((p) => p.toLowerCase() === n.toLowerCase()) ? "A playlist with that name already exists." : null)} />
      </ScrollView>
    </View>
  );
}
