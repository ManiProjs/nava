import { expect, test } from "bun:test";
import { HtmlAudioEngine, type AudioElementLike, type MediaSessionLike, type EngineSnapshot } from "../src";

class FakeAudio implements AudioElementLike {
  src = ""; volume = 1; playbackRate = 1; currentTime = 0; duration = NaN; paused = true; preload = "";
  private h = new Map<string, Set<() => void>>(); playError: Error | null = null;
  async play() { if (this.playError) throw this.playError; this.paused = false; this.fire("playing"); }
  pause() { this.paused = true; this.fire("pause"); } load() { this.fire("loadstart"); } removeAttribute() { this.src = ""; }
  addEventListener(t: string, f: () => void) { (this.h.get(t) ?? this.h.set(t, new Set()).get(t)!).add(f); }
  removeEventListener(t: string, f: () => void) { this.h.get(t)?.delete(f); }
  fire(t: string) { this.h.get(t)?.forEach((f) => f()); }
}
const session = () => { const handlers: Record<string, unknown> = {}; const s: MediaSessionLike & { handlers: typeof handlers } = { metadata: null, playbackState: "none", handlers, setActionHandler: (a, h) => { handlers[a] = h; } }; return s; };

test("load/play/pause/ended map to engine states and media session", async () => {
  const a = new FakeAudio(), ms = session();
  const e = new HtmlAudioEngine({ createAudio: () => a, mediaSession: ms, makeMetadata: (m) => m });
  const seen: string[] = []; e.subscribe((s: EngineSnapshot) => seen.push(s.status));
  await e.load("http://x/1", { autoplay: true });
  expect(seen).toContain("loading"); expect(e["status"]).toBe("playing"); expect(ms.playbackState).toBe("playing");
  await e.pause(); expect(ms.playbackState).toBe("paused");
  a.fire("ended"); expect(seen.at(-1)).toBe("ended");
});

test("start position applied once media can play; autoplay block is not an error", async () => {
  const a = new FakeAudio(); const e = new HtmlAudioEngine({ createAudio: () => a, mediaSession: null });
  await e.load("u", { autoplay: false, startMs: 42_000 });
  a.fire("canplay"); expect(a.currentTime).toBe(42);
  const b = new FakeAudio(); b.playError = Object.assign(new Error("blocked"), { name: "NotAllowedError" });
  const e2 = new HtmlAudioEngine({ createAudio: () => b, mediaSession: null });
  let last: EngineSnapshot | undefined; e2.subscribe((s) => (last = s));
  await e2.load("u", { autoplay: true }); expect(last!.status).toBe("paused");
  const c = new FakeAudio(); const e3 = new HtmlAudioEngine({ createAudio: () => c, mediaSession: null });
  e3.subscribe((s) => (last = s)); c.fire("error"); expect(last!.status).toBe("error");
});

test("remote commands wired to media session; metadata and volume clamp", async () => {
  const a = new FakeAudio(), ms = session(); const e = new HtmlAudioEngine({ createAudio: () => a, mediaSession: ms, makeMetadata: (m) => m });
  const calls: string[] = [];
  e.setRemoteCommands({ play: () => calls.push("play"), pause: () => calls.push("pause"), next: () => calls.push("next"), previous: () => calls.push("prev"), seek: (ms) => calls.push("seek" + ms), stop: () => calls.push("stop") });
  (ms.handlers.nexttrack as () => void)(); (ms.handlers.seekto as (d: { seekTime: number }) => void)({ seekTime: 12 });
  expect(calls).toEqual(["next", "seek12000"]);
  e.setRemoteCommands(null); expect(ms.handlers.play).toBeNull();
  e.setNowPlaying({ title: "T", artist: "A", album: "B", artworkUrl: null, durationMs: 1 }); expect((ms.metadata as { title: string }).title).toBe("T");
  e.setNowPlaying(null); expect(ms.metadata).toBeNull();
  e.setVolume(5); expect(a.volume).toBe(1); e.setVolume(-1); expect(a.volume).toBe(0);
});

test("a paused load (restore/handoff) settles as paused after loadstart/canplay, not stuck in loading", async () => {
  const a = new FakeAudio(); const e = new HtmlAudioEngine({ createAudio: () => a, mediaSession: null });
  let last: EngineSnapshot | undefined; e.subscribe((s) => (last = s));
  await e.load("u", { autoplay: false, startMs: 5000 });
  a.fire("loadstart"); expect(last!.status).toBe("loading");
  a.fire("canplay"); expect(last!.status).toBe("paused"); expect(a.currentTime).toBe(5);
  a.paused = true; a.fire("playing"); expect(last!.status).toBe("paused");
});

test("castPicker: null without a browser picker; opens Remote Playback or the AirPlay picker, and a dismissed picker is not an error", async () => {
  const bare = new FakeAudio();
  expect(new HtmlAudioEngine({ createAudio: () => bare, mediaSession: null }).castPicker()).toBeNull();
  let prompts = 0;
  const chrome = Object.assign(new FakeAudio(), { remote: { prompt: async () => { prompts++; throw new Error("dismissed"); } } });
  const pick = new HtmlAudioEngine({ createAudio: () => chrome, mediaSession: null }).castPicker()!;
  await pick(); expect(prompts).toBe(1);
  let shown = 0;
  const safari = Object.assign(new FakeAudio(), { webkitShowPlaybackTargetPicker: () => { shown++; } });
  await new HtmlAudioEngine({ createAudio: () => safari, mediaSession: null }).castPicker()!(); expect(shown).toBe(1);
});
