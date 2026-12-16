import React, { useEffect, useState } from "react";
import { FlatList, ScrollView, View, useWindowDimensions } from "react-native";
import { Ambient, Artwork, Button, Chip, IconButton, PlayButton, Slider, Text, fmtTime, fonts, layout, useTheme } from "@nava/design-system";
import { activeLine, fetchLyrics, type TrackLyrics } from "@nava/api";
import type { MusicTrack } from "@nava/shared";
import { useApp, useAppActions, useFlow, useFlowState, usePlayer, usePlayerState } from "../runtime";
import { useArtwork } from "../hooks";
import { dragRegion, useNav } from "../nav";
import { NameDialog } from "./dialogs";

type Panel = "none" | "queue" | "lyrics";

export function FullPlayer({ initialPanel = "none" }: { initialPanel?: Panel }) {
  const { c } = useTheme(); const nav = useNav();
  const { width, height } = useWindowDimensions();
  const s = usePlayerState(); const fs = useFlowState();
  const [panel, setPanel] = useState<Panel>(initialPanel);
  const t = s.track;
  const art = useArtwork(t, 800);
  useEffect(() => setPanel(initialPanel), [initialPanel]);

  if (!t) return <View style={{ padding: 22, gap: 12 }}><IconButton icon="back" size={30} label="Close now playing" onPress={nav.close} /><Text variant="muted">Nothing is playing.</Text></View>;

  const wide = width > layout.playerWideAt;
  const open = (of: "album" | "artist") => () => nav.open({ kind: "collection", of, track: t });
  const header = (
    <View {...dragRegion} style={{ height: 70, flexDirection: "row", alignItems: "center", paddingRight: wide ? 22 : 10, paddingLeft: nav.titleInset || (wide ? 22 : 10) }}>
      <View style={{ width: 80, alignItems: "flex-start" }}><IconButton icon="back" size={30} label="Close now playing" onPress={nav.close} /></View>
      <View style={{ flex: 1, alignItems: "center", gap: 4 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 10, letterSpacing: 1.3, color: c.lime }}>{fs.active ? "NAVA FLOW" : "NOW PLAYING"}</Text>
        <Text style={{ fontFamily: fonts.medium, fontSize: 12 }}>{fs.active ? "Your listening mix" : "Your music"}</Text>
      </View>
      <View style={{ width: 80, flexDirection: "row", justifyContent: "flex-end" }}>
        <IconButton icon="lyrics" label="Show lyrics" active={panel === "lyrics"} onPress={() => setPanel(panel === "lyrics" ? "none" : "lyrics")} />
        <IconButton icon="more" label="More player options" onPress={() => nav.open({ kind: "menu", track: t })} />
      </View>
    </View>
  );
  const upNext = <Chip icon="playlist" label={`Up Next · ${Math.max(0, s.queue.order.length - s.queue.order.indexOf(s.queue.index) - 1)}`} onPress={() => setPanel("queue")} style={{ alignSelf: "flex-start" }} />;
  const side = panel === "queue" ? <Queue onClose={() => setPanel("none")} onLyrics={() => setPanel("lyrics")} /> : panel === "lyrics" ? <Lyrics track={t} onClose={() => setPanel("none")} onQueue={() => setPanel("queue")} /> : null;

  let body: React.ReactNode;
  if (wide) {
    const size = Math.max(220, Math.min(390, height * 0.55));
    body = side ? (
      <View style={{ flex: 1, flexDirection: "row", paddingHorizontal: 28, paddingVertical: 12 }}>
        <ScrollView style={{ flex: 6 }} contentContainerStyle={{ flexGrow: 1, justifyContent: "flex-end" }}>
          <View style={{ alignItems: "center", marginBottom: 12 }}><Artwork uri={art} size={size * 0.9} radiusPx={12} seed={t.album} /></View>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text numberOfLines={2} style={{ fontFamily: fonts.display, fontSize: 22 }}>{t.title}</Text>
              <Text numberOfLines={1} style={{ fontSize: 12, color: c.muted }}>{t.artist} · {t.album}</Text>
            </View>
            <Heart track={t} />
          </View>
          <FlowDetails track={t} />
          <Progress />
          <Controls compact />
        </ScrollView>
        <View style={{ width: 1, backgroundColor: c.border, marginLeft: 28, marginRight: 24 }} />
        <View style={{ flex: 4 }}>{side}</View>
      </View>
    ) : (
      <ScrollView contentContainerStyle={{ flexGrow: 1, flexDirection: "row", alignItems: "center", padding: 28, gap: 30 }}>
        <Artwork uri={art} size={size} radiusPx={12} seed={t.album} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={{ fontFamily: fonts.display, fontSize: 27, letterSpacing: -0.8 }}>{t.title}</Text>
          <Text numberOfLines={1} onPress={open("artist")} style={{ marginTop: 7, fontSize: 14, color: c.muted }}>{t.artist}</Text>
          <Text numberOfLines={1} onPress={open("album")} style={{ marginTop: 4, fontSize: 11, color: c.muted }}>{t.album}</Text>
          <FlowDetails track={t} />
          <View style={{ alignSelf: "flex-start", marginBottom: 8 }}><Heart track={t} /></View>
          <Progress />
          <View style={{ height: 18 }} />
          <Controls />
          <View style={{ height: 8 }} />
          {upNext}
        </View>
      </ScrollView>
    );
  } else {
    const size = Math.max(220, Math.min(390, width * 0.72));
    const link = { textAlign: "center", color: c.muted, textDecorationLine: "underline", textDecorationColor: c.border } as const;
    body = side ? <View style={{ flex: 1, paddingHorizontal: 22, paddingTop: 12 }}>{side}</View> : (
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 16, paddingBottom: 20 }}>
        <View style={{ alignItems: "center" }}>
          <Artwork uri={art} size={size} radiusPx={10} seed={t.album} />
          <Text numberOfLines={3} style={{ marginTop: 18, textAlign: "center", fontFamily: fonts.display, fontSize: 21, letterSpacing: -0.7 }}>{t.title}</Text>
          <Text numberOfLines={2} onPress={open("artist")} style={[link, { marginTop: 6, fontSize: 13 }]}>{t.artist}</Text>
          <Text numberOfLines={2} onPress={open("album")} style={[link, { marginTop: 4, fontSize: 11 }]}>{t.album}</Text>
          <FlowDetails track={t} />
          <View style={{ marginTop: 10 }}><Heart track={t} /></View>
        </View>
        <View style={{ marginTop: 20, marginBottom: 26 }}><Progress /></View>
        <Controls />
        <View style={{ height: 16 }} />
        {upNext}
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Ambient />
      {header}
      {body}
    </View>
  );
}

