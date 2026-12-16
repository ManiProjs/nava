import { expect, setSystemTime, test } from "bun:test";
import type { MusicTrack } from "@nava/shared";
import {
  type AudioEngine, type EngineSnapshot, type RemoteCommands, PlayerController, emptyQueue, setQueue, nextIndex, prevIndex,
  setShuffle, removeAt, move, playNext, enqueue, cycleRepeat,
} from "../src";

const T = (id: string, d = 100): MusicTrack => ({ id, title: id, artist: "A", album: "B", genre: "", duration: d });
const ids = (n: number) => Array.from({ length: n }, (_, i) => T("t" + i));

class FakeEngine implements AudioEngine {
  loaded: string[] = []; vol = 1; rate = 1; meta: unknown = null; remote: RemoteCommands | null = null;
  private l = new Set<(s: EngineSnapshot) => void>();
  snap: EngineSnapshot = { status: "idle", positionMs: 0, durationMs: 0 };
  failUrls = new Set<string>();
  emit(p: Partial<EngineSnapshot>) { this.snap = { ...this.snap, ...p }; this.l.forEach((f) => f(this.snap)); }
  async load(url: string, o: { autoplay: boolean }) { this.loaded.push(url); this.emit({ status: this.failUrls.has(url) ? "error" : o.autoplay ? "playing" : "paused", positionMs: 0 }); }
  async play() { this.emit({ status: "playing" }); } async pause() { this.emit({ status: "paused" }); } async stop() { this.emit({ status: "idle" }); }
  async seek(ms: number) { this.emit({ positionMs: ms }); }
  setVolume(v: number) { this.vol = v; } setRate(r: number) { this.rate = r; }
  setNowPlaying(m: unknown) { this.meta = m; } setRemoteCommands(c: RemoteCommands | null) { this.remote = c; }
  subscribe(f: (s: EngineSnapshot) => void) { this.l.add(f); return () => this.l.delete(f); } dispose() {}
}
const resolver = { resolve: (t: MusicTrack) => ({ url: "u:" + t.id, offline: false }), artwork: () => null };

test("queue: next/prev with repeat modes", () => {
  let q = setQueue(emptyQueue(), ids(3), 2);
  expect(nextIndex(q, false)).toBeNull();
  q = cycleRepeat(q); // all
  expect(nextIndex(q, false)).toBe(0);
  q = cycleRepeat(q); // one
  expect(nextIndex(q, true)).toBe(2);
  expect(nextIndex(q, false)).toBeNull();
  expect(prevIndex(setQueue(emptyQueue(), ids(3), 0))).toBe(0);
});

