import React, { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { ActionButton, Artwork, Chip, EmptyState, IconButton, SectionTitle, Select, Text, fonts, useTheme } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";
import { useApp, useAppActions, useServices } from "../runtime";
import { groupAlbums, groupArtists } from "../library";
import { useArtwork } from "../hooks";
import { useNav } from "../nav";
import { usePicks } from "../picks";
import { Page, PageTitle, Shelf } from "./common";
import { LoginCard } from "./LoginCard";

type Mode = "albums" | "artists";

export function Library() {
  const { c } = useTheme(); const nav = useNav(); const a = useAppActions(); const svc = useServices();
  const { library, recent, recommended, different, fromArtists } = usePicks();
  const signedIn = useApp((s) => !!s.credentials); const showLocal = useApp((s) => s.showLocal);
  const localCount = useApp((s) => s.localTracks.length); const loading = useApp((s) => s.libraryLoading);
  const refresh = useApp((s) => s.refreshLibrary);
  const addFolder = async () => { await a.addLocalFolder(); await a.setShowLocal(true); };

  return (
    <Page>
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}><PageTitle sub={showLocal ? "Music files imported from this device." : "Music streamed from your Navidrome server."}>Your library</PageTitle></View>
        {svc.localMusic ? <IconButton icon="folder" color={c.lime} label="Add a music folder" onPress={() => void addFolder()} /> : null}
        {signedIn ? <IconButton icon="logout" color={c.muted} label="Disconnect server" onPress={() => void a.signOut()} /> : null}
      </View>
      {svc.localMusic || localCount ? <Chip style={{ marginTop: 12 }} tint={c.lime} icon={showLocal ? "server" : "folder"} label={`Switch to ${showLocal ? "Navidrome" : "local music"}`} onPress={() => void a.setShowLocal(!showLocal)} /> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16, marginBottom: 18 }}>
        <Chip icon="heart-filled" tint={c.lime} label="Liked songs" onPress={() => nav.go("favorites")} />
        <Chip icon="stats" label="Listening stats" onPress={() => nav.go("stats")} />
      </View>

      {showLocal && !library.length ? <EmptyState title="No local music yet" body="Import audio files or choose a folder. Your Navidrome library stays separate." action={svc.localMusic ? <ActionButton label="Add music" onPress={() => void addFolder()} /> : undefined} />
        : !showLocal && !signedIn ? <LoginCard />
        : loading && !library.length ? <ActivityIndicator color={c.lime} style={{ padding: 24 }} />
        : !library.length ? <EmptyState title="No Navidrome tracks" body="Refresh your server library or switch to local music." action={<ActionButton label="Refresh library" onPress={() => void refresh()} />} />
        : <>
            <Shelf title="Recently played" tracks={recent} />
            <Shelf title="Picked for you" tracks={recommended} subtitle="A mix shaped by your listening and favorites." />
            <Shelf title="A little different" tracks={different} />
            <Shelf title="More from your favorite artists" tracks={fromArtists} />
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
    <View style={{ marginTop: 14 }}>
      <SectionTitle title="Browse your library" />
      <Select label="Browse by" value={mode} options={[{ value: "albums", label: "Albums" }, { value: "artists", label: "Artists" }]} onChange={(m) => { setMode(m); setLimit(STEP); }} />
      <View style={{ marginTop: 8 }}>
        {rows.slice(0, limit).map((r) => <GroupRow key={r.key} title={r.title} sub={r.sub} track={r.track} onPress={() => nav.open({ kind: "collection", of: mode === "albums" ? "album" : "artist", track: r.track })} />)}
      </View>
      {rows.length > limit ? <ActionButton label={`Show more (${rows.length - limit})`} onPress={() => setLimit(limit + STEP)} /> : null}
    </View>
  );
}

function GroupRow({ title, sub, track, onPress }: { title: string; sub: string; track: MusicTrack; onPress: () => void }) {
  const { c } = useTheme();
  const art = useArtwork(track, 128);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${sub}`} onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
      <Artwork uri={art} size={46} seed={title} />
      <View style={{ flex: 1, gap: 4 }}><Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13 }}>{title}</Text><Text numberOfLines={1} style={{ fontSize: 11, color: c.muted }}>{sub}</Text></View>
    </Pressable>
  );
}
