import { expect, mock, test } from "bun:test";

const calls: string[] = [];
let expoGo = false;
let os = "android";
const player = {
  addListener: () => ({ remove() {} }), replace() {}, play() {}, pause() {}, remove() {}, setPlaybackRate() {}, volume: 1,
  setActiveForLockScreen: () => void calls.push("activate"),
  updateLockScreenMetadata: () => void calls.push("update"),
  clearLockScreenControls: () => void calls.push("clear"),
};
mock.module("expo-audio", () => ({ createAudioPlayer: () => player, setAudioModeAsync: async () => {} }));
mock.module("expo", () => ({ isRunningInExpoGo: () => expoGo }));
mock.module("react-native", () => ({ Platform: { get OS() { return os; } } }));
const { ExpoAudioEngine } = await import("../src/expo-engine");

const meta = { title: "t", artist: "a", album: "al" };
async function session() {
  calls.length = 0;
  const e = new ExpoAudioEngine();
  e.setNowPlaying(meta); await e.load("u", { autoplay: true }); e.setNowPlaying(meta); await e.stop(); e.setNowPlaying(null);
  return calls;
}

test("Expo Go on Android has no playback service, so lock screen controls are left alone", async () => {
  expoGo = true; os = "android";
  expect(await session()).toEqual([]);
});

test("a native build on Android, and iOS in Expo Go, still get lock screen controls", async () => {
  expoGo = false; os = "android";
  expect(await session()).toContain("activate");
  expoGo = true; os = "ios";
  expect(await session()).toContain("activate");
});
