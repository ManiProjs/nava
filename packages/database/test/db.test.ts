import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { Library, migrate, sqlStorage, type SqlDriver } from "../src";

export function bunDriver(): SqlDriver {
  const db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  return {
    exec: async (s) => void db.exec(s),
    run: async (s, p = []) => void db.query(s).run(...(p as never[])),
    all: async (s, p = []) => db.query(s).all(...(p as never[])) as never,
    transaction: async (fn) => { db.exec("BEGIN"); try { const r = await fn(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } },
  };
}
const T = (id: string, artist = "A", album = "B", title = id) => ({ id, title, artist, album, genre: "", duration: 1 });

test("migrate is idempotent", async () => {
  const d = bunDriver(); await migrate(d); await migrate(d);
  expect((await d.all<{ v: number }>("SELECT v FROM meta"))[0]!.v).toBe(1);
});

test("library cache + search escapes wildcards", async () => {
  const d = bunDriver(); await migrate(d); const l = new Library(d);
  await l.replaceTracks([T("1", "Daft Punk", "Discovery", "One More Time"), T("2", "100%", "x", "y")]);
  expect((await l.search("discov")).map((t) => t.id)).toEqual(["1"]);
  expect((await l.search("%")).map((t) => t.id)).toEqual(["2"]);
  expect(await l.allTracks()).toHaveLength(2);
});

test("history stats, favorites, playlists ordering", async () => {
  const d = bunDriver(); await migrate(d); const l = new Library(d);
  for (const [i, a] of ["X", "X", "Y"].entries()) await l.addHistory({ id: "t" + i, artist: a, album: "al", genre: "", playedAt: 100 + i });
  expect(await l.topArtists()).toEqual([{ artist: "X", count: 2 }, { artist: "Y", count: 1 }]);
  expect((await l.history()).map((e) => e.id)).toEqual(["t0", "t1", "t2"]);
  expect(await l.totalPlays()).toBe(3);
  await l.setFavorite("a", true); await l.setFavorite("b", true); await l.setFavorite("a", false);
  expect([...(await l.favorites())]).toEqual(["b"]);
  await l.savePlaylist("P", ["3", "1", "2"]); await l.savePlaylist("P", ["2", "9"]);
  expect(await l.playlists()).toEqual({ P: ["2", "9"] });
  await l.deletePlaylist("P"); expect(await l.playlists()).toEqual({});
  await l.setKv("k", "1"); await l.setKv("k", "2"); expect(await l.getKv("k")).toBe("2");
});

test("failed transaction rolls back", async () => {
  const d = bunDriver(); await migrate(d); const l = new Library(d);
  await l.replaceTracks([T("1")]);
  await expect(l.replaceTracks([T("2"), null as never])).rejects.toThrow();
  expect((await l.allTracks()).map((t) => t.id)).toEqual(["1"]);
});

test("sqlStorage: kv + library cache round trip, replace shrinks", async () => {
  const st = sqlStorage(bunDriver());
  await st.set("a", "1"); expect(await st.get("a")).toBe("1"); await st.remove("a"); expect(await st.get("a")).toBeNull();
  await st.saveLibrary!([T("1"), T("2")]); await st.saveLibrary!([T("3")]);
  expect((await st.loadLibrary!()).map((t) => t.id)).toEqual(["3"]);
});
