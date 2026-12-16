import type { MusicTrack } from "@nava/shared";
import { Keys, type KeyValueStore } from "@nava/shared";
import type { NavidromeClient, ServerPlayQueue } from "@nava/api";
import { bannerFor, savePayload, type BannerDecision } from "@nava/core";
import type { PlayerController, PlayerState } from "@nava/player";

export interface HandoffBanner { fromName: string; changed: string; track: MusicTrack | null; positionMs: number }
interface SavedQueue { tracks: MusicTrack[]; index: number; positionMs: number }

export interface QueueSyncDeps {
  player: PlayerController; storage: KeyValueStore; client: () => NavidromeClient | null;
  ownTag: () => string;
  /** false while offline mode is on or Flow is active — nothing is saved to the server then. */
  canSaveToServer: () => boolean;
  debounceMs?: number; throttleMs?: number;
}

/** Same-device resume + cross-device handoff via Navidrome's play queue (see docs/superpowers/specs/2026-11-26-queue-handoff-design.md). */
export class QueueSync {
  banner: HandoffBanner | null = null;
  private active = false;                 // real local activity since launch / last accepted handoff
  private lastKey = "";
  private timer: ReturnType<typeof setTimeout> | null = null;
  private tick: ReturnType<typeof setInterval> | null = null;
  private pending: ServerPlayQueue | null = null;
  private listeners = new Set<() => void>();
  private unsub: () => void;
  private lastStatus: PlayerState["status"] = "idle";

  constructor(private d: QueueSyncDeps) {
    d.player.onActivity = () => { this.active = true; };
    this.unsub = d.player.subscribe((s) => this.onState(s));
  }
  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  private notify() { this.listeners.forEach((l) => l()); }
  dispose() { this.unsub(); if (this.timer) clearTimeout(this.timer); if (this.tick) clearInterval(this.tick); }
  get hadActivity() { return this.active; }

  // ---- same-device resume ------------------------------------------------
  async persistLocal() {
    const s = this.d.player.state; if (!s.track) return;
    const saved: SavedQueue = { tracks: s.queue.tracks, index: s.queue.index, positionMs: s.positionMs };
    await this.d.storage.set(Keys.queue, JSON.stringify(saved)).catch(() => {});
  }
  /** Restore queue, current track and position — paused. Returns true if something was restored. */
  async restoreLocal(): Promise<boolean> {
    try {
      const raw = await this.d.storage.get(Keys.queue); if (!raw) return false;
      const q = JSON.parse(raw) as SavedQueue;
      if (!Array.isArray(q.tracks) || !q.tracks.length) return false;
      await this.d.player.restore(q.tracks, Math.min(Math.max(q.index ?? 0, 0), q.tracks.length - 1), Math.max(0, q.positionMs ?? 0));
      return true;
    } catch { return false; }
  }

  // ---- saving to the server ----------------------------------------------
  private onState(s: PlayerState) {
    const key = `${s.track?.id ?? ""}|${s.queue.tracks.length}|${s.queue.tracks[0]?.id ?? ""}|${s.queue.shuffle}`;
    const statusChanged = s.status !== this.lastStatus;
    const paused = statusChanged && s.status === "paused";
    const playing = s.status === "playing";
    this.lastStatus = s.status;
    if (playing && !this.tick) this.tick = setInterval(() => void this.saveNow(), this.d.throttleMs ?? 30_000);
    if (!playing && this.tick) { clearInterval(this.tick); this.tick = null; }
    if (key !== this.lastKey || paused) { this.lastKey = key; this.schedule(); }
  }
  private schedule() {
    if (!this.active) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.saveNow(), this.d.debounceMs ?? 1500);
  }
  /** Fire-and-forget: never blocks the UI; failures are silent and never join the scrobble retry queue. */
  async saveNow(): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    await this.persistLocal();
    if (!this.active || !this.d.canSaveToServer()) return;
    const c = this.d.client(); if (!c) return;
    const s = this.d.player.state;
    const p = savePayload(s.queue.tracks, s.track?.id ?? null); if (!p) return;
    try { await c.savePlayQueue(p.ids, p.currentId, s.positionMs); } catch { /* offline: ignore */ }
  }
  /** App going to background / closing. */
  async onBackground() { await this.saveNow(); }

  // ---- checking the server -----------------------------------------------
  async check(): Promise<HandoffBanner | null> {
    const c = this.d.client(); if (!c || !this.d.canSaveToServer()) return null;
    let sq: ServerPlayQueue | null;
    try { sq = await c.getPlayQueue(); } catch { return null; }
    const seen = await this.d.storage.get(Keys.handoffSeen).catch(() => null);
    const st = this.d.player.state;
    const dec: BannerDecision = bannerFor({
      server: sq ? { currentId: sq.currentId, positionMs: sq.positionMs, changed: sq.changed, changedBy: sq.changedBy } : null,
      local: { currentId: st.track?.id ?? null, positionMs: st.positionMs }, ownTag: this.d.ownTag(), lastSeenChanged: seen,
    });
    if (!dec.show || !sq) { if (this.banner) { this.banner = null; this.notify(); } return null; }
    this.pending = sq;
    this.banner = { fromName: dec.fromName, changed: dec.changed, track: sq.tracks.find((t) => t.id === sq.currentId) ?? sq.tracks[0] ?? null, positionMs: sq.positionMs };
    this.notify();
    return this.banner;
  }
  /** Load the other device's queue here, paused at its position. This device's queue is untouched until now. */
  async accept() {
    const sq = this.pending; if (!sq) return;
    const idx = Math.max(0, sq.tracks.findIndex((t) => t.id === sq.currentId));
    await this.d.player.restore(sq.tracks, idx, sq.positionMs);
    await this.d.storage.set(Keys.handoffSeen, sq.changed).catch(() => {});
    this.active = false; this.pending = null; this.banner = null; this.notify();
    await this.persistLocal();
  }
  async dismiss() {
    const b = this.banner; if (!b) return;
    await this.d.storage.set(Keys.handoffSeen, b.changed).catch(() => {});
    this.pending = null; this.banner = null; this.notify();
  }
}
