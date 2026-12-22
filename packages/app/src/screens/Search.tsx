import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Button, EmptyState, Field, IconButton, Text, fonts, usePressStyle, useTheme, type TextInputHandle } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";
import { useApp, useAppActions } from "../runtime";
import { filterTracks, searchGroups } from "../library";
import { useNav } from "../nav";
import { ArtistImage, CoverCard, PageTitle, Shelf, TrackList } from "./common";

/** Server search3 with a 300ms debounce; falls back to filtering the cached library when offline or on error. */
export function Search() {
  const { c } = useTheme(); const { focusSearch, open } = useNav();
  const client = useApp((s) => s.client)();
  const libraryTracks = useApp((s) => s.libraryTracks); const offlineMode = useApp((s) => s.offlineMode); const showLocal = useApp((s) => s.showLocal); const lib = useApp((s) => s.library); const loc = useApp((s) => s.localTracks);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<MusicTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<TextInputHandle>(null);
  const searches = useApp((s) => s.searches); const actions = useAppActions();
  const remember = () => void actions.addSearch(q);
  useEffect(() => { if (focusSearch) input.current?.focus(); }, [focusSearch]);
  useEffect(() => {
    const query = q.trim();
    if (!query) { setResults([]); setNote(null); setSearching(false); return; }
    let cancelled = false;
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        if (!client || offlineMode || showLocal) throw new Error("offline");
        const r = await client.searchTracks(query, 100);
        if (!cancelled) { setResults(r); setNote(null); }
      } catch {
        if (!cancelled) { setResults(filterTracks(libraryTracks(), query)); setNote(showLocal || !client ? "Searching this device" : "Offline — searching downloaded library"); }
      }
      if (!cancelled) setSearching(false);
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q, client, libraryTracks, offlineMode, showLocal, lib, loc]);

  // Artists and albums come from the library on this device, so they appear as you type and work offline.
  const groups = useMemo(() => searchGroups(libraryTracks(), q), [q, libraryTracks, lib, loc, showLocal, offlineMode]);
  const hasGroups = groups.artists.length + groups.albums.length > 0;
  const press = usePressStyle();

  return (
    <TrackList tracks={searching ? [] : results} onPlay={remember}
      header={<View style={{ gap: 22, marginBottom: 20 }}>
        <PageTitle>Search</PageTitle>
        <Field ref={input} label="Search your library" value={q} onChangeText={setQ} returnKeyType="search" onSubmitEditing={remember} placeholder="Search your library" clearButtonMode="while-editing" />
        {note ? <Text variant="caption">{note}</Text> : null}
        {groups.artists.length ? (
          <Shelf title="Artists">
            {groups.artists.map((a) => {
              const track = a.albums[0]!.tracks[0]!;
              return (
                <Pressable key={a.key} accessibilityRole="button" accessibilityLabel={`${a.artist}, artist`} onPress={() => { remember(); open({ kind: "collection", of: "artist", track }); }}
                  style={({ pressed }) => [{ width: 104, alignItems: "center" }, press(pressed)]}>
                  <ArtistImage track={track} size={104} />
                  <Text numberOfLines={2} style={{ marginTop: 9, fontFamily: fonts.bold, fontSize: 12, textAlign: "center" }}>{a.artist}</Text>
                </Pressable>
              );
            })}
          </Shelf>
        ) : null}
        {groups.albums.length ? (
          <Shelf title="Albums">
            {groups.albums.map((a) => (
              <CoverCard key={a.key} track={a.tracks[0]!} title={a.album} sub={a.artist} size={132}
                onPress={() => { remember(); open({ kind: "collection", of: "album", track: a.tracks[0]! }); }} />
            ))}
          </Shelf>
        ) : null}
        {hasGroups && results.length && !searching ? <Text accessibilityRole="header" style={{ marginTop: 30, fontFamily: fonts.bold, fontSize: 17 }}>Songs</Text> : null}
      </View>}
      empty={searching ? <ActivityIndicator color={c.lime} style={{ padding: 24 }} />
        : !q.trim() ? (searches.length ? <Recent searches={searches} onPick={(s) => { setQ(s); void actions.addSearch(s); }} />
          : <EmptyState title="Start typing to search" body={client ? "Search your Navidrome library." : "Search your imported local music."} />)
        : hasGroups ? <View /> : <EmptyState title="No results found" body="Try a different search." />} />
  );
}

function Recent({ searches, onPick }: { searches: string[]; onPick: (q: string) => void }) {
  const { c } = useTheme(); const actions = useAppActions();
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text accessibilityRole="header" style={{ flex: 1, fontFamily: fonts.bold, fontSize: 15 }}>Recent searches</Text>
        <Button title="Clear all" variant="text" onPress={() => void actions.clearSearches()} />
      </View>
      {searches.map((s) => (
        <View key={s} style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: c.border }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Search again for ${s}`} onPress={() => onPick(s)} style={{ flex: 1, paddingVertical: 13 }}>
            <Text numberOfLines={1} style={{ fontSize: 14 }}>{s}</Text>
          </Pressable>
          <IconButton icon="close" size={18} color={c.muted} label={`Remove ${s} from recent searches`} onPress={() => void actions.removeSearch(s)} />
        </View>
      ))}
    </View>
  );
}
