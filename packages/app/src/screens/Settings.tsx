import React, { useState } from "react";
import { View } from "react-native";
import { Button, Chip, Field, IconButton, Select, Text, Toggle, fonts, useTheme, type ThemeName } from "@nava/design-system";
import { useApp, useAppActions, useFlow, useFlowState, useOffline, usePlatform, useServices } from "../runtime";
import { fmtBytes } from "../hooks";
import { useNav } from "../nav";
import { TitledBody } from "./Overlay";

const SHORTCUTS: [string, string][] = [["Space", "Play / pause"], ["← / →", "Seek 5 s"], ["S / R", "Shuffle / repeat"], ["L", "Lyrics"], ["⌘/Ctrl + F  or  /", "Search"], ["⌘/Ctrl + ,", "Settings"], ["Esc", "Close"], ["Media keys", "Play, pause, next, previous"]];

function Section({ title }: { title: string }) {
  const { c } = useTheme();
  return <Text accessibilityRole="header" style={{ marginTop: 17, marginBottom: 5, fontFamily: fonts.bold, fontSize: 10, letterSpacing: 1.3, color: c.lime }}>{title}</Text>;
}

/** Flutter `ListTile`: title and subtitle with a trailing control. */
function Row({ title, sub, children, danger }: { title: string; sub?: string; children?: React.ReactNode; danger?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 9, flexWrap: "wrap" }}>
      <View style={{ flex: 1, minWidth: 130, gap: 2 }}>
        <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: danger ? c.danger : c.text }}>{title}</Text>
        {sub ? <Text style={{ fontSize: 10, lineHeight: 15, color: c.muted }}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
}

