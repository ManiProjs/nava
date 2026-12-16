import { expect, test } from "bun:test";
import { MemoryStore, Keys, type MusicTrack } from "@nava/shared";
import { PlayerController, type AudioEngine, type EngineSnapshot, type RemoteCommands } from "@nava/player";
import { FlowSession } from "../src/flow";

const T = (id: string, artist: string): MusicTrack => ({ id, title: id, artist, album: artist + " LP", genre: "g", duration: 100 });
const lib = ["A", "B", "C", "D", "E", "F"].flatMap((a) => [1, 2, 3, 4].map((n) => T(a + n, a)));
class Eng implements AudioEngine {
  l = new Set<(s: EngineSnapshot) => void>(); snap: EngineSnapshot = { status: "idle", positionMs: 0, durationMs: 0 };
  emit(p: Partial<EngineSnapshot>) { this.snap = { ...this.snap, ...p }; this.l.forEach((f) => f(this.snap)); }
  async load(_u: string, o: { autoplay: boolean; startMs?: number }) { this.emit({ status: o.autoplay ? "playing" : "paused", positionMs: o.startMs ?? 0 }); }
  async play() {} async pause() {} async stop() {} async seek() {} setVolume() {} setRate() {} setNowPlaying() {} setRemoteCommands(_: RemoteCommands | null) {}
  subscribe(f: (s: EngineSnapshot) => void) { this.l.add(f); return () => { this.l.delete(f); }; } dispose() {}
}
function mk() {
  const storage = new MemoryStore(); const player = new PlayerController(new Eng(), { resolve: (t) => ({ url: t.id, offline: false }), artwork: () => null }, {}, () => 0.5);
  const flow = new FlowSession(player, () => ({ tracks: lib, history: [], favoriteIds: new Set(), nowMillis: 0, seed: 1 }), storage, () => new Map(lib.map((t) => [t.id, t])), 10);
  player.onTrackStart = (t) => void flow.onTrackChanged(t);
  return { storage, player, flow };
}

test("start fills a queue and tops it up as tracks play", async () => {
  const { player, flow } = mk();
  expect(await flow.start()).toBe(true);
  expect(player.state.queue.tracks.length).toBe(10);
  const first = player.state.track!.id;
  for (let i = 0; i < 6; i++) await player.next();
  await new Promise((r) => setTimeout(r, 10));
  expect(player.state.queue.tracks.length).toBeGreaterThan(10);
  expect(flow.state.playedIds).toContain(first);
});

test("excludeCurrent: never plays that track again, persists, skips", async () => {
  const { player, flow, storage } = mk(); await flow.start();
  const bad = player.state.track!.id; await flow.excludeCurrent();
  expect(player.state.track!.id).not.toBe(bad);
  flow.refreshQueue(); expect(player.state.queue.tracks.some((t, i) => i > 0 && t.id === bad)).toBe(false);
  expect(JSON.parse((await storage.get(Keys.flowExcluded))!)).toEqual([bad]);
});

test("'never this artist' drops the artist; feedback persists and reloads", async () => {
  const { player, flow, storage } = mk(); await flow.start();
  await flow.setArtistFeedback("B", -2); await flow.setTrackFeedback("A1", 2);
  expect(player.state.queue.tracks.slice(1).some((t) => t.artist === "B")).toBe(false);
  const { flow: f2 } = mk(); (f2 as any).storage = storage; await f2.load();
  expect(f2.state.artistFeedback).toEqual({ b: -2 }); expect(f2.state.trackFeedback.A1).toBe(2);
  await f2.resetTaste(); expect(f2.state.artistFeedback).toEqual({});
});

test("protected tracks survive a queue refresh; regenerate swaps a track", async () => {
  const { player, flow } = mk(); await flow.start();
  const up = player.state.queue.tracks[3]!; await flow.toggleProtected(up.id); flow.refreshQueue();
  expect(player.state.queue.tracks[1]!.id).toBe(up.id);
  const before = player.state.queue.tracks[2]!.id; await flow.regenerateAt(2);
  expect(player.state.queue.tracks[2]!.id).not.toBe(before);
});

test("session saved and resumed paused at position", async () => {
  const { player, flow, storage } = mk(); await flow.start(); await player.next();
  const id = player.state.track!.id; (player as any).snap = { ...(player as any).snap, positionMs: 42_000 }; await flow.saveSession();
  const m = mk(); (m.flow as any).storage = storage; await m.flow.load();
  expect(m.flow.state.resume).toEqual({ trackId: id, positionMs: 42_000 });
  await m.flow.resume(); expect(m.player.state.track!.id).toBe(id); expect(m.player.state.status).toBe("paused"); expect(m.player.state.positionMs).toBe(42_000);
});

test("start returns false when nothing is available", async () => {
  const storage = new MemoryStore(); const player = new PlayerController(new Eng(), { resolve: () => null, artwork: () => null });
  expect(await new FlowSession(player, () => ({ tracks: [], history: [], favoriteIds: new Set() }), storage, () => new Map()).start()).toBe(false);
});

test("preview lists first picks without starting a session or playing", () => {
  const { player, flow } = mk();
  expect(flow.preview(5).length).toBe(5);
  expect(flow.state.active).toBe(false);
  expect(player.state.track).toBeNull();
});

test("start plays the picks that were on screen first, then fills the queue without repeating them", async () => {
  const { player, flow } = mk();
  const shown = [lib[9]!, lib[2]!, lib[17]!];
  expect(await flow.start(shown)).toBe(true);
  const ids = player.state.queue.tracks.map((t) => t.id);
  expect(ids.slice(0, 3)).toEqual(shown.map((t) => t.id));
  expect(ids.length).toBe(10);
  expect(new Set(ids).size).toBe(10);
});
