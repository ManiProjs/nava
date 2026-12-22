import { expect, test } from "bun:test";
import { md5 } from "js-md5";
import { NavidromeClient, NavidromeError, parseLrc, activeLine } from "../src";

const creds = { baseUrl: "https://music.example.com/", username: "mani", password: "secret" };
const ok = (body: object) => ({ ok: true, status: 200, json: async () => ({ "subsonic-response": { status: "ok", ...body } }) });

test("token auth uses md5(password+salt) and trims base url", async () => {
  let seen = "";
  const c = new NavidromeClient(creds, { randomSalt: () => "abc123", fetch: async (u) => { seen = u; return ok({}); } });
  await c.connect();
  const u = new URL(seen);
  expect(u.origin + u.pathname).toBe("https://music.example.com/rest/ping.view");
  expect(u.searchParams.get("t")).toBe(md5("secretabc123"));
  expect(u.searchParams.get("s")).toBe("abc123");
  expect(u.searchParams.get("v")).toBe("1.16.1");
  expect(u.searchParams.get("p")).toBeNull(); // never sends the password
});

test("server error status surfaces message", async () => {
  const c = new NavidromeClient(creds, { fetch: async () => ({ ok: true, status: 200, json: async () => ({ "subsonic-response": { status: "failed", error: { message: "Wrong username or password" } } }) }) });
  await expect(c.connect()).rejects.toThrow("Wrong username or password");
});

test("HTTP 5xx is transient, 4xx and server errors are not; network errors are transient", async () => {
  const mk = (f: any) => new NavidromeClient(creds, { fetch: f });
  const e5 = await mk(async () => ({ ok: false, status: 503, json: async () => ({}) })).connect().catch((e) => e);
  const e4 = await mk(async () => ({ ok: false, status: 404, json: async () => ({}) })).connect().catch((e) => e);
  const en = await mk(async () => { throw new Error("offline"); }).connect().catch((e) => e);
  expect(e5).toBeInstanceOf(NavidromeError);
  expect([e5.transient, e4.transient, en.transient]).toEqual([true, false, true]);
});

test("search3 maps songs with defaults", async () => {
  const c = new NavidromeClient(creds, { fetch: async () => ok({ searchResult3: { song: [{ id: 1, title: "A", duration: 200.4, replayGain: { trackGain: "-6.5 dB" } }, { title: "no id" }] } }) });
  const r = await c.searchTracks("a");
  expect(r).toHaveLength(1);
  expect(r[0]).toMatchObject({ id: "1", artist: "Unknown artist", album: "Unknown album", duration: 200, trackGainDb: -6.5 });
});

test("library load pages albums and dedupes tracks", async () => {
  const calls: string[] = [];
  const c = new NavidromeClient(creds, { fetch: async (u) => {
    const url = new URL(u); calls.push(url.pathname.split("/").pop()!);
    if (url.pathname.endsWith("getAlbumList2.view")) return ok({ albumList2: { album: [{ id: "a1" }, { id: "a2" }] } });
    return ok({ album: { song: [{ id: "s-" + url.searchParams.get("id"), title: "t" }, { id: "dup", title: "t" }] } });
  } });
  const t = await c.getLibraryTracks();
  expect(t.map((x) => x.id).sort()).toEqual(["dup", "s-a1", "s-a2"]);
  expect(calls.filter((x) => x === "getAlbumList2.view")).toHaveLength(1);
});

test("multi-id star uses repeated params; coverArt url cached", async () => {
  let seen = "";
  const c = new NavidromeClient(creds, { fetch: async (u) => { seen = u; return ok({}); } });
  await c.star(["1", "2"]);
  expect(new URL(seen).searchParams.getAll("id")).toEqual(["1", "2"]);
  expect(c.coverArtUrl("x")).toBe(c.coverArtUrl("x"));
  expect(c.coverArtUrl(null)).toBeNull();
});

test("LRC parsing and active line", () => {
  const l = parseLrc("[ar:x]\n[00:01.50]one\n[00:03.00]two\n[00:02.00][00:04.00]shared");
  expect(l.synced).toBe(true);
  expect(l.lines.map((x) => x.text)).toEqual(["one", "shared", "two", "shared"]);
  expect(activeLine(l, 0)).toBe(-1);
  expect(activeLine(l, 2500)).toBe(1);
  expect(parseLrc("a\nb").synced).toBe(false);
});

