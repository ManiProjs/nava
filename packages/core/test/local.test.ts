import { expect, test } from "bun:test";
import { AUDIO_EXTENSIONS, isAudioName, localTrackId, readLocalTags, scanLocalFolders, type LocalFileRef, type LocalMusicBackend } from "../src";

const fx = (n: string) => Bun.file(import.meta.dir + "/fixtures/" + n);

test("reads id3 tags, genre, replaygain and cover from mp3", async () => {
  const t = await readLocalTags(fx("tagged.mp3") as unknown as Blob, "tagged.mp3");
  expect(t).toMatchObject({ title: "Tagged Song", artist: "Tag Artist", album: "Tag Album", genre: "Jazz" });
  expect(t.trackGainDb).toBeCloseTo(-7.5, 1);
  expect(t.artwork?.data.length).toBeGreaterThan(0);
});
test("reads vorbis comments + album replaygain/peak from flac", async () => {
  const t = await readLocalTags(fx("tagged.flac") as unknown as Blob, "tagged.flac");
  expect(t).toMatchObject({ title: "Flac Song", artist: "Flac Artist", album: "Flac Album" });
  expect(t.albumGainDb).toBeCloseTo(-3.2, 1); expect(t.albumPeak).toBeCloseTo(0.95, 2); expect(t.duration).toBe(2);
});
test("reads opus and m4a", async () => {
  expect((await readLocalTags(fx("tagged.opus") as unknown as Blob, "a.opus")).title).toBe("Opus Song");
  const m = await readLocalTags(fx("tagged.m4a") as unknown as Blob, "a.m4a"); expect([m.title, m.album]).toEqual(["M4A Song", "M4A Album"]);
});

function backend(files: Record<string, { name: string; modified: number; blob: Blob }>, extra: Partial<LocalMusicBackend> = {}): LocalMusicBackend & { opened: string[] } {
  const opened: string[] = [];
  return { opened, pickFolder: async () => null, playbackUrl: (r) => r.uri,
    list: async (f) => { if (f.uri === "gone") throw new Error("Folder no longer exists"); return Object.entries(files).map(([uri, v]) => ({ uri, name: v.name, size: v.blob.size, modified: v.modified })); },
    open: async (r: LocalFileRef) => { opened.push(r.uri); return files[r.uri]!.blob; }, ...extra };
}

test("scan: tags applied, bad file survives with filename, unchanged files not re-read, missing folder reported", async () => {
  const mp3 = await fx("tagged.mp3").arrayBuffer();
  const files = { "/m/a.mp3": { name: "a.mp3", modified: 1, blob: new Blob([mp3], { type: "audio/mpeg" }) }, "/m/broken.mp3": { name: "broken.mp3", modified: 1, blob: new Blob(["not audio"]) } };
  const b = backend(files, { saveArtwork: async (id) => `art/${id}.jpg` });
  const r1 = await scanLocalFolders(b, [{ id: "1", name: "M", uri: "/m" }, { id: "2", name: "Gone", uri: "gone" }], []);
  expect(r1.tracks).toHaveLength(2);
  const a = r1.tracks.find((t) => t.localPath === "/m/a.mp3")!;
  expect(a).toMatchObject({ id: localTrackId("/m/a.mp3"), title: "Tagged Song", artist: "Tag Artist", localArtworkPath: `art/${a.id}.jpg`, suffix: "mp3" });
  expect(r1.tracks.find((t) => t.localPath === "/m/broken.mp3")!.title).toBe("broken");
  expect(r1.errors.some((e) => e.includes("Gone"))).toBe(true);
  b.opened.length = 0;
  const r2 = await scanLocalFolders(b, [{ id: "1", name: "M", uri: "/m" }], r1.tracks.filter((t) => t.title !== "broken"));
  expect(r2.reused).toBe(1); expect(b.opened).toEqual(["/m/broken.mp3"]);
  files["/m/a.mp3"].modified = 2; b.opened.length = 0;
  await scanLocalFolders(b, [{ id: "1", name: "M", uri: "/m" }], r2.tracks); expect(b.opened).toContain("/m/a.mp3");
});
test("audio name detection", () => { expect(isAudioName("X.FLAC")).toBe(true); expect(isAudioName("x.txt")).toBe(false); expect(AUDIO_EXTENSIONS.has("opus")).toBe(true); });
