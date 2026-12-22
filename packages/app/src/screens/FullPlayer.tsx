import React, { useEffect, useState } from "react";
import { FlatList, ScrollView, View, useWindowDimensions } from "react-native";
import { Artwork, Button, Chip, IconButton, PlayButton, Select, Slider, Text, fmtTime, fonts, layout, useTheme } from "@nava/design-system";
import { activeLine, findLyrics, type TrackLyrics } from "@nava/api";
import { isLocalTrack, type MusicTrack } from "@nava/shared";
import { useApp, useAppActions, useFlow, useFlowState, usePlayer, usePlayerState, useServices } from "../runtime";
import { useArtwork } from "../hooks";
import { dragRegion, useNav } from "../nav";
import { NameDialog } from "./dialogs";
import { Heart } from "./common";
import { Backdrop } from "./Backdrop";

type Panel = "none" | "queue" | "lyrics";

export function FullPlayer({ initialPanel = "none" }: { initialPanel?: Panel }) {
  const { c } = useTheme(); const nav = useNav();
  const { width, height } = useWindowDimensions();
  const s = usePlayerState(); const fs = useFlowState();
  const [panel, setPanel] = useState<Panel>(initialPanel);
  const t = s.track; const cast = useServices().cast;
  const art = useArtwork(t, 800);
  const wash = useArtwork(t, 64);
  useEffect(() => setPanel(initialPanel), [initialPanel]);
  // Sized from the space the player really gets (an iOS sheet is shorter than the window).
  const [box, setBox] = useState({ w: width, h: height - 70 });

  if (!t) return <View style={{ padding: 22, gap: 12 }}><IconButton icon="back" size={30} label="Close now playing" onPress={nav.close} /><Text variant="muted">Nothing is playing.</Text></View>;

  const wide = width > layout.playerWideAt;
  const clamp = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(hi, v)));
  const open = (of: "album" | "artist") => () => nav.open({ kind: "collection", of, track: t });
  const header = (
    <View {...dragRegion} style={{ height: 70, flexDirection: "row", alignItems: "center", paddingRight: wide ? 22 : 10, paddingLeft: nav.titleInset || (wide ? 22 : 10) }}>
      <View style={{ width: 120, alignItems: "flex-start" }}><IconButton icon="back" size={30} label="Close now playing" onPress={nav.close} /></View>
      <View style={{ flex: 1, alignItems: "center" }}>
        {fs.active ? <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: c.lime }}>Nava Flow</Text> : null}
      </View>
      <View style={{ width: 120, flexDirection: "row", justifyContent: "flex-end", alignItems: "center" }}>
        {cast?.Button ? <cast.Button size={26} color={c.text} /> : cast?.pick ? <IconButton icon="cast" label="Play on another device" onPress={cast.pick} /> : null}
        <IconButton icon="lyrics" label="Show lyrics" active={panel === "lyrics"} onPress={() => setPanel(panel === "lyrics" ? "none" : "lyrics")} />
        <IconButton icon="more" label="More player options" onPress={() => nav.open({ kind: "menu", track: t })} />
      </View>
    </View>
  );
  const upNext = <Chip icon="playlist" label={`Up Next · ${Math.max(0, s.queue.order.length - s.queue.order.indexOf(s.queue.index) - 1)}`} onPress={() => setPanel("queue")} style={{ alignSelf: "flex-start" }} />;
  const side = panel === "queue" ? <Queue onClose={() => setPanel("none")} onLyrics={() => setPanel("lyrics")} /> : panel === "lyrics" ? <Lyrics track={t} onClose={() => setPanel("none")} onQueue={() => setPanel("queue")} /> : null;

  const titles = (size: number, centered: boolean) => {
    const align = centered ? "center" : "left";
    return (
      <View style={{ gap: 6 }}>
        <Text accessibilityRole="header" numberOfLines={2} style={{ textAlign: align, fontFamily: fonts.display, fontSize: size, lineHeight: Math.round(size * 1.16), letterSpacing: -size / 32 }}>{t.title}</Text>
        <Text numberOfLines={1} onPress={open("artist")} style={{ textAlign: align, fontFamily: fonts.medium, fontSize: clamp(size * 0.68, 15, 20), color: c.text }}>{t.artist}</Text>
        <Text numberOfLines={1} onPress={open("album")} style={{ textAlign: align, fontSize: clamp(size * 0.56, 13, 16), color: c.muted }}>{t.album}</Text>
      </View>
    );
  };

  let body: React.ReactNode;
  if (wide && side) {
    const size = clamp(Math.min(box.h * 0.52, box.w * 0.4), 200, 560);
    body = (
      <View style={{ flex: 1, flexDirection: "row", paddingHorizontal: 28, paddingVertical: 12 }}>
        <ScrollView style={{ flex: 6 }} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 14 }}>
          <View style={{ alignItems: "center" }}><Artwork uri={art} size={size} radiusPx={14} seed={t.album} /></View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1 }}>{titles(24, false)}</View>
            <Heart track={t} />
          </View>
          <FlowDetails track={t} />
          <Progress />
          <Controls compact />
          <Sleep />
        </ScrollView>
        <View style={{ width: 1, backgroundColor: c.border, marginLeft: 28, marginRight: 24 }} />
        <View style={{ flex: 4 }}>{side}</View>
      </View>
    );
  } else if (wide) {
    const size = clamp(Math.min(box.h - 64, box.w * 0.46), 240, 720);
    const gap = clamp(box.w * 0.045, 30, 72);
    body = (
      <ScrollView contentContainerStyle={{ flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: 32, paddingVertical: 24, gap }}>
        <Artwork uri={art} size={size} radiusPx={16} seed={t.album} />
        <View style={{ flex: 1, maxWidth: 640, gap: 18 }}>
          {titles(clamp(box.w * 0.025, 28, 38), false)}
          <FlowDetails track={t} />
          <View style={{ alignSelf: "flex-start" }}><Heart track={t} /></View>
          <Progress />
          <Controls />
          {upNext}
          <Sleep />
        </View>
      </ScrollView>
    );
  } else {
    // The cover takes what the titles and controls leave, up to the full width of the phone.
    const size = clamp(Math.min(box.w - 40, box.h - (fs.active ? 480 : 360)), 200, 560);
    body = side ? <View style={{ flex: 1, paddingHorizontal: 22, paddingTop: 12 }}>{side}</View> : (
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 16 }}>
        <View style={{ flexGrow: 1, alignItems: "center", justifyContent: "center" }}>
          <Artwork uri={art} size={size} radiusPx={14} seed={t.album} />
          {/* The titles get clear air under the cover. */}
          <View style={{ alignSelf: "stretch", marginTop: 32, marginBottom: 12 }}>{titles(clamp(box.w * 0.058, 21, 24), true)}</View>
          <FlowDetails track={t} />
          <Heart track={t} />
        </View>
        <View style={{ marginTop: 12, marginBottom: 18 }}><Progress /></View>
        <Controls />
        <View style={{ height: 16 }} />
        {upNext}
        <View style={{ height: 8 }} />
        <Sleep />
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Backdrop uri={wash} playing={s.status === "playing"} />
      {header}
      <View style={{ flex: 1 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>{body}</View>
    </View>
  );
}