test("play queue save/get use Subsonic params and parse changedBy", async () => {
  const seen: string[] = [];
  const c = new NavidromeClient(creds, { clientName: "Nava · Mac · ab12", fetch: async (u) => { seen.push(u);
    return ok(u.includes("getPlayQueue") ? { playQueue: { current: "2", position: 5000, changed: "2026-01-01T00:00:00Z", changedBy: "Nava · Mac · ab12", entry: [{ id: "1", title: "a" }, { id: "2", title: "b" }] } } : {}); } });
  await c.savePlayQueue(["1", "2"], "2", 5000.4);
  const u = new URL(seen[0]!); expect(u.searchParams.getAll("id")).toEqual(["1", "2"]); expect([u.searchParams.get("current"), u.searchParams.get("position"), u.searchParams.get("c")]).toEqual(["2", "5000", "Nava · Mac · ab12"]);
  const q = await c.getPlayQueue(); expect([q!.currentId, q!.positionMs, q!.changedBy, q!.tracks.length]).toEqual(["2", 5000, "Nava · Mac · ab12", 2]);
  await c.savePlayQueue([], "x", 0); expect(seen).toHaveLength(2);
  expect(await new NavidromeClient(creds, { fetch: async () => ok({}) }).getPlayQueue()).toBeNull();
});

test("getArtists lists every artist with the id of their picture", async () => {
  const c = new NavidromeClient(creds, { fetch: async () => ok({ artists: { index: [
    { name: "A", artist: [{ id: "1", name: "Aurora Vale", coverArt: "ar-1" }] },
    { name: "K", artist: [{ id: "2", name: "Kilo Mango" }] },
  ] } }) });
  expect(await c.getArtists()).toEqual([{ id: "1", name: "Aurora Vale", coverArt: "ar-1" }, { id: "2", name: "Kilo Mango", coverArt: null }]);
});

test("songs keep their disc and track numbers", async () => {
  const c = new NavidromeClient(creds, { fetch: async () => ok({ searchResult3: { song: [{ id: "s", title: "t", track: 3, discNumber: 2 }, { id: "u", title: "v" }] } }) });
  const [a, b] = await c.searchTracks("t");
  expect([a!.disc, a!.track]).toEqual([2, 3]);
  expect([b!.disc, b!.track]).toEqual([null, null]);
});

import { findLyrics, lyricsFromStructured } from "../src/lyrics";
test("structured lyrics: a synced version wins and offset shifts the lines", () => {
  const l = lyricsFromStructured([
    { synced: false, line: [{ value: "plain" }] },
    { synced: true, offset: -500, line: [{ start: 9000, value: "two" }, { start: 1000, value: "one" }] },
  ]);
  expect(l).toEqual({ synced: true, lines: [{ timeMs: 500, text: "one" }, { timeMs: 8500, text: "two" }] });
  expect(lyricsFromStructured([{ synced: false, line: [{ value: "a" }, { value: "b" }] }])?.synced).toBe(false);
  expect(lyricsFromStructured([{ synced: true, line: [{ start: 1, value: " " }] }])).toBeNull();
  expect(lyricsFromStructured([])).toBeNull();
});
test("findLyrics asks the server first, falls back to LRCLIB, and remembers answers", async () => {
  const t = { id: "s1", title: "T", artist: "A", album: "B", duration: 100 };
  let hits = 0;
  const lrclib = (async () => { hits++; return { ok: true, json: async () => ({ plainLyrics: "from lrclib" }) }; }) as unknown as typeof fetch;
  const server = { getLyricsBySongId: async () => ({ synced: false, lines: [{ timeMs: null, text: "from server" }] }) };
  expect((await findLyrics(t, server, { f: lrclib }))?.lines[0]!.text).toBe("from server"); expect(hits).toBe(0);
  const t2 = { ...t, id: "s2" };
  const broken = { getLyricsBySongId: async () => { throw new Error("no such call"); } };
  expect((await findLyrics(t2, broken, { f: lrclib }))?.lines[0]!.text).toBe("from lrclib"); expect(hits).toBe(1);
  await findLyrics(t2, broken, { f: lrclib }); expect(hits).toBe(1);
  await findLyrics(t2, broken, { f: lrclib, refresh: true }); expect(hits).toBe(2);
});
