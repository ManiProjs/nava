import React, { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { ActionButton, Artwork, Button, Chip, EmptyState, IconButton, Select, Text, fonts, useTheme } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";
import { useApp, useAppActions, usePlayer, useServices } from "../runtime";
import { smartPlaylists, groupAlbums, groupArtists } from "../library";
import { useArtwork } from "../hooks";
import { useNav } from "../nav";
import { ArtistImage, CoverCard, Shelf, Page, PageTitle } from "./common";
import { Mosaic } from "./Playlists";
import { NameDialog } from "./dialogs";
import { LoginCard } from "./LoginCard";

type Mode = "albums" | "artists";

export function Library() {
  const { c } = useTheme(); const nav = useNav(); const a = useAppActions(); const svc = useServices();
  const libraryTracks = useApp((s) => s.libraryTracks); const server = useApp((s) => s.library); const local = useApp((s) => s.localTracks); const offlineMode = useApp((s) => s.offlineMode);
  const signedIn = useApp((s) => !!s.credentials); const adding = useApp((s) => s.addingAccount); const showLocal = useApp((s) => s.showLocal);
  const library = useMemo(() => libraryTracks(), [libraryTracks, server, local, showLocal, offlineMode]);
  const loading = useApp((s) => s.libraryLoading);
  const refresh = useApp((s) => s.refreshLibrary);
  const addFolder = async () => { await a.addLocalFolder(); await a.setShowLocal(true); };

  return (
    <Page>
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}><PageTitle>Library</PageTitle></View>
        {nav.compact ? <IconButton icon="settings" label="Open settings" onPress={() => nav.open({ kind: "settings" })} /> : null}
        {svc.localMusic ? <IconButton icon="folder" color={c.lime} label="Add a music folder" onPress={() => void addFolder()} /> : null}
        {signedIn ? <IconButton icon="logout" color={c.muted} label="Disconnect server" onPress={() => void a.signOut()} /> : null}
      </View>
      {svc.localMusic || local.length ? <Chip style={{ marginTop: 12 }} tint={c.lime} icon={showLocal ? "server" : "folder"} label={`Switch to ${showLocal ? "Navidrome" : "local music"}`} onPress={() => void a.setShowLocal(!showLocal)} /> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16, marginBottom: 18 }}>
        <Chip icon="stats" label="Listening stats" onPress={() => nav.go("stats")} />
      </View>

      {showLocal && !library.length ? <EmptyState title="No local music yet" body="Import audio files or choose a folder. Your Navidrome library stays separate." action={svc.localMusic ? <ActionButton label="Add music" onPress={() => void addFolder()} /> : undefined} />
        : !showLocal && (!signedIn || adding) ? <LoginCard />
        : loading && !library.length ? <ActivityIndicator color={c.lime} style={{ padding: 24 }} />
        : !library.length ? <EmptyState title="No Navidrome tracks" body="Refresh your server library or switch to local music." action={<ActionButton label="Refresh library" onPress={() => void refresh()} />} />
        : <>
            <Collections library={library} />
            <Text accessibilityRole="header" style={{ fontFamily: fonts.bold, fontSize: 17, marginTop: 30, marginBottom: 12 }}>Your music</Text>
            <Browse tracks={library} />
            {!showLocal && signedIn ? <View style={{ marginTop: 20 }}><ActionButton label="Refresh library" onPress={() => void refresh()} /></View> : null}
          </>}
    </Page>
  );
}

const STEP = 60;
/** Every album / artist, so the whole collection stays reachable below the shelves. */
function Browse({ tracks }: { tracks: MusicTrack[] }) {
  const nav = useNav();
  const [mode, setMode] = useState<Mode>("albums");
  const [limit, setLimit] = useState(STEP);
  const rows = useMemo(() => mode === "albums"
    ? groupAlbums(tracks).map((g) => ({ key: g.key, title: g.album, sub: `${g.artist} · ${g.tracks.length} tracks`, track: g.tracks[0]! }))
    : groupArtists(tracks).map((g) => ({ key: g.key, title: g.artist, sub: `${g.albums.length} albums · ${g.trackCount} tracks`, track: g.albums[0]!.tracks[0]! })), [tracks, mode]);
  return (
    <View>
      <Select label="Browse by" value={mode} options={[{ value: "albums", label: "Albums" }, { value: "artists", label: "Artists" }]} onChange={(m) => { setMode(m); setLimit(STEP); }} />
      <View style={{ marginTop: 8 }}>
        {rows.slice(0, limit).map((r) => <GroupRow key={r.key} title={r.title} sub={r.sub} track={r.track} round={mode === "artists"} onPress={() => nav.open({ kind: "collection", of: mode === "albums" ? "album" : "artist", track: r.track })} />)}
      </View>
      {rows.length > limit ? <ActionButton label={`Show more (${rows.length - limit})`} onPress={() => setLimit(limit + STEP)} /> : null}
    </View>
  );
}

