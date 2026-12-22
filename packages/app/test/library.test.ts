import { expect, test } from "bun:test";
import { computeStats, filterTracks, groupAlbums, groupArtists, mostPlayedAlbums, smartPlaylists, startTimes, trackNote, discover, inAlbumOrder, carSections, searchGroups } from "../src/library";
const T = (id: string, artist: string, album: string, title = id, duration = 120) => ({ id, title, artist, album, genre: "", duration });
const lib = [T("1", "Björk", "Homogenic"), T("2", "Björk", "Homogenic"), T("3", "Beck", "Odelay"), T("4", "björk", "Vespertine")];
test("groups are case-insensitive and sorted", () => {
  expect(groupAlbums(lib).map((a) => a.album)).toEqual(["Homogenic", "Odelay", "Vespertine"]);
  const a = groupArtists(lib); expect(a.map((x) => [x.artist, x.trackCount])).toEqual([["Beck", 1], ["Björk", 3]]);
});
test("stats ignore unknown tracks in top tracks and sum minutes", () => {
  const h = ["1", "1", "3", "zz"].map((id, i) => ({ id, artist: id === "3" ? "Beck" : "Björk", album: "x", genre: "", playedAt: i }));
  const s = computeStats(h, lib);
  expect(s.plays).toBe(4); expect(s.topArtists[0]).toEqual({ artist: "Björk", count: 3 }); expect(s.topTracks.map((t) => t.track.id)).toEqual(["1", "3"]);
  expect(s.minutes).toBe(6);
});
test("filter requires all words", () => { expect(filterTracks(lib, "bjö homo").map((t) => t.id)).toEqual(["1", "2"]); expect(filterTracks(lib, " ")).toEqual([]); });

const ev = (id: string, artist: string, album: string, playedAt = 0) => ({ id, artist, album, genre: "", playedAt });
// Ported from the Flutter app (lib/src/home_data.dart).
test("most played albums rank by listens and skip unknown tracks", () => {
  const h = [ev("3", "Beck", "Odelay"), ev("1", "Björk", "Homogenic"), ev("2", "Björk", "Homogenic"), ev("gone", "Zed", "Z")];
  expect(mostPlayedAlbums(h, lib).map((a) => [a.album, a.count, a.track.id])).toEqual([["Homogenic", 2, "2"], ["Odelay", 1, "3"]]);
});
test("smart playlists: empty ones are omitted, favorites count as forgotten after 30 days", () => {
  const now = 100 * 86_400_000;
  const tracks = [T("a", "A", "x", "a", 100), T("b", "B", "y", "b", 400), T("c", "C", "z", "c", 0)];
  const lists = smartPlaylists([ev("a", "A", "x", now - 1), ev("b", "B", "y", now - 40 * 86_400_000), ev("b", "B", "y", now - 39 * 86_400_000)], tracks, new Set(["a", "b"]), now);
  expect(lists.map((l) => [l.id, l.tracks.map((t) => t.id)])).toEqual([
    ["recently-played", ["b", "a"]], ["most-played", ["b", "a"]], ["never-played", ["c"]], ["forgotten-favorites", ["b"]], ["short-and-sweet", ["a"]],
  ]);
  expect(smartPlaylists([], [], new Set(), now)).toEqual([]);
});

test("running order: each song starts when the ones before it have finished", () => {
  expect(startTimes(1_000_000, 30_000, [{ duration: 200 }, { duration: 100 }, { duration: 50 }])).toEqual([1_030_000, 1_230_000, 1_330_000]);
  expect(startTimes(5, -10, [{ duration: 1 }])).toEqual([5]); // a finished song never pushes times into the past
});

test("running order: one true fact about each song, most telling first", () => {
  const now = new Date(2026, 11, 16, 21, 0).getTime();
  const day = 86_400_000;
  const t = { id: "a", artist: "Aurora Vale" };
  const play = (id: string, playedAt: number, artist = "Aurora Vale") => ({ id, artist, album: "x", genre: "", playedAt });
  expect(trackNote(t, [], new Set(["a"]), now)).toBe("Favorite, never played");
  expect(trackNote(t, [], new Set(), now)).toBe("Never played");
  expect(trackNote(t, [play("b", now - day)], new Set(), now)).toBe("New to you from an artist you play");
  expect(trackNote(t, [play("a", new Date(2026, 9, 2).getTime())], new Set(), now)).toBe("Not heard since October");
  expect(trackNote(t, [play("a", new Date(2025, 9, 2).getTime())], new Set(), now)).toBe("Not heard since October 2025");
  expect(trackNote(t, [play("a", now - day), play("a", now - 2 * day)], new Set(), now)).toBe("You play this around now");
  const mornings = [1, 2, 3].map((d) => play("a", new Date(2026, 11, 16 - d, 8, 0).getTime()));
  expect(trackNote(t, mornings, new Set(), now)).toBe("Played 3 times");
  expect(trackNote(t, mornings, new Set(["a"]), now)).toBe("Favorite, played 3 times");
  expect(trackNote(t, [play("a", now - day * 3 - 36_000_000)], new Set(), now)).toBe("Played once");
});

