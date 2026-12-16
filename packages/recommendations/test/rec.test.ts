import { expect, test } from "bun:test";
import { buildFlowQueue, recommendTracks, seededRandom } from "../src";
import { replayGainVolume, type MusicTrack } from "@nava/shared";

const mk = (id: string, artist: string, album = "Al", genre = "rock"): MusicTrack => ({ id, title: id, artist, album, genre, duration: 200 });
const lib = ["a", "b", "c", "d", "e", "f"].flatMap((x, i) => [mk(x + "1", x.toUpperCase(), "A" + i), mk(x + "2", x.toUpperCase(), "A" + i)]);

test("seeded flow is deterministic and respects limit/exclusions", () => {
  const o = { tracks: lib, history: [], seed: 7, limit: 6, excludedTrackIds: new Set(["a1"]), nowMillis: 0 };
  const a = buildFlowQueue(o), b = buildFlowQueue(o);
  expect(a.map((t) => t.id)).toEqual(b.map((t) => t.id));
  expect(a).toHaveLength(6);
  expect(a.find((t) => t.id === "a1")).toBeUndefined();
  expect(buildFlowQueue({ ...o, tracks: [] })).toEqual([]);
});

test("flow spreads artists (variety) and drops strongly disliked tracks", () => {
  const q = buildFlowQueue({ tracks: lib, history: [], seed: 3, limit: 12, variety: 1, trackFeedback: { b1: -2 } });
  expect(q.find((t) => t.id === "b1")).toBeUndefined();
  const firstFive = q.slice(0, 5).map((t) => t.artist);
  expect(new Set(firstFive).size).toBeGreaterThanOrEqual(4);
});

test("familiar artists are favoured by history", () => {
  const hist = Array.from({ length: 10 }, (_, i) => ({ id: "c1", artist: "C", album: "A2", playedAt: 1000 + i, genre: "rock" }));
  const q = buildFlowQueue({ tracks: lib, history: hist, seed: 1, limit: 12, familiarity: 1, variety: 0, nowMillis: 2000 });
  expect(q.slice(0, 4).filter((t) => t.artist === "C").length).toBeGreaterThanOrEqual(1);
});

test("recommendTracks prefers listened artists, excludes current, avoids replays", () => {
  const hist = [{ id: "a1", artist: "A", album: "A0", playedAt: 1, genre: "" }];
  const r = recommendTracks(lib, hist, { currentId: "a1", limit: 3 });
  expect(r[0]!.id).toBe("a2");
  expect(r.find((t) => t.id === "a1")).toBeUndefined();
  expect(recommendTracks([], hist)).toEqual([]);
});

test("seededRandom reproducible", () => { expect(seededRandom(5)()).toBe(seededRandom(5)()); });

test("replayGain volume clamps and respects peak", () => {
  expect(replayGainVolume({})).toBe(1);
  expect(replayGainVolume({ trackGainDb: -6 })).toBeCloseTo(0.501, 2);
  expect(replayGainVolume({ trackGainDb: 6 })).toBe(1);
  expect(replayGainVolume({ trackGainDb: 3, trackPeak: 1.5 })).toBeCloseTo(10 ** ((-20 * Math.log10(1.5)) / 20), 3);
  expect(replayGainVolume({ trackGainDb: -6, albumGainDb: -12 }, { useAlbumGain: true })).toBeCloseTo(0.251, 2);
});