test("shuffle keeps current first and visits every track exactly once", () => {
  let q = setQueue(emptyQueue(), ids(8), 3);
  q = setShuffle(q, true, () => 0.3);
  expect(q.order[0]).toBe(3);
  expect([...q.order].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  const seen = [q.index]; let n = nextIndex(q, false);
  while (n != null) { seen.push(n); q = { ...q, index: n }; n = nextIndex(q, false); }
  expect(seen).toHaveLength(8);
});

test("queue edits keep the current track", () => {
  let q = setQueue(emptyQueue(), ids(5), 2);
  q = removeAt(q, 0); expect(q.index).toBe(1); expect(q.tracks[q.index]!.id).toBe("t2");
  q = move(q, 0, 3); expect(q.tracks[q.index]!.id).toBe("t2");
  q = playNext(q, T("x")); expect(q.tracks[q.index + 1]!.id).toBe("x");
  expect(nextIndex(q, false)).toBe(q.index + 1);
  q = enqueue(q, T("end")); expect(q.tracks.at(-1)!.id).toBe("end");
  expect([...q.order].sort((a, b) => a - b)).toEqual(q.tracks.map((_, i) => i));
});

test("controller plays, auto-advances on end, repeat-one replays", async () => {
  const e = new FakeEngine(); const c = new PlayerController(e, resolver);
  await c.playQueue(ids(3), 0);
  expect(e.loaded).toEqual(["u:t0"]);
  e.emit({ status: "ended" }); await Promise.resolve(); await Promise.resolve();
  expect(c.state.track!.id).toBe("t1");
  c.setRepeat("one");
  e.emit({ status: "ended" }); await new Promise((r) => setTimeout(r, 0));
  expect(e.loaded.at(-1)).toBe("u:t1");
  expect(c.state.track!.id).toBe("t1");
});

test("previous restarts after 3s, otherwise goes back; media-session commands wired", async () => {
  const e = new FakeEngine(); const c = new PlayerController(e, resolver);
  await c.playQueue(ids(3), 1);
  e.emit({ positionMs: 5000, durationMs: 100000 });
  await c.previous(); expect(e.snap.positionMs).toBe(0); expect(c.state.track!.id).toBe("t1");
  await c.previous(); expect(c.state.track!.id).toBe("t0");
  e.remote!.next(); await new Promise((r) => setTimeout(r, 0));
  expect(c.state.track!.id).toBe("t1");
  expect((e.meta as { title: string }).title).toBe("t1");
});

test("unplayable tracks are skipped but the loop terminates", async () => {
  const e = new FakeEngine(); e.failUrls = new Set(["u:t1", "u:t2"]);
  const c = new PlayerController(e, resolver);
  await c.playQueue(ids(4), 0);
  e.emit({ status: "ended" }); await new Promise((r) => setTimeout(r, 5));
  expect(c.state.track!.id).toBe("t3");
  const all = new FakeEngine(); all.failUrls = new Set(ids(3).map((t) => "u:" + t.id));
  const c2 = new PlayerController(all, resolver);
  await c2.playQueue(ids(3), 0); await new Promise((r) => setTimeout(r, 5));
  expect(all.loaded.length).toBeLessThanOrEqual(3);
  expect(c2.state.status).toBe("error");
});

test("restore loads paused at position; replay gain sets volume", async () => {
  const e = new FakeEngine(); const c = new PlayerController(e, resolver, { replayGainEnabled: true });
  const t = { ...T("g"), trackGainDb: -6 };
  await c.restore([t, T("h")], 0, 42_000);
  expect(e.snap.status).toBe("paused");
  expect(e.vol).toBeCloseTo(0.501, 2);
});

test("state snapshot is referentially stable until something changes (useSyncExternalStore contract)", async () => {
  const e = new FakeEngine(); const c = new PlayerController(e, resolver);
  expect(c.state).toBe(c.state);
  await c.playQueue(ids(2), 0);
  const a = c.state; expect(c.state).toBe(a);
  e.emit({ positionMs: 1000 }); expect(c.state).not.toBe(a); expect(c.state.positionMs).toBe(1000);
});

test("sleep timer pauses at its deadline, even if the JS timer was held back, and can be cancelled", async () => {
  const e = new FakeEngine(); const c = new PlayerController(e, resolver);
  await c.playQueue(ids(2), 0);
  setSystemTime(new Date(1_000_000));
  c.setSleepTimer(15);
  expect(c.state.sleep).toEqual({ kind: "at", at: 1_000_000 + 15 * 60_000, minutes: 15 });
  e.emit({ positionMs: 1000 }); expect(c.state.status).toBe("playing");
  setSystemTime(new Date(1_000_000 + 15 * 60_000));
  e.emit({ positionMs: 2000 }); await new Promise((r) => setTimeout(r, 0));
  expect(c.state.status).toBe("paused");
  expect(c.state.sleep).toBeNull();
  c.setSleepTimer(15); c.setSleepTimer(null); expect(c.state.sleep).toBeNull();
  setSystemTime();
});

test("sleep at end of track stops there and leaves the next song ready, paused", async () => {
  const e = new FakeEngine(); const c = new PlayerController(e, resolver);
  await c.playQueue(ids(2), 0);
  c.setSleepTimer("track");
  e.emit({ status: "ended" }); await new Promise((r) => setTimeout(r, 0));
  expect(c.state.track!.id).toBe("t1");
  expect(c.state.status).toBe("paused");
  expect(c.state.sleep).toBeNull();
});
