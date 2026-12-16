import type { MusicTrack } from "@nava/shared";

export type RepeatMode = "off" | "all" | "one";

export interface QueueState {
  tracks: MusicTrack[];
  index: number; // -1 when empty
  shuffle: boolean;
  repeat: RepeatMode;
  /** play order when shuffled (indexes into tracks) */
  order: number[];
}

export const emptyQueue = (): QueueState => ({ tracks: [], index: -1, shuffle: false, repeat: "off", order: [] });

const identity = (n: number) => Array.from({ length: n }, (_, i) => i);

function shuffled(n: number, keepFirst: number, rnd: () => number): number[] {
  const rest = identity(n).filter((i) => i !== keepFirst);
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j]!, rest[i]!]; }
  return keepFirst >= 0 ? [keepFirst, ...rest] : rest;
}

export function setQueue(s: QueueState, tracks: MusicTrack[], startIndex = 0, rnd: () => number = Math.random): QueueState {
  const index = tracks.length ? Math.min(Math.max(startIndex, 0), tracks.length - 1) : -1;
  return { ...s, tracks, index, order: s.shuffle ? shuffled(tracks.length, index, rnd) : identity(tracks.length) };
}

export const current = (s: QueueState): MusicTrack | null => s.tracks[s.index] ?? null;

/** Next index honouring shuffle/repeat. `auto` = natural end of track (repeat-one replays). */
export function nextIndex(s: QueueState, auto: boolean): number | null {
  if (!s.tracks.length) return null;
  if (auto && s.repeat === "one") return s.index;
  const pos = s.order.indexOf(s.index);
  if (pos < s.order.length - 1) return s.order[pos + 1]!;
  return s.repeat === "all" ? s.order[0]! : null;
}

export function prevIndex(s: QueueState): number | null {
  if (!s.tracks.length) return null;
  const pos = s.order.indexOf(s.index);
  if (pos > 0) return s.order[pos - 1]!;
  return s.repeat === "all" ? s.order[s.order.length - 1]! : 0;
}

export function jump(s: QueueState, index: number | null): QueueState {
  return index == null ? s : { ...s, index };
}

export function setShuffle(s: QueueState, on: boolean, rnd: () => number = Math.random): QueueState {
  return { ...s, shuffle: on, order: on ? shuffled(s.tracks.length, s.index, rnd) : identity(s.tracks.length) };
}

export const setRepeat = (s: QueueState, repeat: RepeatMode): QueueState => ({ ...s, repeat });
export const cycleRepeat = (s: QueueState): QueueState =>
  setRepeat(s, s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off");

/** Insert directly after the current track ("play next"). */
export function playNext(s: QueueState, t: MusicTrack): QueueState {
  const at = s.index + 1;
  const tracks = [...s.tracks.slice(0, at), t, ...s.tracks.slice(at)];
  const order = s.order.map((i) => (i >= at ? i + 1 : i));
  const pos = s.order.indexOf(s.index);
  order.splice(pos + 1, 0, at);
  return { ...s, tracks, order: s.tracks.length ? order : [0], index: s.tracks.length ? s.index : 0 };
}

export function enqueue(s: QueueState, t: MusicTrack): QueueState {
  const tracks = [...s.tracks, t];
  return { ...s, tracks, index: s.index < 0 ? 0 : s.index, order: [...s.order, tracks.length - 1] };
}

export function removeAt(s: QueueState, i: number): QueueState {
  if (i < 0 || i >= s.tracks.length) return s;
  const tracks = s.tracks.filter((_, k) => k !== i);
  const order = s.order.filter((o) => o !== i).map((o) => (o > i ? o - 1 : o));
  let index = s.index;
  if (i < index) index -= 1;
  else if (i === index) index = Math.min(index, tracks.length - 1);
  return { ...s, tracks, order, index: tracks.length ? index : -1 };
}

/** Drag-reorder in the visible (unshuffled) list; keeps the playing track. */
export function move(s: QueueState, from: number, to: number): QueueState {
  if (from === to || from < 0 || to < 0 || from >= s.tracks.length || to >= s.tracks.length) return s;
  const tracks = [...s.tracks];
  const [t] = tracks.splice(from, 1);
  tracks.splice(to, 0, t!);
  const remap = (i: number) => (i === from ? to : from < to ? (i > from && i <= to ? i - 1 : i) : (i >= to && i < from ? i + 1 : i));
  return { ...s, tracks, index: remap(s.index), order: s.order.map(remap) };
}
