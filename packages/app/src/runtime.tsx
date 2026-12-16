import React, { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { useStore } from "zustand";
import { PlayerController, type AudioEngine, type PlayerState } from "@nava/player";
import { FlowSession, QueueSync, createAppStore, type AppStore } from "@nava/state";
import { OfflineStore, type LocalMusicBackend, type OfflineFiles } from "@nava/core";
import type { FetchLike } from "@nava/api";
import { Keys, isLocalTrack, type AppStorage, type MusicTrack } from "@nava/shared";
import type { FlowState } from "@nava/recommendations";
import { carSections } from "./library";

export type NavaPlatform = "ios" | "android" | "web" | "desktop";
export type AppFetch = FetchLike;

/** Platform capabilities injected by each app shell. Missing = feature hidden. */
export interface PlatformServices { offlineFiles?: OfflineFiles; localMusic?: LocalMusicBackend; deviceName?: string; car?: CarBridge }

/** A car dashboard: it shows the lists it is given and reports which song was tapped. */
export interface CarBridge {
  publish(sections: { id: string; title: string; items: { title: string; subtitle: string }[] }[]): void;
  onSelect(listener: (sectionId: string, index: number) => void): () => void;
}

type Store = ReturnType<typeof createAppStore>;
interface Runtime { store: Store; player: PlayerController; platform: NavaPlatform; offline: OfflineStore | null; flow: FlowSession; sync: QueueSync; services: PlatformServices }
const Ctx = createContext<Runtime | null>(null);
const NO_SERVICES: PlatformServices = {};

export function RuntimeProvider({ engine, storage, platform, fetch, services = NO_SERVICES, children }: {
  engine: AudioEngine; storage: AppStorage; platform: NavaPlatform; fetch?: AppFetch; services?: PlatformServices; children: React.ReactNode;
}) {
  const rt = useMemo<Runtime>(() => {
    const offline = services.offlineFiles ? new OfflineStore(services.offlineFiles, (enc) => storage.set(Keys.offlineIndex, enc)) : null;
    const store = createAppStore({ storage, fetch, offline: offline ?? undefined, localMusic: services.localMusic, defaultDeviceName: services.deviceName });
    const player = new PlayerController(engine, {
      resolve: async (t: MusicTrack) => {
        if (isLocalTrack(t)) { const u = await services.localMusic?.playbackUrl({ uri: t.localPath! }); return u ? { url: u, offline: true } : null; }
        const off = offline ? await offline.playbackUrl(t.id).catch(() => null) : null;
        if (off) return { url: off, offline: true };
        const c = store.getState().client();
        return c ? { url: c.streamUrl(t.id), offline: false } : null;
      },
      artwork: (t: MusicTrack) => t.localArtworkPath ?? store.getState().client()?.coverArtUrl(t.coverArt, 512) ?? null,
    });
    const flow = new FlowSession(player, () => { const s = store.getState(); return { tracks: s.libraryTracks().filter((t) => !s.dismissedTracks.includes(t.id)), history: s.history, favoriteIds: s.favorites }; }, storage, () => store.getState().trackIndex());
    const sync = new QueueSync({ player, storage, client: () => store.getState().client(), ownTag: () => store.getState().deviceTag, canSaveToServer: () => !store.getState().offlineMode && !flow.state.active });
    player.onTrackStart = (t) => { store.getState().onTrackStart(t); void flow.onTrackChanged(t); };
    player.onProgress = (ms) => store.getState().onProgress(ms);
    return { store, player, platform, offline, flow, sync, services };
  }, [engine, storage, platform, fetch, services]);

  useEffect(() => {
    let off = false;
    (async () => {
      await rt.store.getState().hydrate(); 
      if (off) return;
      await rt.flow.load(); 
      await rt.sync.restoreLocal(); 
      if (rt.store.getState().connection === "connected") void rt.sync.check();
    })();
    // Save on background, check the server again on return (handoff).
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") void rt.sync.check(); else void rt.sync.onBackground(); });
    const unsubPrefs = rt.store.subscribe((s, prev) => {
      if (s.playback !== prev.playback) rt.player.updateSettings({ replayGainEnabled: s.playback.replayGain, replayGainAlbumMode: s.playback.replayGainAlbum, replayGainPreampDb: s.playback.replayGainPreampDb, rate: s.playback.speed, autoAdvance: s.playback.autoAdvance });
    });
    rt.player.updateSettings({ replayGainEnabled: rt.store.getState().playback.replayGain, rate: rt.store.getState().playback.speed });
    
    const car = rt.services.car;
    const lists = () => { const s = rt.store.getState(); return carSections(s.libraryTracks(), s.favorites, s.playlists, s.history); };
    const publish = () => car?.publish(lists().map((l) => ({ id: l.id, title: l.title, items: l.tracks.map((t) => ({ title: t.title, subtitle: t.artist })) })));
    publish();
    const unsubCar = car && rt.store.subscribe((s, prev) => {
      if (s.library !== prev.library || s.localTracks !== prev.localTracks || s.favorites !== prev.favorites || s.playlists !== prev.playlists || s.history !== prev.history) publish();
    });
    const unsubSelect = car?.onSelect((id, index) => { const l = lists().find((x) => x.id === id); if (l?.tracks[index]) void rt.player.playQueue(l.tracks, index); });
    return () => { off = true; unsubCar?.(); unsubSelect?.(); sub.remove(); unsubPrefs(); rt.sync.dispose(); rt.player.dispose(); };
  }, [rt]);
  return <Ctx.Provider value={rt}>{children}</Ctx.Provider>;
}

const useRt = () => { const r = useContext(Ctx); if (!r) throw new Error("RuntimeProvider missing"); return r; };
export const usePlatform = () => useRt().platform;
export const usePlayer = () => useRt().player;
export const useServices = () => useRt().services;
export function useApp<T>(sel: (s: AppStore) => T): T { return useStore(useRt().store, sel); }
export const useAppActions = () => useRt().store.getState();
export function usePlayerState(): PlayerState {
  const p = usePlayer();
  return useSyncExternalStore((cb) => p.subscribe(cb), () => p.state, () => p.state);
}

/** Download manager (null where the platform has no file backend). */
export function useOffline() {
  const o = useRt().offline;
  useSyncExternalStore((cb) => (o ? o.subscribe(cb) : () => {}), () => o?.version ?? 0, () => 0);
  return o;
}
export function useFlowState(): FlowState {
  const f = useRt().flow;
  return useSyncExternalStore((cb) => f.subscribe(cb), () => f.state, () => f.state);
}
export const useFlow = () => useRt().flow;
export function useHandoff() {
  const s = useRt().sync;
  useSyncExternalStore((cb) => s.subscribe(cb), () => s.banner, () => s.banner);
  return s;
}
