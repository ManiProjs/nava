import { Platform } from "react-native";
import { isRunningInExpoGo } from "expo";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from "expo-audio";
import type { AudioEngine, EngineSnapshot, NowPlayingMeta, RemoteCommands } from "@nava/player";

/**
 * iOS/Android backend on expo-audio.
 * - Background audio: `shouldPlayInBackground` + config plugin (app.json) + setActiveForLockScreen (required on Android,
 *   otherwise the OS stops audio after ~3 min).
 * - Lock-screen transport: expo-audio exposes play/pause/seek natively. Next/previous are NOT exposed by expo-audio's
 *   lock-screen controls (see docs/migration/04-AUDIO.md), so `RemoteCommands.next/previous` are only reachable in-app.
 */
export class ExpoAudioEngine implements AudioEngine {
  private p: AudioPlayer | null = null;
  private sub: { remove(): void } | null = null;
  private l = new Set<(s: EngineSnapshot) => void>();
  private status: EngineSnapshot["status"] = "idle";
  private startMs: number | null = null;
  private meta: NowPlayingMeta | null = null;
  private volume = 1;
  private rate = 1;
  private ended = false;
  private ready: Promise<void>;

  constructor() {
    this.ready = setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: "doNotMix" }).catch(() => {});
  }

  private emit(positionMs: number, durationMs: number, error?: string) { const s: EngineSnapshot = { status: this.status, positionMs, durationMs, error }; this.l.forEach((f) => f(s)); }

  private onStatus = (s: AudioStatus) => {
    const durationMs = Math.round((s.duration || 0) * 1000);
    const positionMs = Math.round((s.currentTime || 0) * 1000);
    if (s.didJustFinish && !this.ended) { this.ended = true; this.status = "ended"; return this.emit(durationMs, durationMs); }
    if (this.ended) return;
    if (s.isLoaded && this.startMs != null) {
      const at = this.startMs; this.startMs = null;
      void this.p?.seekTo(at / 1000);
    }
    this.status = !s.isLoaded ? "loading" : s.playing ? "playing" : s.isBuffering && this.status === "playing" ? "loading" : this.status === "loading" ? "paused" : "paused";
    this.emit(positionMs, durationMs);
  };

  async load(url: string, o: { autoplay: boolean; startMs?: number }) {
    await this.ready;
    this.ended = false; this.status = "loading"; this.startMs = o.startMs && o.startMs > 0 ? o.startMs : null;
    try {
      if (!this.p) {
        this.p = createAudioPlayer({ uri: url }, { updateInterval: 500 });
        this.sub = this.p.addListener("playbackStatusUpdate", this.onStatus);
      } else this.p.replace({ uri: url });
      this.p.volume = this.volume; this.p.setPlaybackRate(this.rate);
      if (o.autoplay) this.p.play();
      this.emit(o.startMs ?? 0, 0);
      this.applyLockScreen();
    } catch (e) { this.status = "error"; this.emit(0, 0, (e as Error).message); }
  }
  /** Expo Go on Android ships without expo-audio's playback service; asking for it only logs an error. */
  private hasLockScreen() { return !(Platform.OS === "android" && isRunningInExpoGo()); }
  private applyLockScreen() {
    if (!this.p || !this.meta || !this.hasLockScreen()) return;
    this.p.setActiveForLockScreen(true, { title: this.meta.title, artist: this.meta.artist, albumTitle: this.meta.album, artworkUrl: this.meta.artworkUrl ?? undefined });
  }
  async play() { this.p?.play(); }
  async pause() { this.p?.pause(); }
  async stop() { this.p?.pause(); if (this.hasLockScreen()) this.p?.clearLockScreenControls(); this.status = "idle"; this.emit(0, 0); }
  async seek(ms: number) { await this.p?.seekTo(ms / 1000); }
  setVolume(v: number) { this.volume = v; if (this.p) this.p.volume = v; }
  setRate(r: number) { this.rate = r; this.p?.setPlaybackRate(r); }
  setNowPlaying(m: NowPlayingMeta | null) {
    this.meta = m;
    if (!this.hasLockScreen()) return;
    if (!m) this.p?.clearLockScreenControls(); else if (this.p) this.p.updateLockScreenMetadata({ title: m.title, artist: m.artist, albumTitle: m.album, artworkUrl: m.artworkUrl ?? undefined });
  }
  setRemoteCommands(_c: RemoteCommands | null) { /* handled natively by expo-audio lock-screen controls (play/pause/seek) */ }
  subscribe(f: (s: EngineSnapshot) => void) { this.l.add(f); return () => { this.l.delete(f); }; }
  dispose() { this.sub?.remove(); this.p?.remove(); this.p = null; this.l.clear(); }
}
