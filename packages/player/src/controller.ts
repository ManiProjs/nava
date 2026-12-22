import type { MusicTrack } from "@nava/shared";
import {
  type QueueState, type RepeatMode, current, cycleRepeat, emptyQueue, enqueue, jump, move, nextIndex, playNext,
  prevIndex, removeAt, setQueue, setRepeat, setShuffle,
} from "./queue";
import { type AudioEngine, type EngineSnapshot, type PlayerSettings, type SourceResolver, defaultPlayerSettings, volumeFor } from "./engine";

/** Stop at a time of day, or when the current song finishes. */
export type SleepTimer = { kind: "at"; at: number; minutes: number } | { kind: "track" } | null;
export interface PlayerState extends EngineSnapshot { queue: QueueState; track: MusicTrack | null; sleep: SleepTimer }

/** Restart-vs-previous threshold: pressing previous after 3s restarts the track. */
const RESTART_AFTER_MS = 3000;

/** Orchestrates queue + engine + OS media controls. Platform-agnostic and unit-tested with a fake engine. */
export class PlayerController {
  private q: QueueState = emptyQueue();
  private snap: EngineSnapshot = { status: "idle", positionMs: 0, durationMs: 0 };
  private listeners = new Set<(s: PlayerState) => void>();
  private unsub: () => void;
  private settings: PlayerSettings;
  private handlingEnd = false;
  private playToken = 0;
  /** Consecutive unplayable tracks skipped; prevents an infinite skip loop. */
  private failures = 0;
  private sleep: SleepTimer = null;
  private sleepHandle: ReturnType<typeof setTimeout> | null = null;
  onTrackStart?: (t: MusicTrack) => void;
  /** Fired for real user-driven changes (play, seek, skip, queue edits) — NOT for restore() or engine ticks. */
  onActivity?: () => void;
  onProgress?: (positionMs: number, t: MusicTrack) => void;

  constructor(private engine: AudioEngine, private resolver: SourceResolver, settings: Partial<PlayerSettings> = {}, private rnd: () => number = Math.random) {
    this.settings = { ...defaultPlayerSettings, ...settings };
    this.unsub = engine.subscribe((s) => this.onEngine(s));
    engine.setRemoteCommands({
      play: () => void this.play(), pause: () => void this.pause(), next: () => void this.next(),
      previous: () => void this.previous(), seek: (ms) => void this.seek(ms), stop: () => void this.stop(),
    });
  }

  private cache: PlayerState | null = null;
  /** Referentially stable between changes (required by React's useSyncExternalStore). */
  get state(): PlayerState {
    const c = this.cache;
    if (c && c.queue === this.q && c.status === this.snap.status && c.positionMs === this.snap.positionMs && c.durationMs === this.snap.durationMs && c.error === this.snap.error && c.sleep === this.sleep) return c;
    return (this.cache = { ...this.snap, queue: this.q, track: current(this.q), sleep: this.sleep });
  }
  subscribe(l: (s: PlayerState) => void): () => void { this.listeners.add(l); return () => this.listeners.delete(l); }
  private emit() { const s = this.state; this.listeners.forEach((l) => l(s)); }

  private onEngine(s: EngineSnapshot) {
    const prev = this.snap.status;
    this.snap = s;
    const t = current(this.q);
    if (t && s.status === "playing") { this.failures = 0; this.onProgress?.(s.positionMs, t); }
    if (this.sleep?.kind === "at" && Date.now() >= this.sleep.at) void this.fallAsleep();
    if (s.status === "ended" && prev !== "ended") void this.handleEnded();
    else if (s.status === "error" && prev !== "error") void this.handleError();
    this.emit();
  }

  private async handleEnded() {
    if (this.handlingEnd) return;
    this.handlingEnd = true;
    try {
      if (this.sleep?.kind === "track") {
        this.setSleepTimer(null);
        const following = nextIndex(this.q, false);
        if (following != null) await this.playIndex(following, { autoplay: false });
        return;
      }
      if (!this.settings.autoAdvance) { this.engine.setNowPlaying(null); return; }
      const n = nextIndex(this.q, true);
      if (n == null) { this.engine.setNowPlaying(null); return; }
      await this.playIndex(n);
    } finally { this.handlingEnd = false; }
  }

  private async handleError() {
    this.failures++;
    if (this.failures >= Math.min(this.q.tracks.length, 5)) return; // give up; surface error state
    const n = nextIndex(this.q, false);
    if (n != null) await this.playIndex(n);
  }

  /** Minutes from now, "track" for the end of this song, or null to cancel. */
  setSleepTimer(v: number | "track" | null) {
    if (this.sleepHandle) clearTimeout(this.sleepHandle);
    this.sleepHandle = null;
    this.sleep = v == null ? null : v === "track" ? { kind: "track" } : { kind: "at", at: Date.now() + v * 60_000, minutes: v };
    if (typeof v === "number") this.sleepHandle = setTimeout(() => void this.fallAsleep(), v * 60_000);
    this.emit();
  }
  private async fallAsleep() {
    this.setSleepTimer(null);
    await this.pause();
  }

