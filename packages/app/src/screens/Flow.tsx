import React, { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { Artwork, BrandMark, Button, Card, Chip, Icon, IconButton, PlayButton, Slider, Text, fonts, layout, useTheme, withAlpha } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";
import { useApp, useFlow, useFlowState, usePlayer, usePlayerState } from "../runtime";
import { useArtwork } from "../hooks";
import { dragRegion, useNav } from "../nav";

/** Flutter `_flowOverlay`: a welcome step, then taste controls, the current pick and what is coming. */
export function Flow() {
  const { c } = useTheme(); const nav = useNav();
  const fs = useFlowState();
  const [step, setStep] = useState(fs.active ? 1 : 0);
  const welcome = step === 0 && !fs.active;
  return (
    <View style={{ flex: 1 }}>
      <View {...dragRegion} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingRight: 14, paddingLeft: nav.titleInset || 14, paddingTop: 4, paddingBottom: 12 }}>
        <IconButton icon={welcome || fs.active ? "close" : "back"} color={c.muted} label={welcome || fs.active ? "Close Flow" : "Back to welcome"} onPress={() => (welcome || fs.active ? nav.close() : setStep(0))} />
        <BrandMark />
        <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 23, letterSpacing: -1 }}>nava flow</Text>
        {fs.active ? <View style={{ paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20, backgroundColor: withAlpha(c.lime, 0.12) }}><Text style={{ fontFamily: fonts.bold, fontSize: 10, letterSpacing: 1, color: c.lime }}>LIVE</Text></View> : null}
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: welcome ? 24 : 20, paddingTop: welcome ? 24 : 8, paddingBottom: 28 }}>
        <View style={{ width: "100%", maxWidth: layout.readableMaxWidth, alignSelf: "center" }}>
          <View style={{ flexDirection: "row", gap: 7 }}>{[0, 1].map((i) => <View key={i} style={{ flex: 1, height: 3, borderRadius: 4, backgroundColor: i <= (welcome ? 0 : 1) ? c.lime : c.border }} />)}</View>
          {welcome ? <Welcome onNext={() => setStep(1)} /> : <Taste />}
        </View>
      </ScrollView>
    </View>
  );
}

function Welcome({ onNext }: { onNext: () => void }) {
  const { c } = useTheme();
  const libraryTracks = useApp((s) => s.libraryTracks);
  return (
    <View style={{ marginTop: 34 }}>
      <BrandMark size={58} />
      <Text style={{ marginTop: 28, fontFamily: fonts.display, fontSize: 42, lineHeight: 46, letterSpacing: -1.8 }}>{"Your music,\nyour momentum."}</Text>
      <Text style={{ marginTop: 14, fontSize: 13, lineHeight: 23, color: c.muted }}>Nava Flow builds a listening queue from your library, history, and favorites. Shape the balance between familiar tracks and new discoveries, then let the music run.</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 18, marginBottom: 30 }}>
        <Icon name="device" size={16} color={c.lime} />
        <Text style={{ fontSize: 11, color: c.muted }}>Your listening data stays on this device.</Text>
      </View>
      <Button title="Choose your taste" icon="arrow-forward" onPress={onNext} />
      {!libraryTracks().length ? <Text style={{ marginTop: 12, fontSize: 11, color: c.muted }}>Load music in your Library to get your first picks.</Text> : null}
    </View>
  );
}

function TasteSlider({ title, value, hint, help, ends, onCommit }: { title: string; value: number; hint: string; help: string; ends?: [string, string]; onCommit: (v: number) => void }) {
  const { c } = useTheme();
  return (
    <View>
      <View style={{ flexDirection: "row" }}>
        <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 13 }}>{title}</Text>
        <Text style={{ fontSize: 10, color: c.lime }}>{hint}</Text>
      </View>
      <Text style={{ marginTop: 2, marginBottom: 4, fontSize: 10, lineHeight: 15, color: c.muted }}>{help}</Text>
      <Slider label={title} value={value} onCommit={onCommit} />
      {ends ? <View style={{ flexDirection: "row", justifyContent: "space-between" }}>{ends.map((e) => <Text key={e} style={{ fontSize: 10, letterSpacing: 1, color: c.muted }}>{e}</Text>)}</View> : null}
    </View>
  );
}

