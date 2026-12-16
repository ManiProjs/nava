import { expect, test } from "bun:test";
import { OfflineStore, extensionFor, safeName, type OfflineFiles } from "../src";

class FakeFiles implements OfflineFiles {
  files = new Map<string, number>(); gate: Map<string, () => void> = new Map(); fail = new Set<string>(); types = new Map<string, string>(); started: string[] = [];
  async init() {}
  async fetchTo(name: string, url: string, o: { onProgress(f: number): void; signal: AbortSignal }) {
    this.started.push(url);
    if (this.fail.has(url)) throw new Error("HTTP 500");
    const type = url.includes("getCoverArt") ? "image/jpeg" : this.types.get(url) ?? "audio/mpeg";
    if (this.gate.size || url.includes("hold")) await new Promise<void>((res, rej) => { this.gate.set(url, res); o.signal.addEventListener("abort", () => rej(new Error("aborted"))); });
    o.onProgress(0.5); this.files.set(name, 100);
    return { bytes: type === "audio/empty" ? 0 : 100, contentType: type === "audio/empty" ? "audio/mpeg" : type };
  }
  async rename(a: string, b: string) { this.files.set(b, this.files.get(a)!); this.files.delete(a); }
  async exists(n: string) { return this.files.has(n); } async delete(n: string) { this.files.delete(n); } async urlFor(n: string) { return "file:///" + n; }
}
const T = (id: string, extra = {}) => ({ id, title: id, artist: "A", album: "B", genre: "", duration: 100, coverArt: "c1", suffix: "flac", ...extra });
const src = { downloadUrl: (id: string) => `http://s/download?id=${id}`, coverArtUrl: (id: string | null | undefined) => (id ? `http://s/getCoverArt?id=${id}` : null) };
const mk = (f = new FakeFiles()) => { const saved: string[] = []; return { f, saved, s: new OfflineStore(f, async (e) => void saved.push(e)) }; };

test("download stores audio + shared artwork and persists the index", async () => {
  const { f, s, saved } = mk();
  await s.downloadAll([T("1"), T("2")], src);
  expect(s.statusOf("1")).toBe("downloaded"); expect(s.count).toBe(2);
  expect([...f.files.keys()].sort()).toEqual(["1.flac", "2.flac", "art_c1.jpg"]);
  expect(await s.playbackUrl("1")).toBe("file:///1.flac");
  expect(JSON.parse(saved.at(-1)!)).toHaveLength(2);
  await s.remove("1"); expect(f.files.has("art_c1.jpg")).toBe(true); await s.remove("2"); expect(f.files.has("art_c1.jpg")).toBe(false);
});

test("concurrency limited to 2, others queued; cancel queued and active", async () => {
  const f = new FakeFiles(); f.gate.set("x", () => {}); const { s } = mk(f);
  const p = [1, 2, 3].map((i) => s.download(T(String(i), { coverArt: null }), src));
  await Promise.resolve();
  expect([s.statusOf("1"), s.statusOf("2"), s.statusOf("3")]).toEqual(["downloading", "downloading", "queued"]);
  s.cancel("3"); expect(s.statusOf("3")).toBe("none");
  s.cancel("1"); await p[0]; expect(s.statusOf("1")).toBe("none"); expect(s.failure("1")).toBeUndefined();
  f.gate.get("http://s/download?id=2")!(); await p[1]; expect(s.statusOf("2")).toBe("downloaded");
});

test("failures are recorded, leave no .part, and can be retried", async () => {
  const { f, s } = mk(); f.fail.add("http://s/download?id=1");
  await s.download(T("1", { coverArt: null }), src);
  expect(s.statusOf("1")).toBe("failed"); expect(s.failure("1")).toBe("HTTP 500"); expect([...f.files.keys()]).toEqual([]);
  f.fail.clear(); await s.download(T("1", { coverArt: null }), src); expect(s.statusOf("1")).toBe("downloaded");
});

test("rejects json/xml error bodies, empty files, and local tracks", async () => {
  const { f, s } = mk(); f.types.set("http://s/download?id=j", "application/json"); f.types.set("http://s/download?id=e", "audio/empty");
  await s.download(T("j", { coverArt: null }), src); expect(s.failure("j")).toContain("refused");
  await s.download(T("e", { coverArt: null }), src); expect(s.failure("e")).toContain("empty");
  await s.download(T("l", { localPath: "/x.mp3" }), src); expect(s.statusOf("l")).toBe("none");
});

test("load drops entries whose files are gone; removeAll clears", async () => {
  const { f, s, saved } = mk(); await s.download(T("1"), src); const idx = saved.at(-1)!;
  const s2 = new OfflineStore(f, async () => {}); f.files.delete("1.flac"); await s2.load(idx); expect(s2.count).toBe(0);
  await s.removeAll(); expect(s.count).toBe(0); expect(f.files.size).toBe(0); await s2.load("not json"); expect(s2.count).toBe(0);
});

test("extension detection and safe names", () => {
  expect(extensionFor({ suffix: null }, { contentType: "audio/ogg; codecs=opus" })).toBe("ogg");
  expect(extensionFor({ suffix: undefined }, { contentType: "x", contentDisposition: 'attachment; filename="a b.M4A"' })).toBe("m4a");
  expect(extensionFor({ suffix: "FLAC!" }, { contentType: "" })).toBe("flac"); expect(extensionFor({ suffix: null }, { contentType: "weird" })).toBe("audio");
  expect(safeName("a/b:c")).toBe("a_b_c");
});