  async playQueue(tracks: MusicTrack[], startIndex = 0): Promise<void> {
    this.onActivity?.();
    this.q = setQueue(this.q, tracks, startIndex, this.rnd);
    await this.playIndex(this.q.index);
  }

  private async playIndex(i: number, opts: { autoplay?: boolean; startMs?: number } = {}): Promise<void> {
    this.q = jump(this.q, i);
    const t = current(this.q);
    if (!t) return;
    const token = ++this.playToken;
    const src = await this.resolver.resolve(t);
    if (token !== this.playToken) return; // a newer play request superseded this one
    if (!src) { this.snap = { status: "error", positionMs: 0, durationMs: 0, error: "No playable source" }; this.emit(); return handleSkip(this); }
    this.engine.setVolume(volumeFor(t, this.settings));
    this.engine.setRate(this.settings.rate);
    this.engine.setNowPlaying({ title: t.title, artist: t.artist, album: t.album, artworkUrl: this.resolver.artwork(t), durationMs: t.duration * 1000 });
    this.snap = { status: "loading", positionMs: opts.startMs ?? 0, durationMs: t.duration * 1000 };
    this.emit();
    this.onTrackStart?.(t);
    await this.engine.load(src.url, { autoplay: opts.autoplay ?? true, startMs: opts.startMs });
  }

  /** Restore a saved queue paused at a position (same-device resume / handoff). */
  async restore(tracks: MusicTrack[], index: number, positionMs: number): Promise<void> {
    this.q = setQueue(this.q, tracks, index, this.rnd);
    await this.playIndex(this.q.index, { autoplay: false, startMs: positionMs });
  }

  async play() { this.onActivity?.(); await this.engine.play(); }
  async pause() { this.onActivity?.(); await this.engine.pause(); }
  async toggle() { return this.snap.status === "playing" ? this.pause() : this.play(); }
  async stop() { await this.engine.stop(); this.engine.setNowPlaying(null); }
  async seek(ms: number) { this.onActivity?.(); await this.engine.seek(Math.max(0, Math.min(ms, this.snap.durationMs || ms))); }
  async next() { this.onActivity?.(); const n = nextIndex(this.q, false); if (n != null) await this.playIndex(n); }
  async previous() {
    this.onActivity?.();
    if (this.snap.positionMs > RESTART_AFTER_MS) return this.seek(0);
    const p = prevIndex(this.q);
    if (p != null) await this.playIndex(p);
  }
  async playAt(i: number) { this.onActivity?.(); await this.playIndex(i); }

  /** Replace everything after the current track (Flow regeneration). */
  replaceUpcoming(tracks: MusicTrack[]) {
    const cur = current(this.q);
    const list = cur ? [cur, ...tracks] : tracks;
    this.q = { ...this.q, tracks: list, index: list.length ? 0 : -1, order: list.map((_, i) => i) };
    if (this.q.shuffle) this.q = setShuffle(this.q, true, this.rnd);
    this.emit();
  }
  appendTracks(tracks: MusicTrack[]) { for (const t of tracks) this.q = enqueue(this.q, t); this.emit(); }
  replaceAt(i: number, t: MusicTrack) {
    if (i < 0 || i >= this.q.tracks.length) return;
    const tracks = [...this.q.tracks]; tracks[i] = t; this.q = { ...this.q, tracks }; this.emit();
  }
  setShuffle(on: boolean) { this.onActivity?.(); this.q = setShuffle(this.q, on, this.rnd); this.emit(); }
  setRepeat(m: RepeatMode) { this.q = setRepeat(this.q, m); this.emit(); }
  cycleRepeat() { this.q = cycleRepeat(this.q); this.emit(); }
  playNext(t: MusicTrack) { this.onActivity?.(); this.q = playNext(this.q, t); this.emit(); }
  /** A whole album or playlist right after the current song, in its own order. */
  playNextAll(ts: MusicTrack[]) { this.onActivity?.(); for (const t of [...ts].reverse()) this.q = playNext(this.q, t); this.emit(); }
  enqueue(t: MusicTrack) { this.onActivity?.(); this.q = enqueue(this.q, t); this.emit(); }
  move(from: number, to: number) { this.onActivity?.(); this.q = move(this.q, from, to); this.emit(); }
  async removeAt(i: number) {
    this.onActivity?.();
    const wasCurrent = i === this.q.index;
    this.q = removeAt(this.q, i);
    if (wasCurrent && this.q.index >= 0) await this.playIndex(this.q.index); else if (wasCurrent) await this.stop();
    this.emit();
  }
  updateSettings(p: Partial<PlayerSettings>) {
    this.settings = { ...this.settings, ...p };
    const t = current(this.q);
    if (t) this.engine.setVolume(volumeFor(t, this.settings));
    this.engine.setRate(this.settings.rate);
  }
  dispose() { if (this.sleepHandle) clearTimeout(this.sleepHandle); this.unsub(); this.engine.setRemoteCommands(null); this.engine.dispose(); this.listeners.clear(); }
}

async function handleSkip(c: PlayerController) { await (c as unknown as { handleError(): Promise<void> }).handleError(); }