export function Settings() {
  const { c } = useTheme(); const nav = useNav(); const platform = usePlatform();
  const a = useAppActions(); const svc = useServices(); const offline = useOffline(); const flow = useFlow(); const fs = useFlowState();
  const theme = useApp((s) => s.theme); const motion = useApp((s) => s.reduceMotion); const scrobble = useApp((s) => s.scrobbleEnabled);
  const sync = useApp((s) => s.syncEnabled); const last = useApp((s) => s.lastSync); const creds = useApp((s) => s.credentials); const conn = useApp((s) => s.connection);
  const pb = useApp((s) => s.playback); const folders = useApp((s) => s.localFolders); const tracks = useApp((s) => s.localTracks); const scan = useApp((s) => s.localScan);
  const favorites = useApp((s) => s.favorites); const deviceName = useApp((s) => s.deviceName); const client = useApp((s) => s.client)();
  const [syncing, setSyncing] = useState(false); const [name, setName] = useState(deviceName);
  const artists = Object.entries(fs.artistFeedback).filter(([, v]) => v !== 0);
  const themeName = { dark: "Dark", amoled: "AMOLED black", light: "Light" }[theme];

  return (
    <TitledBody title="Settings" sub="Make Nava feel right." onClose={nav.close}>
      <Section title="APPEARANCE" />
      <Row title="Theme" sub={themeName}>
        <Select<ThemeName> label="Theme" value={theme} options={[{ value: "dark", label: "Dark" }, { value: "amoled", label: "AMOLED" }, { value: "light", label: "Light" }]} onChange={(v) => void a.setTheme(v)} />
      </Row>
      <Section title="PERFORMANCE" />
      <Row title="Reduce animations" sub="Use fewer entrance animations for a snappier feel."><Toggle label="Reduce animations" value={motion} onChange={(v) => void a.setReduceMotion(v)} /></Row>

      <Section title="PLAYBACK" />
      <Row title="Playback speed" sub={`Currently ${pb.speed}×`}>
        <Select label="Playback speed" value={pb.speed} options={[0.75, 1, 1.25, 1.5, 2].map((v) => ({ value: v, label: `${v}×` }))} onChange={(v) => void a.setPlayback({ speed: v })} />
      </Row>
      <Row title="ReplayGain normalization" sub="Balance track loudness using ReplayGain tags. Peak limiting helps prevent clipping."><Toggle label="ReplayGain normalization" value={pb.replayGain} onChange={(v) => void a.setPlayback({ replayGain: v })} /></Row>
      {pb.replayGain ? (
        <View style={{ paddingLeft: 16 }}>
          <Row title="Gain mode" sub={pb.replayGainAlbum ? "Keep the loudness differences within an album." : "Normalize every track independently."}>
            <Select label="Gain mode" value={pb.replayGainAlbum ? "album" : "track"} options={[{ value: "track", label: "Track" }, { value: "album", label: "Album" }]} onChange={(v) => void a.setPlayback({ replayGainAlbum: v === "album" })} />
          </Row>
          <Row title="Preamp" sub={`${pb.replayGainPreampDb} dB`}>
            <Select label="Preamp" value={pb.replayGainPreampDb} options={[-6, -3, 0, 3].map((v) => ({ value: v, label: `${v > 0 ? "+" : ""}${v} dB` }))} onChange={(v) => void a.setPlayback({ replayGainPreampDb: v })} />
          </Row>
        </View>
      ) : null}
      <Row title="Play next track automatically" sub="Continue through the queue when a track ends."><Toggle label="Play next track automatically" value={pb.autoAdvance} onChange={(v) => void a.setPlayback({ autoAdvance: v })} /></Row>

      <Section title="LIBRARY" />
      {svc.localMusic ? (
        <View>
          <Row title="Music folders" sub={`${tracks.length} tracks from ${folders.length} folder${folders.length === 1 ? "" : "s"}${scan.running ? ` · scanning ${scan.done}/${scan.total || "…"}` : ""}`}>
            {folders.length ? <IconButton icon="refresh" label="Rescan music folders" onPress={() => void a.rescanLocal()} /> : null}
            <Chip icon="folder" label="Add folder" onPress={() => void a.addLocalFolder()} />
          </Row>
          {folders.map((f) => <Row key={f.id} title={f.name}><IconButton icon="close" color={c.muted} label={`Remove folder ${f.name}`} onPress={() => void a.removeLocalFolder(f.id)} /></Row>)}
          {scan.errors.slice(0, 3).map((e, i) => <Text key={i} variant="caption" style={{ color: c.danger }}>{e}</Text>)}
        </View>
      ) : null}
      <Row title="Server connection" sub={creds ? `${creds.username} @ ${creds.baseUrl} · ${conn}` : "Connect to a Navidrome server"}>
        {!creds ? <IconButton icon="arrow-forward" label="Connect Navidrome" onPress={() => { nav.close(); nav.go("library"); }} /> : null}
      </Row>

      {offline ? (
        <>
          <Section title="DOWNLOADS" />
          <Row title={offline.count ? "Downloaded music" : "No downloads yet"} sub={`${offline.count} tracks · ${fmtBytes(offline.totalBytes)} on this device`} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {client ? <Chip icon="download" label="Download favorites" onPress={() => { const all = a.trackIndex(); void offline.downloadAll([...favorites].flatMap((id) => (all.get(id) && !id.startsWith("local:") && !offline.has(id) ? [all.get(id)!] : [])), client); }} /> : null}
            <Chip label="Cancel all" onPress={() => offline.cancelAll()} />
            <Chip label="Remove all downloads" tint={c.danger} onPress={() => void offline.removeAll()} />
          </View>
        </>
      ) : null}

      <Section title="SERVER SYNC" />
      <Row title="Sync playlists and favorites" sub="Keep them matched with your Navidrome server."><Toggle label="Sync playlists and favorites" value={sync} onChange={(v) => void a.setSyncEnabled(v)} /></Row>
      {sync ? <Row title="Sync now" sub={last ? (last.errors.length ? last.errors.join("; ") : `Synced · ${last.pushed} pushed, ${last.pulled} pulled`) : undefined}><Button title="Sync now" variant="outlined" loading={syncing} onPress={async () => { setSyncing(true); await a.sync(); setSyncing(false); }} /></Row> : null}
      <Row title="Scrobble listens" sub="Report plays to your server."><Toggle label="Scrobble listens" value={scrobble} onChange={(v) => void a.setScrobbleEnabled(v)} /></Row>
      <Field label="Device name" value={name} onChangeText={setName} onSubmitEditing={() => void a.setDeviceName(name)} onBlur={() => name.trim() !== deviceName && void a.setDeviceName(name)} />
      <Text style={{ marginTop: 6, fontSize: 10, color: c.muted }}>Shown to your other devices when you continue a queue here.</Text>

      {platform === "web" || platform === "desktop" ? (
        <>
          <Section title="KEYBOARD" />
          {SHORTCUTS.map(([k, d]) => <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 }}><Text variant="caption" style={{ color: c.lime }}>{k}</Text><Text variant="caption">{d}</Text></View>)}
        </>
      ) : null}

      <Section title="PERSONAL TASTE" />
      <Row title="Nava Flow" sub={`${Object.keys(fs.trackFeedback).length} rated tracks · ${fs.excluded.length + fs.hidden.length} hidden · ${artists.length} artists with feedback`} />
      {artists.map(([k, v]) => <Row key={k} title={k} sub={v <= -2 ? "Never" : v < 0 ? "Less" : "More"}><Chip label="Reset" onPress={() => void flow.setArtistFeedback(k, 0)} /></Row>)}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip label="Clear hidden tracks" onPress={() => void flow.clearHidden()} />
        <Chip label="Reset personal taste profile" onPress={() => void flow.resetTaste()} />
      </View>

      {creds ? <View style={{ marginTop: 16, alignItems: "flex-start" }}><Chip icon="logout" tint={c.danger} label="Disconnect server" onPress={() => { nav.close(); nav.go("library"); void a.signOut(); }} /></View> : null}
      <Text style={{ marginTop: 16, fontSize: 10, lineHeight: 16, color: c.muted }}>Nava · Your listening history stays on this device.</Text>
    </TitledBody>
  );
}