test("discover: unplayed albums by artists you play, songs not heard in a month, other unplayed albums", () => {
  const now = 100 * 86_400_000;
  const tr = (id: string, artist: string, album: string) => ({ id, artist, album, title: id, genre: "", duration: 100 });
  const lib = [tr("a1", "A", "Old"), tr("a2", "A", "New"), tr("b1", "B", "Lately"), tr("c1", "C", "Stranger")];
  const heard = (id: string, artist: string, album: string, daysAgo: number) => ({ id, artist, album, genre: "", playedAt: now - daysAgo * 86_400_000 });
  const d = discover(lib, [heard("a1", "A", "Old", 60), heard("b1", "B", "Lately", 1)], new Set(), now);
  expect(d.fromArtists.map((g) => g.album)).toEqual(["New"]);
  expect(d.again.map((t) => t.id)).toEqual(["a1"]);
  expect(d.unplayed.map((g) => g.album)).toEqual(["Stranger"]);
});

test("discover: rows by artist, genre, time of day and neglected favorites", () => {
  const now = 100 * 86_400_000 + 20 * 3_600_000;
  const tr = (id: string, artist: string, genre: string) => ({ id, artist, album: artist + " LP", title: id, genre, duration: 100 });
  const lib = [tr("a1", "A", "jazz"), tr("a2", "A", "jazz"), tr("a3", "A", "jazz"), tr("b1", "B", "rock"), tr("b2", "B", "rock"), tr("c1", "C", "folk")];
  const heard = (id: string, artist: string, daysAgo: number) => ({ id, artist, album: artist + " LP", genre: "jazz", playedAt: now - daysAgo * 86_400_000 });
  const d = discover(lib, [heard("a1", "A", 1), heard("a1", "A", 2)], new Set(["b1"]), now);
  expect(d.because.map((r) => [r.artist, r.tracks.map((t) => t.id)])).toEqual([["A", ["a2", "a3"]]]);
  expect(d.aroundNow.map((t) => t.id)).toEqual(["a1"]);
  expect(d.favorites.map((t) => t.id)).toEqual(["b1"]);
  expect(d.genres[0]).toEqual({ genre: "jazz", tracks: [lib[1]!, lib[2]!, lib[0]!] });
  expect(d.newArtists.map((t) => t.artist)).toEqual(["C"]);
});

test("inAlbumOrder: disc, then track number, unnumbered songs last by title", () => {
  const s = (id: string, disc: number | null, track: number | null) => ({ id, title: id, artist: "A", album: "L", genre: "", duration: 1, disc, track });
  expect(inAlbumOrder([s("z", null, null), s("d2", 2, 1), s("b", 1, 2), s("a", null, 1), s("c", null, null)]).map((t) => t.id)).toEqual(["a", "b", "d2", "c", "z"]);
});

test("car lists show favorites, recent plays and playlists, and skip what the library no longer has", () => {
  const h = [ev("1", "Björk", "Homogenic", 1), ev("3", "Beck", "Odelay", 2), ev("1", "Björk", "Homogenic", 3)];
  const s = carSections(lib, new Set(["2", "gone"]), { Mix: ["4", "gone"], Empty: ["gone"] }, h);
  expect(s.map((x) => [x.title, x.tracks.map((t) => t.id)])).toEqual([["Favorites", ["2"]], ["Recently played", ["1", "3"]], ["Mix", ["4"]]]);
});

test("search groups: artists and albums match by name, whole-name and prefix matches first", () => {
  const l = [...lib, T("5", "Beck Hansen", "Sea Change"), T("6", "Cibo Matto", "Becky")];
  const r = searchGroups(l, "beck");
  expect(r.artists.map((a) => a.artist)).toEqual(["Beck", "Beck Hansen"]);
  expect(r.albums.map((a) => a.album)).toEqual(["Becky"]);
  expect(searchGroups(l, "sea chan").albums.map((a) => a.album)).toEqual(["Sea Change"]);
  expect(searchGroups(l, "homogenic").albums[0]!.tracks).toHaveLength(2);
  expect(searchGroups(l, "  ")).toEqual({ artists: [], albums: [] });
  expect(searchGroups(l, "zzz")).toEqual({ artists: [], albums: [] });
});

test("rediscover: three plays or more, nothing in the last 180 days, most played first", () => {
  const now = 400 * 86_400_000, old = now - 200 * 86_400_000;
  const tracks = [T("a", "A", "x"), T("b", "B", "y"), T("c", "C", "z"), T("d", "D", "w")];
  const plays = [...Array(5).fill(0).map((_, i) => ev("a", "A", "x", old - i)), ...Array(3).fill(0).map((_, i) => ev("b", "B", "y", old - i)),
    ...Array(3).fill(0).map((_, i) => ev("c", "C", "z", now - 1000 - i)), ev("d", "D", "w", old), ev("d", "D", "w", old - 1)];
  expect(smartPlaylists(plays, tracks, new Set(), now).find((l) => l.id === "rediscover")?.tracks.map((t) => t.id)).toEqual(["a", "b"]);
  expect(smartPlaylists([], tracks, new Set(), now).some((l) => l.id === "rediscover")).toBe(false);
});
