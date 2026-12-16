import React, { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Button, EmptyState, Text, fonts, useTheme } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";
import { recommendTracks } from "@nava/recommendations";
import { discover, trackNote, type AlbumGroup } from "../library";
import { useApp, useAppActions, useFlowState, usePlayer, useServices } from "../runtime";
import { useNav } from "../nav";
import { ArtistImage, CoverCard, Page, PageTitle, Shelf, SongLine } from "./common";

const PICKS = 8;
const WIDE = 640;

/** Home is for finding what to play: picks with the reason each is there, then rows of songs, albums and artists worth a visit. */
export function Home() {
  const { c } = useTheme();
  const libraryTracks = useApp((s) => s.libraryTracks); const server = useApp((s) => s.library); const local = useApp((s) => s.localTracks);
  const showLocal = useApp((s) => s.showLocal); const offlineMode = useApp((s) => s.offlineMode);
  const library = useMemo(() => libraryTracks(), [libraryTracks, server, local, showLocal, offlineMode]);
  const loading = useApp((s) => s.libraryLoading); const signedIn = useApp((s) => !!s.credentials); const error = useApp((s) => s.connectionError);
  const refresh = useApp((s) => s.refreshLibrary);
  const [width, setWidth] = useState(0);

  if (!library.length) {
    if (loading) return <Page><View style={{ paddingVertical: 64, alignItems: "center", gap: 14 }}><ActivityIndicator color={c.lime} /><Text variant="muted">Loading your music…</Text></View></Page>;
    if (signedIn && !showLocal) return <Page><EmptyState title={error ? "Could not load your library" : "No tracks on your server"} body={error ?? "Your server connected but returned no tracks."} action={<Button title="Retry" onPress={() => void refresh()} />} /></Page>;
    return <Welcome />;
  }
  return (
    <Page>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width ? <><Picks library={library} wide={width >= WIDE} /><Discovery library={library} /></> : null}
      </View>
    </Page>
  );
}

function Picks({ library, wide }: { library: MusicTrack[]; wide: boolean }) {
  const player = usePlayer();
  const history = useApp((x) => x.history); const favorites = useApp((x) => x.favorites); const dismissed = useApp((x) => x.dismissedTracks);
  const excluded = useFlowState().excluded;
  const [round, setRound] = useState(0);
  // Picks hold still while you listen; they change when you ask for new ones or the library changes.
  const picks = useMemo(() => {
    const ranked = recommendTracks(library.filter((t) => !dismissed.includes(t.id) && !excluded.includes(t.id)), history, { favoriteIds: favorites, limit: PICKS * 5 });
    const from = ranked.length ? (round * PICKS) % ranked.length : 0;
    return [...ranked.slice(from), ...ranked.slice(0, from)].slice(0, PICKS);
  }, [library, dismissed, excluded, round, history.length === 0]);
  const notes = useMemo(() => picks.map((t) => trackNote(t, history, favorites)), [picks, history, favorites]);
  const telling = new Set(notes).size > 1; // the same fact on every row says nothing
  if (!picks.length) return null;

  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
        <Text accessibilityRole="header" style={{ flexGrow: 1, fontFamily: fonts.display, fontSize: wide ? 35 : 30, lineHeight: wide ? 42 : 36, letterSpacing: -1.2 }}>Picked for you</Text>
        <Button title="New picks" variant="text" icon="shuffle" onPress={() => setRound(round + 1)} />
        <Button title="Play all" icon="play" onPress={() => void player.playQueue(picks, 0)} />
      </View>
      {picks.map((t, i) => <SongLine key={t.id} label="Pick" track={t} note={telling ? notes[i]! : ""} wide={wide} onPress={() => void player.playQueue(picks, i)} />)}
    </View>
  );
}

function Discovery({ library }: { library: MusicTrack[] }) {
  const player = usePlayer(); const nav = useNav();
  const history = useApp((s) => s.history); const favorites = useApp((s) => s.favorites); const dismissed = useApp((s) => s.dismissedTracks);
  const excluded = useFlowState().excluded;
  const d = useMemo(() => discover(library.filter((t) => !dismissed.includes(t.id) && !excluded.includes(t.id)), history, favorites), [library, history, favorites, dismissed, excluded]);
  const songs = (title: string, list: MusicTrack[]) => list.length ? (
    <Shelf key={title} title={title}>{list.map((t, i) => <CoverCard key={t.id} track={t} title={t.title} sub={t.artist} size={128} onPress={() => void player.playQueue(list, i)} onLongPress={() => nav.open({ kind: "menu", track: t })} />)}</Shelf>
  ) : null;
  const albums = (title: string, groups: AlbumGroup[]) => groups.length ? (
    <Shelf title={title}>{groups.map((g) => <CoverCard key={g.key} track={g.tracks[0]!} title={g.album} sub={g.artist} size={128} onPress={() => nav.open({ kind: "collection", of: "album", track: g.tracks[0]! })} />)}</Shelf>
  ) : null;
  return (
    <>
      {songs("You play these around now", d.aroundNow)}
      {d.because.map((row) => songs(`More from ${row.artist}`, row.tracks))}
      {albums("From artists you play", d.fromArtists)}
      {songs("Favorites you haven’t played lately", d.favorites)}
      {songs("Not heard in a while", d.again)}
      {d.genres.map((g) => songs(`${g.genre} from your library`, g.tracks))}
      {d.newArtists.length ? <Shelf title="Artists to get to know">{d.newArtists.map((t) => (
        <Pressable key={t.artist} accessibilityRole="button" accessibilityLabel={t.artist} onPress={() => nav.open({ kind: "collection", of: "artist", track: t })} style={{ width: 128, alignItems: "center", gap: 9 }}>
          <ArtistImage track={t} size={128} />
          <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 12 }}>{t.artist}</Text>
        </Pressable>
      ))}</Shelf> : null}
      {albums(history.length ? "Never played" : "Albums to start with", d.unplayed)}
    </>
  );
}

function Welcome() {
  const nav = useNav(); const a = useAppActions(); const local = useServices().localMusic;
  return (
    <Page>
      <PageTitle>Add your music</PageTitle>
      <Text variant="muted" style={{ marginTop: 10, marginBottom: 22 }}>{local ? "Choose a folder on this device, or connect your Navidrome server." : "Connect your Navidrome server."}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {local ? <Button title="Choose a folder" onPress={async () => { await a.addLocalFolder(); await a.setGuest(true); await a.setShowLocal(true); }} /> : null}
        <Button title="Connect to Navidrome" variant={local ? "outlined" : "filled"} onPress={() => nav.go("library")} />
      </View>
    </Page>
  );
}