function Sleep() {
  const p = usePlayer(); const { sleep } = usePlayerState(); const [open, setOpen] = useState(false);
  const left = sleep?.kind === "at" ? Math.max(1, Math.ceil((sleep.at - Date.now()) / 60_000)) : 0;
  const label = !sleep ? "Sleep timer" : sleep.kind === "track" ? "Stops after this song" : `Stops in ${left} min`;
  return (
    <View style={{ gap: 8, alignItems: "flex-start" }}>
      <Chip label={label} active={!!sleep} onPress={() => setOpen(!open)} />
      {open ? (
        <Select label="Sleep timer" value={!sleep ? 0 : sleep.kind === "track" ? -1 : sleep.minutes}
          options={[{ value: 0, label: "Off" }, ...[15, 30, 45, 60].map((v) => ({ value: v, label: `${v} min` })), { value: -1, label: "End of song" }]}
          onChange={(v) => { p.setSleepTimer(v === 0 ? null : v === -1 ? "track" : v); setOpen(false); }} />
      ) : null}
    </View>
  );
}

function Progress() {
  const p = usePlayer(); const s = usePlayerState(); const { c } = useTheme();
  const total = s.durationMs || (s.track?.duration ?? 0) * 1000;
  const time = { fontSize: 10, color: c.muted } as const;
  return (
    <View>
      <Slider label="Seek" value={s.positionMs} max={total} onCommit={(ms) => void p.seek(ms)} />
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={time}>{fmtTime(s.positionMs)}</Text><Text style={time}>{fmtTime(total)}</Text></View>
      {s.status === "error" ? <Text style={{ color: c.danger, marginTop: 8 }} accessibilityLiveRegion="polite">{s.error ?? "Playback failed"}</Text> : null}
    </View>
  );
}

