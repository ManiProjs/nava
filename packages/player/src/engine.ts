import type { MusicTrack } from "@nava/shared";
import { replayGainVolume } from "@nava/shared";

export type EngineStatus = "idle" | "loading" | "playing" | "paused" | "ended" | "error";

export interface EngineSnapshot { status: EngineStatus; positionMs: number; durationMs: number; error?: string }

export interface NowPlayingMeta {
  title: string; artist: string; album: string; artworkUrl: string | null; durationMs: number;
}

export interface RemoteCommands {
  play(): void; pause(): void; next(): void; previous(): void; seek(ms: number): void; stop(): void;
}

/**
 * Platform audio backend. Implementations: expo-audio (mobile), HTMLAudioElement + MediaSession (web/desktop).
 * The engine only plays ONE resolved URL at a time; queue logic lives in PlayerController.
 */
export interface AudioEngine {
  load(url: string, opts: { autoplay: boolean; startMs?: number }): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  stop(): Promise<void>;
  seek(ms: number): Promise<void>;
  setVolume(v: number): void;   // 0..1 (ReplayGain applied by controller)
  setRate(r: number): void;
  /** Lock-screen / media-session metadata (no-op where unsupported). */
  setNowPlaying(meta: NowPlayingMeta | null): void;
  /** Register hardware/OS transport commands. */
  setRemoteCommands(c: RemoteCommands | null): void;
  subscribe(listener: (s: EngineSnapshot) => void): () => void;
  dispose(): void;
}

export interface PlayerSettings {
  replayGainEnabled: boolean; replayGainAlbumMode: boolean; replayGainPreampDb: number; rate: number; autoAdvance: boolean;
}
export const defaultPlayerSettings: PlayerSettings = { replayGainEnabled: false, replayGainAlbumMode: false, replayGainPreampDb: 0, rate: 1, autoAdvance: true };

/** Where the controller gets a playable URL: offline file first, else server stream. */
export interface SourceResolver { resolve(t: MusicTrack): { url: string; offline: boolean } | null | Promise<{ url: string; offline: boolean } | null>; artwork(t: MusicTrack): string | null }

export const volumeFor = (t: MusicTrack, s: PlayerSettings) =>
  s.replayGainEnabled ? replayGainVolume(t, { useAlbumGain: s.replayGainAlbumMode, preampDb: s.replayGainPreampDb }) : 1;