function Taste() {
  const { c } = useTheme(); const nav = useNav();
  const flow = useFlow(); const fs = useFlowState(); const player = usePlayer(); const s = usePlayerState();
  const history = useApp((x) => x.history.length); const favorites = useApp((x) => x.favorites.size);
  const libraryTracks = useApp((x) => x.libraryTracks);
  const [msg, setMsg] = useState<string | null>(null);
  const set = async (p: { familiarity?: number; variety?: number }) => { await flow.setPreferences(p); if (fs.active) flow.refreshQueue(); };
  const at = s.queue.order.indexOf(s.queue.index);
  const preview = useMemo(() => (fs.active ? s.queue.order.slice(at + 1, at + 6).map((i) => s.queue.tracks[i]!) : flow.preview(5)), [fs, s.queue, at, flow]);
  const current = fs.active ? s.track : null;
  const start = async () => { setMsg(null); if (await flow.start()) nav.open({ kind: "player" }); else setMsg("Add more available songs to start Nava Flow."); };
  const label = { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 1.3, color: c.lime } as const;
  const playing = s.status === "playing" || s.status === "loading";

  return (
    <View style={{ marginTop: 24 }}>
      <Text style={{ fontFamily: fonts.display, fontSize: 30, letterSpacing: -1.1 }}>Choose your taste</Text>
      <Text style={{ marginTop: 7, marginBottom: 20, fontSize: 12, lineHeight: 19, color: c.muted }}>Tune the mix, then preview your first picks below.</Text>
      <Card style={{ gap: 22 }}>
        <TasteSlider title="Familiarity" value={fs.familiarity} hint={fs.familiarity > 0.68 ? "Comfort zone" : fs.familiarity < 0.32 ? "Discover" : "A bit of both"}
          help="Lean into artists you know, or explore less-played music." ends={["DISCOVER", "FAMILIAR"]} onCommit={(v) => void set({ familiarity: v })} />
        <TasteSlider title="Artist variety" value={fs.variety} hint={fs.variety > 0.68 ? "Eclectic" : fs.variety < 0.32 ? "Longer runs" : "Balanced"}
          help="Choose how often Flow switches to a different artist." onCommit={(v) => void set({ variety: v })} />
      </Card>
      <Text style={{ marginTop: 10, marginLeft: 2, fontSize: 10, color: c.muted }}>Flow profile · {history} listening events · {favorites} favorites</Text>

      {current ? (
        <View style={{ marginTop: 20 }}>
          <Text style={[label, { marginBottom: 10 }]}>NOW PLAYING</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 13 }}>
            <Cover track={current} size={66} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text numberOfLines={1} onPress={() => nav.open({ kind: "player" })} style={{ fontFamily: fonts.bold, fontSize: 14 }}>{current.title}</Text>
              <Text numberOfLines={1} style={{ fontSize: 11, color: c.muted }}>{current.artist}</Text>
            </View>
            <PlayButton size={42} playing={playing} onPress={() => void player.toggle()} />
            <IconButton variant="control" box={42} icon="next" label="Next track" onPress={() => void player.next()} />
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            <Chip icon="flow" label="More like this" onPress={() => void flow.setTrackFeedback(current.id, 1)} />
            <Chip icon="down" label="Less like this" onPress={() => void flow.setTrackFeedback(current.id, -1)} />
            <Chip icon="heart-filled" label="Love this track" onPress={() => void flow.setTrackFeedback(current.id, 2)} />
            <Chip icon="ban" label="Never this track" onPress={() => void flow.excludeCurrent()} />
            <Chip icon="person" label="More from artist" onPress={() => void flow.setArtistFeedback(current.artist, 2)} />
            <Chip icon="down" label="Less from artist" onPress={() => void flow.setArtistFeedback(current.artist, -1)} />
            <Chip icon="ban" label="Never this artist" onPress={() => void flow.setArtistFeedback(current.artist, -2).then(() => flow.hideCurrentForSession())} />
            <Chip icon="refresh" label={`Restore hidden tracks (${fs.hidden.length + fs.excluded.length})`} onPress={() => void flow.clearHidden()} />
          </View>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 24, marginBottom: 10 }}>
        <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 15 }}>{fs.active ? "Coming up" : "Your first picks"}</Text>
        <Text style={{ fontSize: 10, color: c.muted }}>{preview.length} tracks</Text>
      </View>
      {!preview.length ? <Card><Text style={{ fontSize: 12, color: c.muted }}>Open Library and load your music to give Flow something to work with.</Text></Card>
        : preview.map((t, i) => (
          <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 }}>
            <Text style={{ width: 20, textAlign: "center", fontSize: 11, color: c.muted }}>{i + 1}</Text>
            <Cover track={t} size={42} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13 }}>{t.title}</Text>
              <Text numberOfLines={1} style={{ fontSize: 11, color: c.muted }}>{t.artist}</Text>
            </View>
            {fs.active ? <IconButton icon="more" size={20} color={c.muted} label={`More actions for ${t.title}`} onPress={() => nav.open({ kind: "menu", track: t })} /> : null}
          </View>
        ))}

      <View style={{ marginTop: 14, gap: 8 }}>
        {!fs.active ? <Button title="Start Nava Flow" icon="play" disabled={!libraryTracks().length} onPress={() => void start()} />
          : !current ? <Button title="Resume previous Flow session" icon="play" onPress={() => void flow.resume()} />
          : <Button title="Refresh upcoming tracks" icon="refresh" onPress={() => flow.refreshQueue()} />}
        {fs.active ? <Button title="End Flow session" variant="text" onPress={() => void flow.end()} /> : null}
        {msg ? <Text variant="caption" accessibilityLiveRegion="polite">{msg}</Text> : null}
      </View>
    </View>
  );
}

function Cover({ track, size }: { track: MusicTrack; size: number }) {
  const art = useArtwork(track, size * 2);
  return <Artwork uri={art} size={size} seed={track.album} />;
}
