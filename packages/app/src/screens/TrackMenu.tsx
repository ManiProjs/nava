import React, { useState } from "react";
import { Pressable, ScrollView } from "react-native";
import { Icon, Text, useTheme, type IconName } from "@nava/design-system";
import { isLocalTrack, type MusicTrack } from "@nava/shared";
import { useApp, useAppActions, useFlow, useFlowState, useOffline, usePlayer } from "../runtime";
import { useNav } from "../nav";

export function MenuItem({ icon, label, onPress, danger, active }: { icon: IconName; label: string; onPress: () => void; danger?: boolean; active?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} android_ripple={{ color: c.border }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 13, paddingHorizontal: 18, backgroundColor: pressed || hovered ? c.surface2 : "transparent" })}>
      <Icon name={icon} size={20} color={danger ? c.danger : active ? c.lime : c.muted} />
      <Text variant="medium" style={{ fontSize: 14, color: danger ? c.danger : c.text }}>{label}</Text>
    </Pressable>
  );
}

/** Per-track action sheet: the Flutter entries first, then queue and Flow actions. */
export function TrackMenu({ track }: { track: MusicTrack }) {
  const nav = useNav();
  const player = usePlayer(); const actions = useAppActions(); const flow = useFlow(); const fs = useFlowState();
  const offline = useOffline(); const client = useApp((s) => s.client)();
  const playlists = useApp((s) => s.playlists); const fav = useApp((s) => s.favorites.has(track.id));
  const [view, setView] = useState<"main" | "playlists">("main");
  const local = isLocalTrack(track);
  const st = offline?.statusOf(track.id) ?? "none";
  const done = (fn: () => unknown) => () => { void fn(); nav.close(); };
  const fb = fs.trackFeedback[track.id] ?? 0; const afb = fs.artistFeedback[track.artist.trim().toLowerCase()] ?? 0;
  const show = (of: "album" | "artist") => () => { nav.close(); nav.open({ kind: "collection", of, track }); };

  if (view === "playlists") {
    const names = Object.keys(playlists);
    return (
      <ScrollView>
        <Text variant="display" style={{ padding: 18, fontSize: 20 }}>Add to playlist</Text>
        {names.map((n) => <MenuItem key={n} icon={playlists[n]!.includes(track.id) ? "check" : "playlist"} label={n} onPress={done(() => actions.addToPlaylist(n, [track.id]))} />)}
        {!names.length ? <Text variant="muted" style={{ paddingHorizontal: 18, paddingBottom: 18 }}>Create a playlist first from the Playlists tab.</Text> : null}
        <MenuItem icon="back" label="Back" onPress={() => setView("main")} />
      </ScrollView>
    );
  }
  return (
    <ScrollView accessibilityRole="menu" contentContainerStyle={{ paddingVertical: 8 }}>
      <Text variant="caption" numberOfLines={1} style={{ paddingHorizontal: 18, paddingVertical: 6 }}>{track.title} · {track.artist}</Text>
      <MenuItem icon={fav ? "heart-filled" : "heart"} label="Toggle favorite" active={fav} onPress={done(() => actions.toggleFavorite(track.id))} />
      <MenuItem icon="queue" label="Add to playlist" onPress={() => setView("playlists")} />
      {offline && !local ? (
        st === "downloaded" ? <MenuItem icon="trash" label="Remove download" onPress={done(() => offline.remove(track.id))} />
        : st === "downloading" || st === "queued" ? <MenuItem icon="close" label="Cancel download" onPress={done(() => offline.cancel(track.id))} />
        : client ? <MenuItem icon="download" label={st === "failed" ? "Retry download" : "Download for offline"} onPress={done(() => offline.download(track, client))} /> : null
      ) : null}
      <MenuItem icon="person" label="Open artist" onPress={show("artist")} />
      <MenuItem icon="album" label="Open album" onPress={show("album")} />
      <MenuItem icon="down" label="Show me less like this" active={fb < 0} onPress={done(async () => { await flow.setTrackFeedback(track.id, fb < 0 ? 0 : -1); await actions.dismissTrack(track.id); })} />
      <MenuItem icon="play" label="Play now" onPress={done(() => player.playQueue([track], 0))} />
      <MenuItem icon="next" label="Play next" onPress={done(() => player.playNext(track))} />
      <MenuItem icon="playlist" label="Add to queue" onPress={done(() => player.enqueue(track))} />
      <MenuItem icon="flow" label="More like this" active={fb > 0} onPress={done(() => flow.setTrackFeedback(track.id, fb > 0 ? 0 : 1))} />
      <MenuItem icon="heart" label="Love this track (Flow favours it)" active={fb >= 2} onPress={done(() => flow.setTrackFeedback(track.id, fb >= 2 ? 0 : 2))} />
      <MenuItem icon="ban" label="Never play in Flow" danger onPress={done(() => flow.setTrackFeedback(track.id, -2))} />
      <MenuItem icon="flow" label={`More from ${track.artist}`} active={afb > 0} onPress={done(() => flow.setArtistFeedback(track.artist, afb > 0 ? 0 : 1))} />
      <MenuItem icon="ban" label={`Never recommend ${track.artist}`} danger onPress={done(() => flow.setArtistFeedback(track.artist, afb <= -2 ? 0 : -2))} />
    </ScrollView>
  );
}
