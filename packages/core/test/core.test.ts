import { expect, test } from "bun:test";
import { ScrobbleQueue, ScrobbleTracker, planFavoriteSync, syncWithServer, emptySyncState, type SyncRemote } from "../src";

test("scrobble submits after half the track, ignores seeks", () => {
  const t = new ScrobbleTracker();
  t.start("a", 100, 0);
  let sig = "none";
  for (let p = 1000; p <= 30_000; p += 1000) t.update(p, p);
  expect(t.submitted).toBe(false);
  t.update(80_000, 0); // seek forward: ignored
  expect(t.submitted).toBe(false);
  for (let p = 81_000; p <= 101_000 && !t.submitted; p += 1000) sig = t.update(p, p);
  expect(sig).toBe("submit");
});

test("short tracks never scrobble; repeat-one restarts", () => {
  const s = new ScrobbleTracker(); s.start("s", 20, 0);
  for (let p = 1000; p <= 20_000; p += 1000) s.update(p, p);
  expect(s.submitted).toBe(false);
  const t = new ScrobbleTracker(); t.start("a", 40, 0);
  for (let p = 1000; p <= 21_000; p += 1000) t.update(p, p);
  expect(t.submitted).toBe(true);
  t.update(39_000, 0);
  expect(t.update(1000, 5)).toBe("restart");
  expect(t.submitted).toBe(false);
});

test("queue: transient failure keeps items, permanent drops, cap enforced", async () => {
  const q = new ScrobbleQueue([], 3);
  for (const id of ["1", "2", "3", "4"]) q.add({ id, t: 1 });
  expect(q.list.map((x) => x.id)).toEqual(["2", "3", "4"]);
  const sent: string[] = [];
  const n = await q.flush(async (id) => { if (id === "3") throw new Error("gone"); sent.push(id); }, () => false);
  expect([n, sent, q.length]).toEqual([2, ["2", "4"], 0]);
  q.add({ id: "x", t: 1 }); q.add({ id: "y", t: 2 });
  expect(await q.flush(async () => { throw new Error("net"); }, () => true)).toBe(0);
  expect(q.length).toBe(2);
  expect(ScrobbleQueue.decode(q.encode()).length).toBe(2);
  expect(ScrobbleQueue.decode("garbage").length).toBe(0);
});

test("favorite merge honours deliberate removals", () => {
  const p = planFavoriteSync({ local: new Set(["a", "c", "L"]), server: new Set(["a", "b"]), snapshot: new Set(["a", "b", "z"]), isLocalId: (i) => i === "L" });
  // b removed locally (in snapshot, missing local) -> dropped; c new locally -> kept; z gone both -> dropped
  expect([...p.merged].sort()).toEqual(["a", "c"]);
  expect([...p.toStar]).toEqual(["c"]);
  expect([...p.toUnstar]).toEqual(["b"]);
});

function fakeRemote(playlists: Record<string, string[]>, starred: string[] = []) {
  const calls: string[] = [];
  const names = () => Object.keys(playlists);
  const r: SyncRemote = {
    listPlaylists: async () => names().map((n) => ({ id: "id-" + n, name: n })),
    playlistTrackIds: async (id) => { if (id === "id-bad") throw new Error("boom"); return playlists[id.slice(3)]!; },
    createPlaylist: async (n, ids) => { calls.push(`create:${n}`); playlists[n] = ids; return "id-" + n; },
    replacePlaylist: async (id, ids) => { calls.push(`replace:${id}`); playlists[id.slice(3)] = ids; },
    deletePlaylist: async (id) => { calls.push(`delete:${id}`); delete playlists[id.slice(3)]; },
    starredIds: async () => new Set(starred), star: async (ids) => { calls.push("star:" + [...ids]); }, unstar: async (ids) => { calls.push("unstar:" + [...ids]); },
  };
  return { r, calls, playlists };
}

test("sync: pushes new local playlist, pulls new server playlist, keeps local-only tracks", async () => {
  const f = fakeRemote({ Server: ["s1"] });
  const out = await syncWithServer({ remote: f.r, username: "me", localPlaylists: { Mine: ["m1", "local:1"] }, localFavorites: new Set(), state: emptySyncState(), isLocalId: (i) => i.startsWith("local:") });
  expect(f.calls).toContain("create:Mine");
  expect(f.playlists.Mine).toEqual(["m1"]);
  expect(out.playlists.Server).toEqual(["s1"]);
  expect(out.playlists.Mine).toEqual(["m1", "local:1"]);
  expect(out.errors).toEqual([]);
});

test("sync: server deletion honoured when local untouched; failure isolated", async () => {
  const f = fakeRemote({ bad: ["x"], Keep: ["k"] });
  let state = emptySyncState();
  state.playlistSnapshot = { Gone: ["g"], Keep: ["k"] };
  const out = await syncWithServer({ remote: f.r, username: "me", localPlaylists: { Gone: ["g"], Keep: ["k"] }, localFavorites: new Set(), state, isLocalId: () => false });
  expect(out.playlists.Gone).toBeUndefined();
  expect(out.playlists.Keep).toEqual(["k"]);
  expect(out.errors.some((e) => e.includes("bad"))).toBe(true);
});

test("sync: other users' playlists are never read, changed or deleted", async () => {
  const theirs: Record<string, string[]> = { Road: ["t1"], Shared: ["t2"] };
  const f = fakeRemote(theirs);
  f.r.listPlaylists = async () => Object.keys(theirs).map((n) => ({ id: "id-" + n, name: n, owner: "someone-else" }));
  const state = emptySyncState();
  state.playlistSnapshot = { Shared: ["t2"] }; // the old code would have deleted this one on the server
  const out = await syncWithServer({ remote: f.r, username: "Me", localPlaylists: { Road: ["m1"] }, localFavorites: new Set(), state, isLocalId: () => false, syncFavorites: false });
  expect(f.calls).toEqual(["create:Road"]); // my own playlist of the same name, not a rewrite of theirs
  expect(out.playlists).toEqual({ Road: ["m1"] });
});

test("sync: ownership matches the username regardless of case", async () => {
  const f = fakeRemote({ Mine: ["s1"] });
  f.r.listPlaylists = async () => [{ id: "id-Mine", name: "Mine", owner: "ME" }];
  const out = await syncWithServer({ remote: f.r, username: "me", localPlaylists: {}, localFavorites: new Set(), state: emptySyncState(), isLocalId: () => false, syncFavorites: false });
  expect(out.playlists.Mine).toEqual(["s1"]);
});
