import React, { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { Artwork, Button, Chip, EmptyState, Slider, Text, fonts, useTheme } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";
import { startTimes, trackNote } from "../library";
import { useApp, useFlow, useFlowState, usePlayer, usePlayerState } from "../runtime";
import { useArtwork } from "../hooks";
import { useNav } from "../nav";
import { Page, PageTitle, SongLine } from "./common";

const SHOWN = 8;
const WIDE = 640;

/** The endless mix: start it, steer it, and see what it will play and when. */
export function Flow() {
  const { c } = useTheme(); const nav = useNav();
  const flow = useFlow(); const fs = useFlowState(); const player = usePlayer(); const s = usePlayerState();
  const libraryTracks = useApp((x) => x.libraryTracks); const server = useApp((x) => x.library); const local = useApp((x) => x.localTracks);
  const showLocal = useApp((x) => x.showLocal); const offlineMode = useApp((x) => x.offlineMode);
  const history = useApp((x) => x.history); const favorites = useApp((x) => x.favorites);
  const library = useMemo(() => libraryTracks(), [libraryTracks, server, local, showLocal, offlineMode]);
  const [width, setWidth] = useState(0);
  const [round, setRound] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const preview = useMemo(() => flow.preview(SHOWN), [flow, library, round, fs.familiarity, fs.variety, fs.hidden, fs.excluded, fs.trackFeedback, fs.artistFeedback]);

  const current = fs.active ? s.track : null;
  const at = s.queue.order.indexOf(s.queue.index);
  const list = current ? s.queue.order.slice(at + 1, at + 1 + SHOWN).map((i) => ({ track: s.queue.tracks[i]!, index: i })) : preview.map((track, index) => ({ track, index }));
  const times = current ? startTimes(Date.now(), (s.durationMs || current.duration * 1000) - s.positionMs, list.map((l) => l.track)) : [];
  const key = list.map((l) => l.track.id).join();
  const notes = useMemo(() => list.map((l) => trackNote(l.track, history, favorites)), [key, history, favorites]);
  const telling = new Set(notes).size > 1;
  const wide = width >= WIDE;

  const start = async (from: MusicTrack[] = preview) => { setMessage((await flow.start(from)) ? null : "Add more songs to start Flow."); };
  const tune = async (p: { familiarity?: number; variety?: number }) => { await flow.setPreferences(p); if (fs.active) flow.refreshQueue(); };
  const hidden = fs.hidden.length + fs.excluded.length;

  return (
    <Page>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <PageTitle>Flow</PageTitle>
        {!library.length ? <EmptyState title="Nothing to mix yet" body="Add music in Library and Flow will build a queue from it." action={<Button title="Open Library" onPress={() => nav.go("library")} />} /> : <>
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
            {fs.active ? <>
              {!current && fs.resume ? <Button title="Resume Flow" icon="play" onPress={() => void flow.resume()} /> : null}
              <Button title="End Flow" variant="outlined" onPress={() => void flow.end()} />
            </> : <>
              <Button title={fs.resume ? "Resume Flow" : "Start Flow"} icon="play" onPress={() => void (fs.resume ? flow.resume() : start())} />
              <Button title="New picks" variant="text" icon="shuffle" onPress={() => setRound(round + 1)} />
            </>}
            {hidden ? <Button title={`Restore hidden tracks (${hidden})`} variant="text" onPress={() => void flow.clearHidden()} /> : null}
          </View>
          <View style={{ flexDirection: wide ? "row" : "column", gap: wide ? 28 : 6, marginTop: 14 }}>
            <Dial label="Familiarity" low="New to you" high="Familiar" value={fs.familiarity} onCommit={(v) => void tune({ familiarity: v })} />
            <Dial label="Artist variety" low="Same artists" high="Mixed" value={fs.variety} onCommit={(v) => void tune({ variety: v })} />
          </View>
          {message ? <Text variant="caption" accessibilityLiveRegion="polite" style={{ marginTop: 8 }}>{message}</Text> : null}
          {current ? <Current track={current} /> : null}
          <Text accessibilityRole="header" style={{ fontFamily: fonts.bold, fontSize: 17, marginTop: 28, marginBottom: 8, color: c.text }}>{current ? "Up next" : "It would start with"}</Text>
          {list.map((l, i) => <SongLine key={`${l.track.id}-${l.index}`} label={current ? "Up next" : "Flow pick"} track={l.track} time={times[i]} note={telling ? notes[i]! : ""} wide={wide}
            onPress={() => void (current ? player.playAt(l.index) : start(preview.slice(l.index)))} />)}
        </>}
      </View>
    </Page>
  );
}

function Dial({ label, low, high, value, onCommit }: { label: string; low: string; high: string; value: number; onCommit: (v: number) => void }) {
  return (
    <View style={{ flex: 1, maxWidth: 320 }}>
      <Slider label={label} value={value} onCommit={onCommit} />
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text variant="caption">{low}</Text><Text variant="caption">{high}</Text></View>
    </View>
  );
}

/** What Flow is playing, and the ways to tell it what you think. */
function Current({ track }: { track: MusicTrack }) {
  const { c } = useTheme(); const nav = useNav(); const flow = useFlow(); const fs = useFlowState();
  const art = useArtwork(track, 192);
  const taste = fs.trackFeedback[track.id] ?? 0;
  const artist = fs.artistFeedback[track.artist.toLowerCase()] ?? 0;
  return (
    <View style={{ marginTop: 24, gap: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open player for ${track.title}`} onPress={() => nav.open({ kind: "player" })} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Artwork uri={art} size={88} radiusPx={10} seed={track.album} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text numberOfLines={2} style={{ fontFamily: fonts.display, fontSize: 22 }}>{track.title}</Text>
          <Text numberOfLines={1} style={{ fontSize: 13, color: c.muted }}>{track.artist}</Text>
        </View>
      </Pressable>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip icon="flow" label="More like this" active={taste === 1} onPress={() => void flow.setTrackFeedback(track.id, 1)} />
        <Chip icon="down" label="Less like this" tint={c.text} active={taste < 0} onPress={() => void flow.setTrackFeedback(track.id, -1)} />
        <Chip icon="heart-filled" label="Love this track" tint={c.text} active={taste === 2} onPress={() => void flow.setTrackFeedback(track.id, 2)} />
        <Chip icon="person" label="More from artist" tint={c.text} active={artist > 0} onPress={() => void flow.setArtistFeedback(track.artist, 2)} />
        <Chip icon="down" label="Less from artist" tint={c.text} active={artist === -1} onPress={() => void flow.setArtistFeedback(track.artist, -1)} />
        <Chip icon="next" label="Skip for now" tint={c.text} onPress={() => void flow.hideCurrentForSession()} />
        <Chip icon="ban" label="Never this track" tint={c.text} onPress={() => void flow.excludeCurrent()} />
        <Chip icon="ban" label="Never this artist" tint={c.text} onPress={() => void flow.setArtistFeedback(track.artist, -2).then(() => flow.hideCurrentForSession())} />
      </View>
    </View>
  );
}
