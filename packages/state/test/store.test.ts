import { expect, test } from "bun:test";
import { MemoryStore, Keys } from "@nava/shared";
import { NavidromeClient } from "@nava/api";
import { createAppStore } from "../src";

const creds = { baseUrl: "https://m.example", username: "u", password: "p" };
const ok = (body: object) => ({ ok: true, status: 200, json: async () => ({ "subsonic-response": { status: "ok", ...body } }) });

function setup(handler: (path: string, q: URLSearchParams) => unknown | Promise<unknown>) {
  const storage = new MemoryStore(); const calls: string[] = [];
  const store = createAppStore({ storage, now: () => 1_000, makeClient: (c) => new NavidromeClient(c, { fetch: async (u) => {
    const url = new URL(u); const p = url.pathname.split("/").pop()!.replace(".view", ""); calls.push(p);
    const r = await handler(p, url.searchParams); if (r instanceof Error) throw r; return r as never;
  } }) });
  return { store, storage, calls };
}

test("signIn persists credentials, loads library; bad login surfaces error and persists nothing", async () => {
  const good = setup((p) => p === "getAlbumList2" ? ok({ albumList2: { album: [{ id: "a" }] } }) : p === "getAlbum" ? ok({ album: { song: [{ id: "s1", title: "T" }] } }) : ok({}));
  await good.store.getState().signIn(creds);
  expect(good.store.getState().library.map((t) => t.id)).toEqual(["s1"]);
  expect(await good.storage.get(Keys.credentials)).toContain("https://m.example");

  const bad = setup(() => ({ ok: true, status: 200, json: async () => ({ "subsonic-response": { status: "failed", error: { message: "Wrong username or password" } } }) }));
  await expect(bad.store.getState().signIn(creds)).rejects.toThrow();
  expect(bad.store.getState().connectionError).toBe("Wrong username or password");
  expect(await bad.storage.get(Keys.credentials)).toBeNull();
});

test("hydrate restores prefs and goes offline (not error) when the server is unreachable", async () => {
  const { store, storage } = setup(() => new Error("network down"));
  await storage.set(Keys.credentials, JSON.stringify(creds)); await storage.set(Keys.theme, JSON.stringify("amoled"));
  await storage.set(Keys.favorites, JSON.stringify(["x"]));
  await store.getState().hydrate();
  const s = store.getState();
  expect([s.ready, s.theme, s.connection, [...s.favorites]]).toEqual([true, "amoled", "offline", ["x"]]);
});

test("corrupt storage falls back to defaults", async () => {
  const { store, storage } = setup(() => ok({}));
  await storage.set(Keys.theme, "{not json"); await storage.set(Keys.credentials, "{\"baseUrl\":\"nope\"}");
  await store.getState().hydrate();
  expect(store.getState().theme).toBe("dark"); expect(store.getState().credentials).toBeNull();
});

test("listening past half the track records history and scrobbles; offline listens are queued then flushed", async () => {
  let online = false; const scrobbles: string[] = [];
  const { store, storage } = setup((p, q) => {
    if (p === "scrobble") { if (!online) return new Error("offline"); if (q.get("submission") === "true") scrobbles.push(q.get("id")!); }
    return ok({});
  });
  await store.getState().signIn(creds).catch(() => {});
  online = false;
  await storage.set(Keys.credentials, JSON.stringify(creds)); await store.getState().hydrate();
  const t = { id: "s1", title: "T", artist: "A", album: "B", genre: "", duration: 60 };
  store.getState().onTrackStart(t);
  for (let ms = 1000; ms <= 31_000; ms += 1000) store.getState().onProgress(ms);
  await new Promise((r) => setTimeout(r, 20));
  expect(store.getState().history).toHaveLength(1);
  expect(JSON.parse((await storage.get(Keys.scrobbleQueue))!)).toHaveLength(1);
  online = true;
  expect(await store.getState().flushScrobbles()).toBe(1);
  expect(scrobbles).toEqual(["s1"]);
  expect(JSON.parse((await storage.get(Keys.scrobbleQueue))!)).toHaveLength(0);
});

test("favorites toggle persists and stars on server only when sync is on", async () => {
  const { store, storage, calls } = setup(() => ok({}));
  await storage.set(Keys.credentials, JSON.stringify(creds)); await store.getState().hydrate();
  await new Promise((r) => setTimeout(r, 20)); // startup library refresh settles
  await store.getState().toggleFavorite("a");
  expect(calls.includes("star")).toBe(false);
  await store.getState().setSyncEnabled(true);
  await store.getState().toggleFavorite("b"); await store.getState().toggleFavorite("b");
  expect(calls.filter((c) => c === "star" || c === "unstar")).toEqual(["star", "unstar"]);
  expect(JSON.parse((await storage.get(Keys.favorites))!)).toEqual(["a"]);
});

