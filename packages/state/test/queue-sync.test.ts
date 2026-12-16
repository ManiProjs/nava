import { expect, test } from "bun:test";
import { MemoryStore, Keys, type MusicTrack } from "@nava/shared";
import { PlayerController, type AudioEngine, type EngineSnapshot, type RemoteCommands } from "@nava/player";
import type { NavidromeClient, ServerPlayQueue } from "@nava/api";
import { QueueSync } from "../src/queue-sync";

const T = (id: string): MusicTrack => ({ id, title: id, artist: "A", album: "B", genre: "", duration: 100 });
class Eng implements AudioEngine {
  l = new Set<(s: EngineSnapshot) => void>(); snap: EngineSnapshot = { status: "idle", positionMs: 0, durationMs: 0 };
  emit(p: Partial<EngineSnapshot>) { this.snap = { ...this.snap, ...p }; this.l.forEach((f) => f(this.snap)); }
  async load(_u: string, o: { autoplay: boolean; startMs?: number }) { this.emit({ status: o.autoplay ? "playing" : "paused", positionMs: o.startMs ?? 0 }); }
  async play() { this.emit({ status: "playing" }); } async pause() { this.emit({ status: "paused" }); } async stop() {} async seek(ms: number) { this.emit({ positionMs: ms }); }
  setVolume() {} setRate() {} setNowPlaying() {} setRemoteCommands(_: RemoteCommands | null) {}
  subscribe(f: (s: EngineSnapshot) => void) { this.l.add(f); return () => { this.l.delete(f); }; } dispose() {}
}
function mk(o: { server?: ServerPlayQueue | null; canSave?: boolean; offline?: boolean } = {}) {
  const saves: { ids: string[]; cur: string; pos: number }[] = []; let server = o.server ?? null;
  const client = { savePlayQueue: async (ids: string[], cur: string, pos: number) => { if (o.offline) throw new Error("down"); saves.push({ ids, cur, pos }); }, getPlayQueue: async () => { if (o.offline) throw new Error("down"); return server; } } as unknown as NavidromeClient;
  const eng = new Eng(); const storage = new MemoryStore();
  const player = new PlayerController(eng, { resolve: (t) => ({ url: t.id, offline: false }), artwork: () => null });
  const qs = new QueueSync({ player, storage, client: () => client, ownTag: () => "aaaa", canSaveToServer: () => o.canSave ?? true, debounceMs: 0, throttleMs: 10_000 });
  return { player, qs, saves, storage, eng, setServer: (s: ServerPlayQueue | null) => { server = s; } };
}
const SQ = (extra: Partial<ServerPlayQueue> = {}): ServerPlayQueue => ({ tracks: [T("x1"), T("x2"), T("x3")], currentId: "x2", positionMs: 61_000, changed: "2026-02-02T10:00:00Z", changedBy: "Nava · MacBook · bbbb", ...extra });
const tick = () => new Promise((r) => setTimeout(r, 15));

test("a device that was only opened (restore/browse) never saves; real activity does", async () => {
  const m = mk(); await m.player.restore([T("a"), T("b")], 0, 5000); await tick();
  await m.qs.saveNow(); expect(m.saves).toHaveLength(0);
  await m.player.next(); await tick(); expect(m.saves.length).toBeGreaterThan(0);
  expect(m.saves.at(-1)).toMatchObject({ ids: ["a", "b"], cur: "b" });
});

test("saves skip: local-only current track, offline mode, flow; failures are silent", async () => {
  const a = mk(); await a.player.playQueue([T("local:1"), T("b")], 0); await tick(); expect(a.saves).toHaveLength(0);
  const b = mk({ canSave: false }); await b.player.playQueue([T("a")], 0); await tick(); expect(b.saves).toHaveLength(0);
  const c = mk({ offline: true }); await c.player.playQueue([T("a")], 0); await tick(); await c.qs.saveNow();
  const d = mk(); await d.player.playQueue([T("a"), T("local:9"), T("b")], 0); await tick(); expect(d.saves.at(-1)!.ids).toEqual(["a", "b"]);
});

test("bursts of skips are debounced into few saves", async () => {
  const m = mk(); (m.qs as any).d.debounceMs = 30; await m.player.playQueue([T("a"), T("b"), T("c"), T("d")], 0);
  for (let i = 0; i < 3; i++) await m.player.next(); await new Promise((r) => setTimeout(r, 80));
  expect(m.saves.length).toBeLessThanOrEqual(2);
});

test("banner for another device; accept loads its queue paused and doesn't count as activity; dismiss is remembered", async () => {
  const m = mk({ server: SQ() }); await m.player.restore([T("a")], 0, 0);
  const b = await m.qs.check(); expect(b).toMatchObject({ fromName: "MacBook", positionMs: 61_000 }); expect(b!.track!.id).toBe("x2");
  await m.qs.accept();
  expect(m.player.state.track!.id).toBe("x2"); expect(m.player.state.status).toBe("paused"); expect(m.player.state.positionMs).toBe(61_000); expect(m.qs.banner).toBeNull(); expect(m.qs.hadActivity).toBe(false);
  expect(await m.qs.check()).toBeNull(); // now same track/position
  m.setServer(SQ({ currentId: "x3", positionMs: 0, changed: "2026-02-02T11:00:00Z" }));
  expect(await m.qs.check()).not.toBeNull(); await m.qs.dismiss();
  expect(await m.qs.check()).toBeNull(); expect(await m.storage.get(Keys.handoffSeen)).toBe("2026-02-02T11:00:00Z");
});

test("no banner for own saves, when offline, or in offline mode", async () => {
  expect(await mk({ server: SQ({ changedBy: "Nava · Me · aaaa" }) }).qs.check()).toBeNull();
  expect(await mk({ server: SQ(), offline: true }).qs.check()).toBeNull();
  expect(await mk({ server: SQ(), canSave: false }).qs.check()).toBeNull();
});

test("same-device resume restores queue, track and position paused", async () => {
  const m = mk(); await m.player.playQueue([T("a"), T("b"), T("c")], 2); m.eng.emit({ positionMs: 33_000 }); await m.qs.persistLocal();
  const n = mk(); await n.storage.set(Keys.queue, (await m.storage.get(Keys.queue))!);
  expect(await n.qs.restoreLocal()).toBe(true); expect(n.player.state.track!.id).toBe("c"); expect(n.player.state.positionMs).toBe(33_000); expect(n.player.state.status).toBe("paused");
  const e = mk(); await e.storage.set(Keys.queue, "{bad"); expect(await e.qs.restoreLocal()).toBe(false);
});
