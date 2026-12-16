import { expect, test } from "bun:test";
import { computeStats, filterTracks, greeting, groupAlbums, groupArtists, mostPlayedAlbums, mostPlayedArtists, smartPlaylists } from "../src/library";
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

// Ported from the Flutter app (lib/src/home_data.dart).
test("greeting follows Flutter's hour bands", () => {
  expect([4, 5, 11, 12, 16, 17, 20, 21].map(greeting)).toEqual(["Good night.", "Good morning.", "Good morning.", "Good afternoon.", "Good afternoon.", "Good evening.", "Good evening.", "Good night."]);
});
const ev = (id: string, artist: string, album: string, playedAt = 0) => ({ id, artist, album, genre: "", playedAt });
test("most played albums and artists rank by listens and skip unknown tracks", () => {
  const h = [ev("3", "Beck", "Odelay"), ev("1", "Björk", "Homogenic"), ev("2", "Björk", "Homogenic"), ev("gone", "Zed", "Z")];
  expect(mostPlayedAlbums(h, lib).map((a) => [a.album, a.count, a.track.id])).toEqual([["Homogenic", 2, "2"], ["Odelay", 1, "3"]]);
  expect(mostPlayedArtists(h, lib).map((a) => [a.artist, a.count, a.track.id])).toEqual([["Björk", 2, "1"], ["Beck", 1, "3"]]);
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
