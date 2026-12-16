export type ScrobbleSignal = "none" | "submit" | "restart";

/** Counts real listening time. A listen = track > 30s and heard half or 4 min, whichever first. */
export class ScrobbleTracker {
  id: string | null = null;
  private durationSeconds = 0;
  startedAt: number | null = null;
  private listenedMs = 0;
  private last: number | null = null;
  submitted = false;

  start(id: string, durationSeconds: number, startedAtMs: number): void {
    this.id = id; this.durationSeconds = durationSeconds; this.startedAt = startedAtMs;
    this.listenedMs = 0; this.last = 0; this.submitted = false;
  }
  stop(): void { this.id = null; this.last = null; }
  private get thresholdMs() { return Math.min(this.durationSeconds * 500, 4 * 60_000); }
  get eligible() { return this.id !== null && this.durationSeconds > 30; }

  /** Feed playback position (ms) ticks while playing. */
  update(positionMs: number, nowMs: number): ScrobbleSignal {
    if (this.id === null) return "none";
    const last = this.last;
    this.last = positionMs;
    if (last === null) return "none";
    const delta = positionMs - last;
    if (this.submitted && this.durationSeconds > 0 && delta < -((this.durationSeconds >> 1) * 1000) && positionMs < 5000) {
      this.start(this.id, this.durationSeconds, nowMs);
      return "restart";
    }
    if (delta > 0 && delta <= 2000) this.listenedMs += delta;
    if (!this.submitted && this.eligible && this.listenedMs >= this.thresholdMs) {
      this.submitted = true;
      return "submit";
    }
    return "none";
  }
}

export interface PendingScrobble { id: string; t: number }

/** Durable list of undelivered listens. */
export class ScrobbleQueue {
  private items: PendingScrobble[];
  private flushing = false;
  constructor(initial: PendingScrobble[] = [], readonly maxLength = 500) { this.items = [...initial]; }
  get length() { return this.items.length; }
  get list(): readonly PendingScrobble[] { return this.items; }
  add(s: PendingScrobble) {
    this.items.push(s);
    if (this.items.length > this.maxLength) this.items.splice(0, this.items.length - this.maxLength);
  }
  /** Oldest-first. Transient failure stops the flush; permanent rejection drops that listen. */
  async flush(submit: (id: string, timeMs: number) => Promise<void>, isTransient: (e: unknown) => boolean): Promise<number> {
    if (this.flushing) return 0;
    this.flushing = true;
    let delivered = 0;
    try {
      while (this.items.length) {
        const next = this.items[0]!;
        try { await submit(next.id, next.t); this.items.shift(); delivered++; }
        catch (e) { if (isTransient(e)) break; this.items.shift(); }
      }
    } finally { this.flushing = false; }
    return delivered;
  }
  encode(): string { return JSON.stringify(this.items); }
  static decode(raw: string | null): ScrobbleQueue {
    if (!raw) return new ScrobbleQueue();
    try {
      const v = JSON.parse(raw);
      if (!Array.isArray(v)) return new ScrobbleQueue();
      return new ScrobbleQueue(v.filter((x) => x && typeof x.id === "string" && typeof x.t === "number"));
    } catch { return new ScrobbleQueue(); }
  }
}