test("library cache survives restart so the app browses offline", async () => {
  const lib = (p: string) => p === "getAlbumList2" ? ok({ albumList2: { album: [{ id: "a" }] } }) : p === "getAlbum" ? ok({ album: { song: [{ id: "s1", title: "T" }] } }) : ok({});
  const a = setup(lib); await a.store.getState().signIn(creds);
  const b = setup(() => new Error("down")); // new process, server unreachable, same storage contents
  for (const k of ["nava.navidrome.credentials", "nava.library.chunks", "nava.library.0"]) await b.storage.set(k, (await a.storage.get(k))!);
  await b.store.getState().hydrate();
  expect(b.store.getState().library.map((t) => t.id)).toEqual(["s1"]);
  expect(b.store.getState().connection).toBe("offline");
});

test("search history: newest first, no duplicates, capped, removable, and survives a restart", async () => {
  const { store, storage } = setup(() => ok({}));
  const a = store.getState();
  await a.addSearch("  ember "); await a.addSearch("halcyon"); await a.addSearch("EMBER"); await a.addSearch("   ");
  expect(store.getState().searches).toEqual(["EMBER", "halcyon"]);
  await a.removeSearch("halcyon");
  expect(store.getState().searches).toEqual(["EMBER"]);
  for (let i = 0; i < 20; i++) await a.addSearch(`q${i}`);
  expect(store.getState().searches.length).toBe(12);
  const again = createAppStore({ storage });
  await again.getState().hydrate();
  expect(again.getState().searches[0]).toBe("q19");
  await again.getState().clearSearches();
  expect(again.getState().searches).toEqual([]);
});

test("switching accounts never carries the old account's sync snapshot, queued plays or searches across", async () => {
  const { store, storage } = setup(() => ok({}));
  const a = store.getState();
  await a.signIn(creds); await a.setSyncEnabled(true); await a.savePlaylist("Mine", ["s1"]); await a.addSearch("private");
  await storage.set(Keys.syncState, JSON.stringify({ playlists: { Mine: ["s1"] }, favorites: ["s1"] }));
  await storage.set(Keys.scrobbleQueue, JSON.stringify([{ id: "s1", at: 1 }]));

  // the same account coming back keeps everything as it was
  await a.signOut(); await a.signIn(creds);
  expect(store.getState().syncEnabled).toBe(true);
  expect(await storage.get(Keys.syncState)).not.toBeNull();

  await a.signOut();
  expect(await storage.get("nava.library.chunks") ?? "0").toBe("0"); // the old server's library is not kept on disk
  await a.signIn({ ...creds, username: "someone-else" });
  expect(store.getState().syncEnabled).toBe(false); // nothing is uploaded until they turn it on
  expect(await storage.get(Keys.syncState)).toBeNull(); // so nothing can be read as "deleted on the server"
  expect(await storage.get(Keys.scrobbleQueue) ?? "[]").toBe("[]"); // nothing left to send
  expect(store.getState().searches).toEqual([]);
  expect(store.getState().playlists).toEqual({ Mine: ["s1"] }); // on-device data is not destroyed
});

test("accounts: sign-ins are kept, switching changes the active one, removing the active one signs out", async () => {
  const lib = (who: string) => (p: string) => p === "getAlbumList2" ? ok({ albumList2: { album: [{ id: "a" }] } }) : p === "getAlbum" ? ok({ album: { song: [{ id: `${who}-1`, title: "T" }] } }) : ok({});
  const { store, storage } = setup(lib("x"));
  const other = { baseUrl: "https://n.example", username: "v", password: "q" };
  await store.getState().signIn(creds); await store.getState().signIn(other);
  expect(store.getState().accounts.map((a) => a.username).sort()).toEqual(["u", "v"]);
  expect(store.getState().credentials?.username).toBe("v");
  await store.getState().switchAccount("u@https://m.example");
  expect(store.getState().credentials?.username).toBe("u"); expect(store.getState().accounts).toHaveLength(2);
  // Adding the same account again does not duplicate it.
  await store.getState().signIn(creds); expect(store.getState().accounts).toHaveLength(2);
  await store.getState().removeAccount("v@https://n.example"); expect(store.getState().accounts.map((a) => a.username)).toEqual(["u"]);
  expect(JSON.parse((await storage.get(Keys.accounts))!)).toHaveLength(1);
  await store.getState().removeAccount("u@https://m.example");
  expect(store.getState().credentials).toBeNull(); expect(store.getState().accounts).toEqual([]);
  // A restart with only the old single sign-in saved picks it up as an account.
  const old = setup(lib("y")); await old.storage.set(Keys.credentials, JSON.stringify(creds)); await old.store.getState().hydrate();
  expect(old.store.getState().accounts.map((a) => a.username)).toEqual(["u"]);
});
