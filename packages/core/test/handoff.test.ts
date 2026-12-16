import { expect, test } from "bun:test";
import { bannerFor, clientNameFor, newDeviceTag, parseClientName, savePayload } from "../src";

const S = (o = {}) => ({ currentId: "t1", positionMs: 161_000, changed: "2026-01-01T10:00:10Z", changedBy: "Nava · MacBook · ab12", ...o });
const L = { currentId: "t9", positionMs: 0 };

test("client names round-trip; device names with separators are sanitised; other clients ignored", () => {
  expect(clientNameFor("Mani · iPhone", "ab12")).toBe("Nava · Mani - iPhone · ab12");
  expect(parseClientName("Nava · MacBook · ab12")).toEqual({ name: "MacBook", tag: "ab12" });
  expect(parseClientName("Nava")).toEqual({ name: "another device", tag: null });
  expect(parseClientName("Symfonium")).toBeNull();
  expect(newDeviceTag(() => 0.5)).toBe("8888");
});
test("banner shows for another device with a different queue", () => {
  expect(bannerFor({ server: S(), local: L, ownTag: "ff00", lastSeenChanged: null })).toEqual({ show: true, fromName: "MacBook", changed: "2026-01-01T10:00:10Z" });
});
test("banner hidden for own device, other clients, stale/dismissed, or matching position", () => {
  const base = { local: L, ownTag: "ab12", lastSeenChanged: null as string | null };
  expect(bannerFor({ ...base, server: S() }).show).toBe(false);
  expect(bannerFor({ ...base, ownTag: "ff00", server: S({ changedBy: "Feishin" }) }).show).toBe(false);
  expect(bannerFor({ ...base, ownTag: "ff00", lastSeenChanged: "2026-01-01T10:00:10Z", server: S() }).show).toBe(false);
  expect(bannerFor({ ...base, ownTag: "ff00", lastSeenChanged: "2026-01-01T09:00:00Z", server: S() }).show).toBe(true);
  expect(bannerFor({ ...base, ownTag: "ff00", local: { currentId: "t1", positionMs: 165_000 }, server: S() }).show).toBe(false);
  expect(bannerFor({ ...base, ownTag: "ff00", local: { currentId: "t1", positionMs: 120_000 }, server: S() }).show).toBe(true);
  expect(bannerFor({ ...base, ownTag: "ff00", server: null }).show).toBe(false);
});
test("two same-named devices still see each other (different tags)", () => {
  expect(bannerFor({ server: S({ changedBy: "Nava · iPhone · 1111" }), local: L, ownTag: "2222", lastSeenChanged: null }).show).toBe(true);
});
test("save payload drops local tracks and skips when current is local", () => {
  const T = (id: string) => ({ id, title: id, artist: "", album: "", genre: "", duration: 1 });
  expect(savePayload([T("a"), T("local:1"), T("b")], "b")).toEqual({ ids: ["a", "b"], currentId: "b" });
  expect(savePayload([T("a"), T("local:1")], "local:1")).toBeNull(); expect(savePayload([], "a")).toBeNull();
});
