import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { EmptyState, Field, Text, useTheme, type TextInputHandle } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";
import { useApp } from "../runtime";
import { filterTracks } from "../library";
import { useNav } from "../nav";
import { PageTitle, TrackList } from "./common";

/** Server search3 with a 300ms debounce; falls back to filtering the cached library when offline or on error. */
export function Search() {
  const { c } = useTheme(); const { focusSearch } = useNav();
  const client = useApp((s) => s.client)();
  const libraryTracks = useApp((s) => s.libraryTracks); const offlineMode = useApp((s) => s.offlineMode); const showLocal = useApp((s) => s.showLocal); const lib = useApp((s) => s.library); const loc = useApp((s) => s.localTracks);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<MusicTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<TextInputHandle>(null);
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

  return (
    <TrackList tracks={searching ? [] : results}
      header={<View style={{ gap: 22, marginBottom: 20 }}>
        <PageTitle sub="Search your tracks, artists, and albums.">Find your music</PageTitle>
        <Field ref={input} label="Search your library" value={q} onChangeText={setQ} returnKeyType="search" placeholder="Search your library" clearButtonMode="while-editing" />
        {note ? <Text variant="caption">{note}</Text> : null}
      </View>}
      empty={searching ? <ActivityIndicator color={c.lime} style={{ padding: 24 }} />
        : !q.trim() ? <EmptyState title="Start typing to search" body={client ? "Search your Navidrome library." : "Search your imported local music."} />
        : <EmptyState title="No results found" body="Try a different search." />} />
  );
}
