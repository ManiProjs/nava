import type { ListeningEvent, MusicTrack } from "@nava/shared";
import { buildFlowQueue } from "./index";

/** Everything Flow remembers between sessions (keys mirror the Flutter app). */
export interface FlowState {
  active: boolean;
  familiarity: number;
  variety: number;
  trackFeedback: Record<string, number>;   // -2..2
  artistFeedback: Record<string, number>;  // keyed by lowercase artist, -2..2
  hidden: string[];
  excluded: string[];
  protectedIds: string[];
  playedIds: string[];
  resume: { trackId: string; positionMs: number } | null;
}
export const emptyFlow = (): FlowState => ({ active: false, familiarity: 0.62, variety: 0.68, trackFeedback: {}, artistFeedback: {}, hidden: [], excluded: [], protectedIds: [], playedIds: [], resume: null });

export interface FlowContext { tracks: MusicTrack[]; history: ListeningEvent[]; favoriteIds: Set<string>; nowMillis?: number; seed?: number }
const clampFb = (n: number) => Math.max(-2, Math.min(2, Math.round(n)));
export const artistKey = (a: string) => a.trim().toLowerCase();

/** One Flow batch honouring feedback, hidden/excluded tracks and "never this artist" (<= -2). */
export function generateFlowBatch(f: FlowState, ctx: FlowContext, excludedIds: Iterable<string>, limit = 80): MusicTrack[] {
  return buildFlowQueue({
    tracks: ctx.tracks, history: ctx.history, favoriteIds: ctx.favoriteIds, artistFeedback: f.artistFeedback, trackFeedback: f.trackFeedback,
    excludedArtistKeys: new Set(Object.entries(f.artistFeedback).filter(([, v]) => v <= -2).map(([k]) => k)),
    excludedTrackIds: new Set([...f.excluded, ...f.hidden]), excludedIds: new Set(excludedIds),
    familiarity: f.familiarity, variety: f.variety, limit, nowMillis: ctx.nowMillis, seed: ctx.seed,
  });
}

export function withArtistFeedback(f: FlowState, artist: string, value: number): FlowState {
  const k = artistKey(artist); if (!k) return f;
  const a = { ...f.artistFeedback }; if (value === 0) delete a[k]; else a[k] = clampFb(value);
  return { ...f, artistFeedback: a };
}
export const withTrackFeedback = (f: FlowState, id: string, value: number): FlowState => ({ ...f, trackFeedback: { ...f.trackFeedback, [id]: clampFb(value) } });
export const withExcluded = (f: FlowState, id: string): FlowState => ({ ...f, excluded: [...new Set([...f.excluded, id])], playedIds: [...new Set([...f.playedIds, id])] });
export const withPlayed = (f: FlowState, id: string): FlowState => (f.playedIds.includes(id) ? f : { ...f, playedIds: [...f.playedIds, id].slice(-2000) });
export const toggleProtected = (f: FlowState, id: string): FlowState => ({ ...f, protectedIds: f.protectedIds.includes(id) ? f.protectedIds.filter((x) => x !== id) : [...f.protectedIds, id] });
export const clearHidden = (f: FlowState): FlowState => ({ ...f, hidden: [], excluded: [] });
export const resetTaste = (f: FlowState): FlowState => ({ ...f, trackFeedback: {}, artistFeedback: {} });
