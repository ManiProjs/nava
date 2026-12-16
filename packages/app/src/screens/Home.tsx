import React from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { ActionButton, Artwork, Card, Chip, EmptyState, Icon, IconButton, SectionTitle, StatTile, Text, fonts, useTheme, withAlpha } from "@nava/design-system";
import { greeting, mostPlayedAlbums, mostPlayedArtists } from "../library";
import { useApp, useAppActions, usePlayer, useServices } from "../runtime";
import { useNav } from "../nav";
import { usePicks } from "../picks";
import { CoverCard, Page, PageTitle, Row, Shelf, Track } from "./common";

export function Home() {
  const { c } = useTheme(); const nav = useNav(); const player = usePlayer();
  const { library, recent, recommended, different, fromArtists, favoriteTracks } = usePicks();
  const history = useApp((s) => s.history);
  const loading = useApp((s) => s.libraryLoading); const signedIn = useApp((s) => !!s.credentials); const error = useApp((s) => s.connectionError);
  const showLocal = useApp((s) => s.showLocal); const refresh = useApp((s) => s.refreshLibrary);
  const muted = { fontSize: 11, lineHeight: 18, color: c.muted } as const;

  if (!library.length) {
    if (loading) return <Page><View style={{ paddingVertical: 64, alignItems: "center", gap: 14 }}><ActivityIndicator color={c.lime} /><Text variant="muted">Loading your music…</Text></View></Page>;
    if (signedIn && !showLocal) {
      return <Page><EmptyState title={error ? "Could not load your library" : "No tracks found"} body={error ?? "Your server connected, but no tracks were returned."} action={<ActionButton label="Retry" onPress={() => void refresh()} />} /></Page>;
    }
    return <Welcome />;
  }

  const albums = mostPlayedAlbums(history, library, 8);
  const artists = mostPlayedArtists(history, library);
  return (
    <Page>
      <PageTitle size={42}>{greeting(new Date().getHours())}</PageTitle>
      <Pressable accessibilityRole="button" accessibilityLabel="Nava Flow" onPress={() => nav.open({ kind: "flow" })}
        style={{ marginTop: 18, flexDirection: "row", alignItems: "center", padding: 16, gap: 13, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
        <View style={{ width: 46, height: 46, borderRadius: 13, backgroundColor: withAlpha(c.lime, 0.12), alignItems: "center", justifyContent: "center" }}><Icon name="flow" size={25} color={c.lime} /></View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 15 }}>Nava Flow</Text>
          <Text style={muted}>A personal listening session that adapts to you.</Text>
        </View>
        <Icon name="arrow-forward" size={20} color={c.lime} />
      </Pressable>

      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 28, marginBottom: 14 }}>
        <Text accessibilityRole="header" style={{ flex: 1, fontFamily: fonts.display, fontSize: 25, letterSpacing: -0.7 }}>Listen now</Text>
        <IconButton variant="surface" icon="tune" label="Listening settings" onPress={() => nav.open({ kind: "settings" })} />
      </View>

      <SectionTitle title="Most played albums" action="See all" onAction={() => nav.go("library")} />
      {albums.length ? <View style={{ marginBottom: 16 }}><Row>{albums.map((a) => <CoverCard key={`${a.album}::${a.artist}`} track={a.track} title={a.album} sub={a.artist} size={148} onPress={() => void player.playQueue([a.track], 0)} />)}</Row></View> : null}

      <SectionTitle title="Recently played" />
      {recent.length
        ? <Row>{recent.slice(0, 8).map((t) => <CoverCard key={t.id} track={t} title={t.album} sub={t.artist} size={126} onPress={() => void player.playQueue([t], 0)} />)}</Row>
        : <Text style={muted}>Your recent listens will appear here.</Text>}
      <View style={{ height: 26 }} />

      <SectionTitle title="Your library at a glance" action="Browse" onAction={() => nav.go("library")} />
      <View style={{ flexDirection: "row", gap: 10, marginBottom: 28 }}>
        <StatTile value={library.length} label="TRACKS" />
        <StatTile value={new Set(library.map((t) => `${t.album}::${t.artist}`)).size} label="ALBUMS" />
        <StatTile value={new Set(library.map((t) => t.artist)).size} label="ARTISTS" />
      </View>

      <SectionTitle title="Your artist rotation" />
      {artists.length
        ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{artists.map((a) => <Chip key={a.artist} icon="flow" label={`${a.artist} · ${a.count} plays`} onPress={() => void player.playQueue(library.filter((t) => t.artist.toLowerCase() === a.artist.toLowerCase()), 0)} />)}</View>
        : <Text style={muted}>Your regular artists will appear after you listen for a while.</Text>}
      <View style={{ height: 20 }} />

      <Shelf title="Picked for you" tracks={recommended} subtitle={history.length ? "Ranked from your listening patterns and favorites." : "A discovery mix from your library. It gets smarter as you listen."} />
      <Shelf title="A little different" tracks={different} subtitle="Less-recently played tracks from artists you already enjoy." />
      <Shelf title="More from your favorite artists" tracks={fromArtists} />

      <View style={{ height: 20 }} />
      <SectionTitle title="Your favorites" />
      {favoriteTracks.length
        ? favoriteTracks.slice(0, 5).map((t, i) => <Track key={t.id} track={t} queue={favoriteTracks} index={i} />)
        : <Text style={muted}>Save tracks with the heart in the player to keep them here.</Text>}
    </Page>
  );
}

function Welcome() {
  const { c } = useTheme(); const nav = useNav();
  const a = useAppActions(); const local = useServices().localMusic;
  return (
    <Page>
      <PageTitle size={42}>{"Your soundtrack\nstarts here."}</PageTitle>
      <Text style={{ marginTop: 12, marginBottom: 26, fontSize: 13, lineHeight: 21, color: c.muted }}>Import music from your device, or connect a Navidrome server if you use one.</Text>
      <Card>
        <Artwork size={90} seed="Nava" />
        <Text style={{ marginTop: 18, fontFamily: fonts.display, fontSize: 21 }}>Your music lives here.</Text>
        <Text style={{ marginTop: 8, marginBottom: 18, fontSize: 13, lineHeight: 21, color: c.muted }}>Add music files or folders from your device. You can also connect Navidrome if you have a server.</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {local ? <ActionButton label="Add your music" onPress={async () => { await a.addLocalFolder(); await a.setGuest(true); await a.setShowLocal(true); }} /> : null}
          <ActionButton label="Connect to Navidrome" onPress={() => nav.go("library")} />
        </View>
      </Card>
    </Page>
  );
}
