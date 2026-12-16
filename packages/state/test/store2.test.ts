import { expect, test } from "bun:test";
import { MemoryStore, Keys, type MusicTrack } from "@nava/shared";
import { NavidromeClient } from "@nava/api";
import { OfflineStore, type LocalMusicBackend, type OfflineFiles } from "@nava/core";
import { createAppStore } from "../src";

const creds = { baseUrl: "https://m.example", username: "u", password: "p" };
const ok = (body: object) => ({ ok: true, status: 200, json: async () => ({ "subsonic-response": { status: "ok", ...body } }) });
const T = (id: string, extra: Partial<MusicTrack> = {}): MusicTrack => ({ id, title: id, artist: "A", album: "B", genre: "", duration: 100, ...extra });
const files: OfflineFiles = { init: async () => {}, fetchTo: async () => ({ bytes: 1, contentType: "audio/mpeg" }), rename: async () => {}, exists: async () => true, delete: async () => {}, urlFor: async (n) => n };

function mk(o: { down?: boolean; offline?: OfflineStore; localMusic?: LocalMusicBackend } = {}) {
  const storage = new MemoryStore(); const cs: string[] = [];
  const store = createAppStore({ storage, offline: o.offline, localMusic: o.localMusic, defaultDeviceName: "Test Mac", makeClient: undefined,
    fetch: async (u) => { cs.push(new URL(u).searchParams.get("c") ?? ""); if (o.down) throw new Error("down"); const p = new URL(u).pathname; return ok(p.includes("getAlbumList2") ? { albumList2: { album: [] } } : {}) as never; } });
  return { store, storage, cs };
}

test("unreachable server + downloads => offline mode with downloaded tracks; no downloads => plain offline", async () => {
  const offline = new OfflineStore(files, async () => {});
  await offline.load(JSON.stringify([{ track: T("d1"), file: "d1.mp3", bytes: 1, art: null }]));
  const a = mk({ down: true, offline }); await a.storage.set(Keys.credentials, JSON.stringify(creds)); await a.storage.set(Keys.offlineIndex, JSON.stringify([{ track: T("d1"), file: "d1.mp3", bytes: 1, art: null }]));
  await a.store.getState().hydrate();
  expect(a.store.getState().offlineMode).toBe(true); expect(a.store.getState().libraryTracks().map((t) => t.id)).toEqual(["d1"]);
  const b = mk({ down: true, offline: new OfflineStore(files, async () => {}) }); await b.storage.set(Keys.credentials, JSON.stringify(creds)); await b.store.getState().hydrate();
  expect(b.store.getState().offlineMode).toBe(false); expect(b.store.getState().connection).toBe("offline");
});

test("reachable server clears offline mode", async () => {
  const m = mk(); await m.storage.set(Keys.credentials, JSON.stringify(creds)); await m.store.getState().hydrate(); await new Promise((r) => setTimeout(r, 20));
  expect(m.store.getState().offlineMode).toBe(false); expect(m.store.getState().connection).toBe("connected");
});

test("device identity: tag generated once, name used in the c param, rename takes effect", async () => {
  const m = mk(); await m.storage.set(Keys.credentials, JSON.stringify(creds)); await m.store.getState().hydrate();
  const tag = m.store.getState().deviceTag; expect(tag).toMatch(/^[0-9a-f]{4}$/); expect(m.cs[0]).toBe(`Nava · Test Mac · ${tag}`);
  await m.store.getState().setDeviceName("Studio"); await m.store.getState().client()!.connect();
  expect(m.cs.at(-1)).toBe(`Nava · Studio · ${tag}`);
  const m2 = mk(); await m2.storage.set(Keys.deviceTag, "beef"); await m2.store.getState().hydrate(); expect(m2.store.getState().deviceTag).toBe("beef");
});

test("local folders: add, scan, persist, source toggle, remove", async () => {
  const backend: LocalMusicBackend = { pickFolder: async () => ({ id: "f1", name: "Music", uri: "/m" }), list: async () => [{ name: "a.mp3", uri: "/m/a.mp3", size: 1, modified: 1 }], open: async () => new Blob(["x"]), playbackUrl: (r) => r.uri };
  const m = mk({ localMusic: backend }); await m.store.getState().hydrate();
  await m.store.getState().addLocalFolder(); await m.store.getState().addLocalFolder();
  const s = m.store.getState();
  expect(s.localFolders).toHaveLength(1); expect(s.localTracks.map((t) => t.title)).toEqual(["a"]); expect(s.localTracks[0]!.id.startsWith("local:")).toBe(true);
  expect(s.showLocal).toBe(true); expect(s.libraryTracks()).toHaveLength(1);
  expect(JSON.parse((await m.storage.get(Keys.localTracks))!)).toHaveLength(1);
  await s.removeLocalFolder("f1"); expect(m.store.getState().localTracks).toEqual([]);
});

test("playlists: rename (case/dup rules), duplicate numbering, add without dupes", async () => {
  const m = mk(); await m.store.getState().hydrate(); const a = () => m.store.getState();
  await a().savePlaylist("Road", ["1"]); await a().savePlaylist("Gym", []);
  expect(await a().renamePlaylist("Road", "gym")).toBe(false); expect(await a().renamePlaylist("Road", "ROAD")).toBe(true); expect(Object.keys(a().playlists)).toContain("ROAD");
  expect(await a().duplicatePlaylist("ROAD")).toBe("ROAD copy"); expect(await a().duplicatePlaylist("ROAD")).toBe("ROAD copy 2"); expect(await a().duplicatePlaylist("none")).toBeNull();
  await a().addToPlaylist("Gym", ["1", "2", "1"]); expect(a().playlists.Gym).toEqual(["1", "2"]); await a().addToPlaylist("Gym", ["2", "3"]); expect(a().playlists.Gym).toEqual(["1", "2", "3"]);
});

test("playback prefs persist and reload", async () => {
  const m = mk(); await m.store.getState().hydrate(); await m.store.getState().setPlayback({ speed: 1.25, replayGain: true, replayGainPreampDb: -2, autoAdvance: false });
  const n = mk(); for (const k of [Keys.speed, Keys.replayGainEnabled, Keys.replayGainPreamp, Keys.autoAdvance]) await n.storage.set(k, (await m.storage.get(k))!);
  await n.store.getState().hydrate(); expect(n.store.getState().playback).toMatchObject({ speed: 1.25, replayGain: true, replayGainPreampDb: -2, autoAdvance: false, visualizer: true });
});

test("trackIndex merges server, local and downloaded without duplicates", async () => {
  const offline = new OfflineStore(files, async () => {}); await offline.load(JSON.stringify([{ track: T("d1"), file: "d1.mp3", bytes: 1, art: null }, { track: T("s1", { title: "dup" }), file: "s1.mp3", bytes: 1, art: null }]));
  const m = mk({ offline }); await m.storage.set(Keys.offlineIndex, JSON.stringify([{ track: T("d1"), file: "d1.mp3", bytes: 1, art: null }, { track: T("s1", { title: "dup" }), file: "s1.mp3", bytes: 1, art: null }]));
  await m.store.setState({ library: [T("s1", { title: "server" })], localTracks: [T("local:1")] }); await m.store.getState().hydrate();
  m.store.setState({ library: [T("s1", { title: "server" })], localTracks: [T("local:1")] });
  const idx = m.store.getState().trackIndex(); expect([...idx.keys()].sort()).toEqual(["d1", "local:1", "s1"]); expect(idx.get("s1")!.title).toBe("server");
});