function Controls({ compact }: { compact?: boolean }) {
  const p = usePlayer(); const s = usePlayerState(); const q = s.queue;
  const playing = s.status === "playing" || s.status === "loading";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: compact ? "center" : "space-between", gap: compact ? 8 : 0 }}>
      <IconButton variant="control" box={42} size={21} icon="shuffle" label="Shuffle" active={q.shuffle} onPress={() => p.setShuffle(!q.shuffle)} />
      <IconButton variant="control" box={42} size={27} icon="previous" label="Previous track" onPress={() => void p.previous()} />
      <PlayButton size={56} playing={playing} onPress={() => void p.toggle()} />
      <IconButton variant="control" box={42} size={27} icon="next" label="Next track" onPress={() => void p.next()} />
      <IconButton variant="control" box={42} size={21} icon={q.repeat === "one" ? "repeat-one" : "repeat"} label={`Repeat: ${q.repeat}`} active={q.repeat !== "off"} onPress={() => p.cycleRepeat()} />
    </View>
  );
}

function FlowDetails({ track }: { track: MusicTrack }) {
  const { c } = useTheme(); const flow = useFlow(); const fs = useFlowState();
  if (!fs.active) return null;
  return (
    <View accessibilityLabel="Nava Flow controls" style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginVertical: 10 }}>
      <Chip icon="flow" label="More like this" active={(fs.trackFeedback[track.id] ?? 0) > 0} onPress={() => void flow.setTrackFeedback(track.id, 1)} />
      <Chip icon="down" label="Less like this" tint={c.text} active={(fs.trackFeedback[track.id] ?? 0) < 0} onPress={() => void flow.setTrackFeedback(track.id, -1)} />
      <Chip icon="next" label="Skip for now" onPress={() => void flow.hideCurrentForSession()} />
    </View>
  );
}

function PanelHeader({ title, other, onOther, onClose, extra }: { title: string; other: string; onOther: () => void; onClose: () => void; extra?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 22 }}>{title}</Text>
      <Button title={other} variant="text" onPress={onOther} />
      <IconButton icon="close" label={`Close ${title}`} onPress={onClose} />
      {extra}
    </View>
  );
}