function Heart({ track }: { track: MusicTrack }) {
  const { c } = useTheme(); const actions = useAppActions();
  const fav = useApp((x) => x.favorites.has(track.id));
  return <IconButton size={24} icon={fav ? "heart-filled" : "heart"} color={fav ? c.lime : c.muted} label={fav ? "Remove from favorites" : "Add to favorites"} onPress={() => void actions.toggleFavorite(track.id)} />;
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
  const label = { fontSize: 10, letterSpacing: 1.1, color: c.muted } as const;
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
      {s.track ? (
        <>
          <Text style={[label, { marginBottom: 10 }]}>NOW PLAYING</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 10, backgroundColor: c.surface }}>
            <QueueArt track={s.track} />
            <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 12 }}>{s.track.title}</Text><Text numberOfLines={1} style={{ fontSize: 10, color: c.muted }}>{s.track.artist}</Text></View>
          </View>
        </>
      ) : null}
      <Text style={[label, { marginTop: 22, marginBottom: 8 }]}>NEXT IN QUEUE</Text>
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
  const [lyrics, setLyrics] = useState<TrackLyrics | null | "loading">("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let off = false; setLyrics("loading");
    fetchLyrics(track).then((l) => !off && setLyrics(l)).catch(() => !off && setLyrics(null));
    return () => { off = true; };
  }, [track.id, attempt]);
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
