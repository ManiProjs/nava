/**
 * Minimal Subsonic/Navidrome mock for development and e2e verification.
 *   bun tools/mock-navidrome.ts [port]     (default 4533)   user: demo / password: demo
 * Implements the endpoints Nava uses. Streams a generated WAV so real audio decoding is exercised.
 * The audio is silent unless `--audible` is given.
 */
import { createHash } from "node:crypto";

const port = Number(process.argv[2] ?? 4533);
const volume = process.argv.includes("--audible") ? 8000 : 0;
const USER = "demo", PASS = "demo";
const artists = ["Aurora Vale", "The Night Orchestra", "Kilo Mango"];
const songs = artists.flatMap((artist, ai) => [0, 1].flatMap((al) => [1, 2, 3, 4].map((n) => ({
  id: `s${ai}${al}${n}`, title: `${["Drift", "Ember", "Signal", "Harbor"][n - 1]} ${al + 1}`, artist, album: `${["Halcyon", "Static Bloom"][al]} ${ai + 1}`, albumId: `a${ai}${al}`,
  genre: ["Ambient", "Rock", "Electronic"][ai], duration: 6 + n, coverArt: `a${ai}${al}`, suffix: "wav", track: n,
  replayGain: { trackGain: -3 - n },
}))));
const albums = [...new Set(songs.map((s) => s.albumId))].map((id) => { const s = songs.find((x) => x.albumId === id)!; return { id, name: s.album, artist: s.artist, coverArt: id }; });
let stars = new Set<string>(); const playlists = new Map<string, { id: string; name: string; ids: string[] }>(); const scrobbles: unknown[] = [];

function wav(seconds: number, hz: number): Uint8Array {
  const rate = 22050, n = rate * seconds, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin((2 * Math.PI * hz * i) / rate) * volume, true);
  return new Uint8Array(buf);
}
/** WebKit will not play media from a server that ignores Range; Navidrome honours it. */
function ranged(req: Request, data: Uint8Array): Response {
  const headers = { "content-type": "audio/wav", "accept-ranges": "bytes", ...cors };
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (!r) return new Response(data, { headers });
  const start = r[1] ? Number(r[1]) : data.length - Number(r[2]);
  const end = r[1] && r[2] ? Math.min(Number(r[2]), data.length - 1) : data.length - 1;
  return new Response(data.slice(start, end + 1), { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${data.length}` } });
}
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const ok = (body: object) => new Response(JSON.stringify({ "subsonic-response": { status: "ok", version: "1.16.1", type: "mock", ...body } }), { headers: { "content-type": "application/json", ...cors } });
const fail = (code: number, message: string) => new Response(JSON.stringify({ "subsonic-response": { status: "failed", version: "1.16.1", error: { code, message } } }), { headers: { "content-type": "application/json", ...cors } });

let playQueue: { ids: string[]; current: string; position: number; changed: string; changedBy: string } | null = null;

Bun.serve({
  port,
  fetch(req) {
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    const u = new URL(req.url); const m = /^\/rest\/(\w+)\.view$/.exec(u.pathname);
    if (!m) return new Response("not found", { status: 404, headers: cors });
    const q = u.searchParams; const ep = m[1]!;
    const token = createHash("md5").update(PASS + (q.get("s") ?? "")).digest("hex");
    if (q.get("u") !== USER || q.get("t") !== token) return fail(40, "Wrong username or password");
    const songJson = (s: (typeof songs)[number]) => ({ ...s });
    switch (ep) {
      case "ping": return ok({});
      case "getAlbumList2": { const off = Number(q.get("offset") ?? 0), size = Number(q.get("size") ?? 10); return ok({ albumList2: { album: albums.slice(off, off + size) } }); }
      case "getArtists": return ok({ artists: { index: [{ name: "A-Z", artist: artists.map((name, i) => ({ id: `ar${i}`, name, coverArt: `ar-${i}` })) }] } });
      case "getAlbum": return ok({ album: { id: q.get("id"), song: songs.filter((s) => s.albumId === q.get("id")).map(songJson) } });
      case "search3": { const needle = (q.get("query") ?? "").toLowerCase(); return ok({ searchResult3: { song: songs.filter((s) => `${s.title} ${s.artist} ${s.album}`.toLowerCase().includes(needle)).map(songJson) } }); }
      case "getStarred2": return ok({ starred2: { song: songs.filter((s) => stars.has(s.id)).map(songJson) } });
      case "star": q.getAll("id").forEach((i) => stars.add(i)); return ok({});
      case "unstar": q.getAll("id").forEach((i) => stars.delete(i)); return ok({});
      case "scrobble": scrobbles.push({ id: q.get("id"), submission: q.get("submission"), time: q.get("time") }); console.log("scrobble", q.get("id"), q.get("submission")); return ok({});
      case "getPlaylists": return ok({ playlists: { playlist: [...playlists.values()].map((p) => ({ id: p.id, name: p.name, owner: USER })) } });
      case "getPlaylist": { const p = playlists.get(q.get("id")!); return p ? ok({ playlist: { id: p.id, name: p.name, entry: p.ids.map((id) => ({ id })) } }) : fail(70, "not found"); }
      case "createPlaylist": { const pid = q.get("playlistId"); const ids = q.getAll("songId"); if (pid) { const p = playlists.get(pid); if (!p) return fail(70, "not found"); p.ids = ids; return ok({}); } const id = `p${playlists.size + 1}`; playlists.set(id, { id, name: q.get("name")!, ids }); return ok({ playlist: { id } }); }
      case "deletePlaylist": playlists.delete(q.get("id")!); return ok({});
      case "getCoverArt": { const id = q.get("id") ?? "x"; if (id.startsWith("ar-")) { const h = 40 + Number(id.slice(3)) * 110; return new Response(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="hsl(${h},30%,35%)"/><circle cx="200" cy="150" r="80" fill="hsl(${h},40%,75%)"/><path d="M60 400c0-90 60-140 140-140s140 50 140 140z" fill="hsl(${h},40%,75%)"/></svg>`, { headers: { "content-type": "image/svg+xml", ...cors } }); } const hue = [...id].reduce((a, c) => a + c.charCodeAt(0) * 37, 0) % 360; return new Response(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="hsl(${hue},45%,28%)"/><circle cx="200" cy="200" r="110" fill="hsl(${hue},60%,60%)" opacity=".7"/></svg>`, { headers: { "content-type": "image/svg+xml", ...cors } }); }
      case "stream": case "download": { const s = songs.find((x) => x.id === q.get("id")); if (!s) return fail(70, "not found"); return ranged(req, wav(s.duration, 220 + s.track * 110)); }
      case "savePlayQueue": playQueue = { ids: q.getAll("id"), current: q.get("current") ?? "", position: Number(q.get("position") ?? 0), changed: new Date().toISOString(), changedBy: q.get("c") ?? "" }; return ok({});
      case "getPlayQueue": return playQueue ? ok({ playQueue: { current: playQueue.current, position: playQueue.position, changed: playQueue.changed, changedBy: playQueue.changedBy, username: USER, entry: playQueue.ids.flatMap((i) => { const s = songs.find((x) => x.id === i); return s ? [songJson(s)] : []; }) } }) : ok({});
      case "__state": return ok({ playQueue, scrobbles, stars: [...stars], playlists: [...playlists.values()] });
      default: return fail(0, `unsupported: ${ep}`);
    }
  },
});
console.log(`mock navidrome on http://localhost:${port}  (demo/demo)`);