/** Playlists, liked songs and what was played lately. */
function Collections({ library }: { library: MusicTrack[] }) {
  const nav = useNav(); const player = usePlayer(); const actions = useAppActions(); const { c } = useTheme();
  const playlists = useApp((s) => s.playlists); const history = useApp((s) => s.history); const favorites = useApp((s) => s.favorites);
  const index = useApp((s) => s.trackIndex); const server = useApp((s) => s.library); const local = useApp((s) => s.localTracks);
  const byId = useMemo(() => index(), [index, server, local]);
  const { liked, recent } = useMemo(() => {
    const here = new Map(library.map((t) => [t.id, t]));
    return {
      liked: [...favorites].reverse().flatMap((id) => here.get(id) ?? []).slice(0, 12),
      recent: [...new Set([...history].reverse().map((e) => e.id))].flatMap((id) => here.get(id) ?? []).slice(0, 12),
    };
  }, [library, history, favorites]);
  const smart = useMemo(() => smartPlaylists(history, library, favorites), [history, library, favorites]);
  const [creating, setCreating] = useState(false);
  const nameTaken = (n: string) => (Object.keys(playlists).some((p) => p.toLowerCase() === n.toLowerCase()) ? "A playlist with that name already exists." : null);
  const tile = (key: string, title: string, sub: string, tracks: MusicTrack[], onPress: () => void) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${title}, ${sub}`} onPress={onPress} style={{ width: 128 }}>
      <Mosaic tracks={tracks} size={128} />
      <Text numberOfLines={1} style={{ marginTop: 9, fontFamily: fonts.bold, fontSize: 12 }}>{title}</Text>
      <Text numberOfLines={1} style={{ marginTop: 3, fontSize: 10, color: c.muted }}>{sub}</Text>
    </Pressable>
  );
  const songs = (list: MusicTrack[]) => list.map((t, i) => <CoverCard key={t.id} track={t} title={t.title} sub={t.artist} size={112} onPress={() => void player.playQueue(list, i)} onLongPress={() => nav.open({ kind: "menu", track: t })} />);
  return (
    <>
      <Shelf title="Playlists" action={<Button title="New playlist" variant="text" icon="add" onPress={() => setCreating(true)} />}>
        {Object.entries(playlists).map(([name, ids]) => tile(`own-${name}`, name, `${ids.length} ${ids.length === 1 ? "track" : "tracks"}`, ids.flatMap((id) => byId.get(id) ?? []), () => nav.open({ kind: "playlist", name })))}
        {smart.map((p) => tile(p.id, p.title, `${p.tracks.length} ${p.tracks.length === 1 ? "track" : "tracks"}, plays now`, p.tracks, () => void player.playQueue(p.tracks, 0)))}
      </Shelf>
      {liked.length ? <Shelf title="Liked songs" action={<Button title="See all" variant="text" onPress={() => nav.go("favorites")} />}>{songs(liked)}</Shelf> : null}
      {recent.length ? <Shelf title="Recently played">{songs(recent)}</Shelf> : null}
      {creating ? <NameDialog title="New playlist" action="Create" validate={nameTaken} onSubmit={(n) => { void actions.savePlaylist(n, []); nav.open({ kind: "playlist", name: n }); }} onClose={() => setCreating(false)} /> : null}
    </>
  );
}

function GroupRow({ title, sub, track, round, onPress }: { title: string; sub: string; track: MusicTrack; round: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const art = useArtwork(track, 128);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${sub}`} onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
      {round ? <ArtistImage track={track} size={46} /> : <Artwork uri={art} size={46} seed={title} />}
      <View style={{ flex: 1, gap: 4 }}><Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13 }}>{title}</Text><Text numberOfLines={1} style={{ fontSize: 11, color: c.muted }}>{sub}</Text></View>
    </Pressable>
  );
}