function Queue({ onClose, onLyrics }: { onClose: () => void; onLyrics: () => void }) {
  const { c } = useTheme(); const nav = useNav();
  const p = usePlayer(); const s = usePlayerState(); const q = s.queue;
  const flow = useFlow(); const fs = useFlowState(); const actions = useAppActions();
  const playlists = useApp((x) => x.playlists);
  const [saving, setSaving] = useState(false);
  const at = q.order.indexOf(q.index);
  const upcoming = q.order.slice(at + 1);
  const save = async (name: string) => {
    const ids = q.tracks.map((x) => x.id);
    const existing = Object.keys(playlists).find((k) => k.toLowerCase() === name.toLowerCase());
    if (existing) await actions.addToPlaylist(existing, ids); else await actions.savePlaylist(name, ids);
  };
  return (
    <View style={{ flex: 1 }}>
      <PanelHeader title="Up next" other="Lyrics" onOther={onLyrics} onClose={onClose} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 8 }}>
        <Chip icon="trash" label="Clear upcoming" onPress={() => p.replaceUpcoming([])} />
        <Chip icon="playlist" label="Save as playlist" onPress={() => setSaving(true)} />
        {fs.active ? <Chip icon="refresh" label="Refresh Flow queue" onPress={() => flow.refreshQueue()} /> : null}
      </View>
      <FlatList data={upcoming} keyExtractor={(i) => String(i)}
        ListEmptyComponent={<Text style={{ paddingVertical: 14, fontSize: 12, color: c.muted }}>You're at the end of the queue.</Text>}
        renderItem={({ item: i, index: k }) => {
          const tr = q.tracks[i]!; const prot = fs.protectedIds.includes(tr.id);
          return (
            <View style={{ flexDirection: "row", alignItems: "center", paddingVertical: 6 }}>
              <QueueArt track={tr} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text numberOfLines={1} onPress={() => void p.playAt(i)} style={{ fontFamily: fonts.medium, fontSize: 13 }}>{tr.title}</Text>
                <Text numberOfLines={1} style={{ fontSize: 11, color: c.muted }}>{tr.artist} · {tr.album}</Text>
              </View>
              {fs.active ? <>
                <IconButton box={30} size={17} icon={prot ? "check" : "heart"} label={prot ? `Unprotect ${tr.title}` : `Keep ${tr.title} in Flow`} active={prot} onPress={() => void flow.toggleProtected(tr.id)} />
                <IconButton box={30} size={17} icon="refresh" label={`Swap ${tr.title}`} onPress={() => void flow.regenerateAt(i)} /></> : null}
              {!q.shuffle ? <>
                <IconButton box={30} size={17} icon="up" label={`Move ${tr.title} up`} disabled={k === 0} onPress={() => p.move(i, i - 1)} />
                <IconButton box={30} size={17} icon="down" label={`Move ${tr.title} down`} disabled={i === q.tracks.length - 1} onPress={() => p.move(i, i + 1)} /></> : null}
              <IconButton box={30} size={18} icon="close" label={`Remove ${tr.title} from queue`} onPress={() => void p.removeAt(i)} />
              <IconButton box={30} size={18} icon="more" label={`More actions for ${tr.title}`} onPress={() => nav.open({ kind: "menu", track: tr })} />
            </View>
          );
        }} />
      {saving ? <NameDialog title="Save queue" initial={s.track?.album ?? "Queue"} action="Save" onSubmit={(n) => void save(n)} onClose={() => setSaving(false)} /> : null}
    </View>
  );
}

function QueueArt({ track }: { track: MusicTrack }) {
  const art = useArtwork(track, 96);
  return <Artwork uri={art} size={42} seed={track.album} />;
}

function Lyrics({ track, onClose, onQueue }: { track: MusicTrack; onClose: () => void; onQueue: () => void }) {
  const { c } = useTheme(); const p = usePlayer(); const { positionMs } = usePlayerState();
  const client = useApp((x) => x.client)();
  const [lyrics, setLyrics] = useState<TrackLyrics | null | "loading">("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let off = false; setLyrics("loading");
    findLyrics(track, isLocalTrack(track) ? null : client, { refresh: attempt > 0 }).then((l) => !off && setLyrics(l)).catch(() => !off && setLyrics(null));
    return () => { off = true; };
  }, [track.id, client, attempt]);
  const active = lyrics && lyrics !== "loading" ? activeLine(lyrics, positionMs) : -1;
  const from = Math.max(0, active - 3);
  return (
    <View style={{ flex: 1 }}>
      <PanelHeader title="Lyrics" other="Up Next" onOther={onQueue} onClose={onClose} extra={<IconButton icon="refresh" label="Refresh lyrics" onPress={() => setAttempt((n) => n + 1)} />} />
      <Text numberOfLines={1} style={{ fontSize: 11, color: c.muted, marginBottom: 12 }}>{track.title} · {track.artist}</Text>
      {lyrics === "loading" ? <Text variant="muted">Loading lyrics…</Text>
        : !lyrics ? <Text variant="muted">No lyrics found for this track.</Text>
        : <ScrollView accessibilityLabel="Lyrics" contentContainerStyle={{ gap: 10, paddingBottom: 24 }}>
            {lyrics.lines.slice(from).map((l, k) => <Text key={from + k} onPress={() => l.timeMs != null && void p.seek(l.timeMs)} style={{ fontFamily: from + k === active ? fonts.bold : fonts.body, fontSize: 17, lineHeight: 26, color: from + k === active ? c.lime : c.muted }}>{l.text || "♪"}</Text>)}
          </ScrollView>}
    </View>
  );
}
