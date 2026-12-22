import type { AudioEngine, EngineSnapshot, NowPlayingMeta, RemoteCommands } from "./engine";

/** The subset of HTMLAudioElement we use (so tests can fake it). */
export interface AudioElementLike {
  src: string; volume: number; playbackRate: number; currentTime: number; duration: number; paused: boolean;
  preload: string;
  play(): Promise<void>; pause(): void; load(): void; removeAttribute(n: string): void;
  addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void;
}
export interface MediaSessionLike {
  metadata: unknown; playbackState: string;
  setActionHandler(a: string, h: ((d?: { seekTime?: number }) => void) | null): void;
  setPositionState?(s: { duration: number; position: number; playbackRate: number }): void;
}

export interface HtmlEngineOptions {
  createAudio?: () => AudioElementLike;
  mediaSession?: MediaSessionLike | null;
  makeMetadata?: (m: NowPlayingMeta) => unknown;
}

const EVENTS = ["loadstart", "canplay", "playing", "pause", "ended", "error", "timeupdate", "durationchange", "waiting", "seeked"] as const;

/** Browser / Tauri-webview backend: HTMLAudioElement + Media Session (media keys, OS now-playing). */
export class HtmlAudioEngine implements AudioEngine {
  private a: AudioElementLike;
  private ms: MediaSessionLike | null;
  private l = new Set<(s: EngineSnapshot) => void>();
  private status: EngineSnapshot["status"] = "idle";
  private error?: string;
  private pendingStart: number | null = null;
  private handler = () => this.onEvent();
  private lastEvent = "";

  constructor(o: HtmlEngineOptions = {}) {
    this.a = (o.createAudio ?? (() => new Audio() as unknown as AudioElementLike))();
    this.a.preload = "auto";
    this.ms = o.mediaSession === undefined ? ((globalThis.navigator as { mediaSession?: MediaSessionLike } | undefined)?.mediaSession ?? null) : o.mediaSession;
    this.makeMetadata = o.makeMetadata ?? ((m) => (typeof MediaMetadata !== "undefined"
      ? new MediaMetadata({ title: m.title, artist: m.artist, album: m.album, artwork: m.artworkUrl ? [{ src: m.artworkUrl, sizes: "512x512" }] : [] }) : m));
    for (const e of EVENTS) this.a.addEventListener(e, () => { this.lastEvent = e; this.handler(); });
  }
  private makeMetadata: (m: NowPlayingMeta) => unknown;

  private onEvent() {
    const e = this.lastEvent;
    if (e === "loadstart" || e === "waiting") this.status = "loading";
    else if (e === "canplay") {
      if (this.pendingStart != null) { this.a.currentTime = this.pendingStart / 1000; this.pendingStart = null; }
      // A load that was never asked to play (restore/handoff) must settle as paused, not stay "loading".
      if (this.status === "loading" && this.a.paused === true) this.status = "paused";
    }
    else if (e === "playing") { if (this.a.paused !== true) this.status = "playing"; } // a stale queued "playing" event must not override a paused load()
    else if (e === "pause" && this.status !== "ended" && this.status !== "idle" && this.status !== "loading") this.status = "paused";
    else if (e === "ended") this.status = "ended";
    else if (e === "error") { this.status = "error"; this.error = "Playback failed"; }
    this.emit();
    if (this.ms?.setPositionState && Number.isFinite(this.a.duration) && this.a.duration > 0 && e === "timeupdate") {
      try { this.ms.setPositionState({ duration: this.a.duration, position: Math.min(this.a.currentTime, this.a.duration), playbackRate: this.a.playbackRate || 1 }); } catch { /* ignore invalid state */ }
    }
  }
  private snap(): EngineSnapshot {
    return { status: this.status, positionMs: Math.round((this.a.currentTime || 0) * 1000), durationMs: Number.isFinite(this.a.duration) ? Math.round(this.a.duration * 1000) : 0, error: this.error };
  }
  private emit() { const s = this.snap(); this.l.forEach((f) => f(s)); if (this.ms) this.ms.playbackState = this.status === "playing" ? "playing" : this.status === "idle" ? "none" : "paused"; }

  async load(url: string, o: { autoplay: boolean; startMs?: number }) {
    this.error = undefined;
    this.status = "loading";
    this.pendingStart = o.startMs && o.startMs > 0 ? o.startMs : null;
    this.a.src = url;
    this.a.load();
    this.emit();
    if (o.autoplay) {
      try { await this.a.play(); } catch (e) {
        // Autoplay policy rejections are not fatal; the user can press play.
        if ((e as Error).name === "NotAllowedError") { this.status = "paused"; } else { this.status = "error"; this.error = (e as Error).message; }
        this.emit();
      }
    } else { this.status = "paused"; this.emit(); }
  }
  async play() { try { await this.a.play(); } catch (e) { this.status = "error"; this.error = (e as Error).message; this.emit(); } }
  async pause() { this.a.pause(); }
  async stop() { this.a.pause(); this.a.removeAttribute("src"); this.a.load(); this.status = "idle"; this.emit(); }
  async seek(ms: number) { this.a.currentTime = ms / 1000; this.emit(); }
  setVolume(v: number) { this.a.volume = Math.min(1, Math.max(0, v)); }
  setRate(r: number) { this.a.playbackRate = r; }
  setNowPlaying(m: NowPlayingMeta | null) { if (this.ms) this.ms.metadata = m ? this.makeMetadata(m) : null; }
  setRemoteCommands(c: RemoteCommands | null) {
    if (!this.ms) return;
    const set = (n: string, h: ((d?: { seekTime?: number }) => void) | null) => { try { this.ms!.setActionHandler(n, h); } catch { /* unsupported action */ } };
    set("play", c && (() => c.play())); set("pause", c && (() => c.pause()));
    set("nexttrack", c && (() => c.next())); set("previoustrack", c && (() => c.previous()));
    set("seekto", c && ((d) => { if (d?.seekTime != null) c.seek(d.seekTime * 1000); }));
    set("stop", c && (() => c.stop()));
  }
  /**
   * Opens the browser's own device picker, so this player can send its sound to a Chromecast, an AirPlay speaker or a TV.
   * Null where the browser has none (Firefox, most Linux webviews). Chrome and Edge use the Remote Playback API, Safari its AirPlay picker.
   */
  castPicker(): (() => Promise<void>) | null {
    const a = this.a as unknown as { remote?: { prompt(): Promise<void> }; webkitShowPlaybackTargetPicker?: () => void; disableRemotePlayback?: boolean };
    if (!a.remote?.prompt && !a.webkitShowPlaybackTargetPicker) return null;
    a.disableRemotePlayback = false;
    return async () => {
      try {
        if (a.remote?.prompt) await a.remote.prompt();
        else a.webkitShowPlaybackTargetPicker!();
      } catch { /* closed without choosing, or no device nearby */ }
    };
  }
  subscribe(f: (s: EngineSnapshot) => void) { this.l.add(f); return () => { this.l.delete(f); }; }
  dispose() { this.a.pause(); this.l.clear(); }
}
