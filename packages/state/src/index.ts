import { createStore } from "zustand/vanilla";
import { NavidromeClient, type FetchLike } from "@nava/api";
import { Keys, CredentialsSchema, loadLibraryChunked, saveLibraryChunked, type AppStorage, type ListeningEvent, type MusicTrack, type NavidromeCredentials, type ThemeName } from "@nava/shared";
import { ScrobbleQueue, ScrobbleTracker, clientNameFor, decodeSyncState, isLocalId, newDeviceTag, scanLocalFolders, syncWithServer, type LocalFolder, type LocalMusicBackend, type OfflineStore, type SyncRemote } from "@nava/core";
import { NavidromeError } from "@nava/api";

export type ConnectionStatus = "unknown" | "connecting" | "connected" | "offline" | "error";

export interface PlaybackPrefs { autoAdvance: boolean; speed: number; replayGain: boolean; replayGainAlbum: boolean; replayGainPreampDb: number; visualizer: boolean }
export const defaultPlayback: PlaybackPrefs = { autoAdvance: true, speed: 1, replayGain: false, replayGainAlbum: false, replayGainPreampDb: 0, visualizer: true };

export interface AppState {
  offlineMode: boolean;
  guest: boolean;
  localFolders: LocalFolder[];
  localTracks: MusicTrack[];
  showLocal: boolean;
  localScan: { running: boolean; done: number; total: number; errors: string[] };
  playback: PlaybackPrefs;
  deviceName: string;
  deviceTag: string;
  dismissedTracks: string[];
  /** Recent searches, newest first. Stays on this device. */
  searches: string[];
  ready: boolean;
  theme: ThemeName;
  reduceMotion: boolean;
  credentials: NavidromeCredentials | null;
  /** Every server sign-in kept on this device, so one tap switches between them. Includes the active one. */
  accounts: NavidromeCredentials[];
  /** The sign-in form is open to add another account while one is still signed in. */
  addingAccount: boolean;
  connection: ConnectionStatus;
  connectionError: string | null;
  library: MusicTrack[];
  libraryLoading: boolean;
  favorites: Set<string>;
  playlists: Record<string, string[]>;
  history: ListeningEvent[];
  scrobbleEnabled: boolean;
  syncEnabled: boolean;
  lastSync: { at: number; errors: string[]; pushed: number; pulled: number } | null;
}

export interface AppActions {
  setGuest(v: boolean): Promise<void>;
  setShowLocal(v: boolean): Promise<void>;
  addLocalFolder(): Promise<void>;
  removeLocalFolder(id: string): Promise<void>;
  rescanLocal(): Promise<void>;
  setPlayback(p: Partial<PlaybackPrefs>): Promise<void>;
  setDeviceName(n: string): Promise<void>;
  renamePlaylist(from: string, to: string): Promise<boolean>;
  duplicatePlaylist(name: string): Promise<string | null>;
  addToPlaylist(name: string, ids: string[]): Promise<void>;
  dismissTrack(id: string): Promise<void>;
  addSearch(q: string): Promise<void>;
  removeSearch(q: string): Promise<void>;
  clearSearches(): Promise<void>;
  /** Every track Nava knows about (server cache, local, downloaded) keyed by id. */
  trackIndex(): Map<string, MusicTrack>;
  /** What the Library shows right now (honours local/server source and offline mode). */
  libraryTracks(): MusicTrack[];
  clientName(): string;
  hydrate(): Promise<void>;
  signIn(c: NavidromeCredentials): Promise<void>;
  signOut(): Promise<void>;
  switchAccount(id: string): Promise<void>;
  removeAccount(id: string): Promise<void>;
  setAddingAccount(v: boolean): void;
  refreshLibrary(): Promise<void>;
  setTheme(t: ThemeName): Promise<void>;
  setReduceMotion(v: boolean): Promise<void>;
  toggleFavorite(id: string): Promise<void>;
  savePlaylist(name: string, ids: string[]): Promise<void>;
  deletePlaylist(name: string): Promise<void>;
  recordPlay(e: ListeningEvent): Promise<void>;
  setScrobbleEnabled(v: boolean): Promise<void>;
  setSyncEnabled(v: boolean): Promise<void>;
  sync(): Promise<void>;
  /** feed player progress; handles scrobble thresholds + now-playing. */
  onTrackStart(t: MusicTrack): void;
  onProgress(positionMs: number): void;
  flushScrobbles(): Promise<number>;
  client(): NavidromeClient | null;
}

export type AppStore = AppState & AppActions;
/** One account on one server: `name@https://server`. */
export const accountId = (c: NavidromeCredentials) => `${c.username}@${c.baseUrl.trim().replace(/\/+$/, "")}`;
export interface Deps { offline?: OfflineStore; localMusic?: LocalMusicBackend; defaultDeviceName?: string; storage: AppStorage; now?: () => number; makeClient?: (c: NavidromeCredentials) => NavidromeClient; fetch?: FetchLike }

const parse = <T,>(raw: string | null, fallback: T): T => { try { return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; } };
const MAX_HISTORY = 5000;
const MAX_SEARCHES = 12;

export function createAppStore(deps: Deps) {
  const now = deps.now ?? Date.now;
  let clientName = "Nava";
  const make = deps.makeClient ?? ((c) => new NavidromeClient(c, { fetch: deps.fetch, clientName }));
  let apiClient: NavidromeClient | null = null;
  let queue = new ScrobbleQueue();
  const tracker = new ScrobbleTracker();
  let currentTrack: MusicTrack | null = null;
  const save = (k: string, v: unknown) => deps.storage.set(k, JSON.stringify(v));

  const accountOf = accountId;
  const withAccount = (list: NavidromeCredentials[], c: NavidromeCredentials) => [...list.filter((a) => accountOf(a) !== accountOf(c)), c];

  return createStore<AppStore>()((set, get) => {
  /**
   * Playlists, favorites and history stay on the device. What must not cross accounts: the sync snapshot (it would
   * read the new server's differences as deletions), unsent plays, searches, and permission to upload.
   */
  async function forgetOtherAccount(c: NavidromeCredentials) {
    const last = await deps.storage.get(Keys.lastAccount);
    if (last === accountOf(c)) return;
    await deps.storage.remove(Keys.syncState);
    if (last) {
      queue = new ScrobbleQueue();
      await deps.storage.remove(Keys.scrobbleQueue);
      await deps.storage.remove(Keys.handoffSeen);
      set({ syncEnabled: false, searches: [], lastSync: null });
      await save(Keys.syncEnabled, false); await save(Keys.searchHistory, []);
    }
    await deps.storage.set(Keys.lastAccount, accountOf(c));
  }
  return {
    offlineMode: false, guest: false, localFolders: [], localTracks: [], showLocal: false, localScan: { running: false, done: 0, total: 0, errors: [] },
    playback: defaultPlayback, deviceName: deps.defaultDeviceName ?? "Device", deviceTag: "0000", dismissedTracks: [], searches: [],
    ready: false, theme: "dark", reduceMotion: false, credentials: null, accounts: [], addingAccount: false, connection: "unknown", connectionError: null,
    library: [], libraryLoading: false, favorites: new Set(), playlists: {}, history: [],
    scrobbleEnabled: true, syncEnabled: false, lastSync: null,

    client: () => apiClient,

    async hydrate() {
      const s = deps.storage;
      let tag = await s.get(Keys.deviceTag); if (!tag) { tag = newDeviceTag(); await s.set(Keys.deviceTag, tag); }
      const deviceName = (await s.get(Keys.deviceName)) ?? deps.defaultDeviceName ?? "Device";
      clientName = clientNameFor(deviceName, tag);
      if (deps.offline) await deps.offline.load(await s.get(Keys.offlineIndex)).catch(() => {});
      const theme = parse<ThemeName>(await s.get(Keys.theme), "dark");
      const creds = CredentialsSchema.safeParse(parse(await s.get(Keys.credentials), null));
      queue = ScrobbleQueue.decode(await s.get(Keys.scrobbleQueue));
      let accounts = parse<unknown[]>(await s.get(Keys.accounts), []).flatMap((a) => { const r = CredentialsSchema.safeParse(a); return r.success ? [r.data] : []; });
      if (creds.success) accounts = withAccount(accounts, creds.data); // installs from before accounts were kept
      set({
        accounts,
        theme: ["dark", "amoled", "light"].includes(theme) ? theme : "dark",
        reduceMotion: parse(await s.get(Keys.reduceMotion), false),
        favorites: new Set(parse<string[]>(await s.get(Keys.favorites), [])),
        playlists: parse(await s.get(Keys.playlists), {}),
        history: parse(await s.get(Keys.history), []),
        searches: parse(await s.get(Keys.searchHistory), []),
        scrobbleEnabled: parse(await s.get(Keys.scrobbleEnabled), true),
        syncEnabled: parse(await s.get(Keys.syncEnabled), false),
        deviceName, deviceTag: tag, guest: parse(await s.get("nava.guest"), false),
        localFolders: parse(await s.get(Keys.localFolders), []), localTracks: parse(await s.get(Keys.localTracks), []),
        showLocal: parse(await s.get(Keys.librarySource), false), dismissedTracks: parse(await s.get(Keys.recommendationDismissed), []),
        playback: { ...defaultPlayback, autoAdvance: parse(await s.get(Keys.autoAdvance), true), speed: parse(await s.get(Keys.speed), 1), replayGain: parse(await s.get(Keys.replayGainEnabled), false),
          replayGainAlbum: parse(await s.get(Keys.replayGainAlbum), false), replayGainPreampDb: parse(await s.get(Keys.replayGainPreamp), 0), visualizer: parse(await s.get(Keys.visualizer), true) },
        credentials: creds.success ? creds.data : null,
        library: await (s.loadLibrary ? s.loadLibrary() : loadLibraryChunked(s)).catch(() => []),
        ready: true,
      });
      if (creds.success) {
        // Installs from before this was recorded: whoever is signed in now is the account.
        if (!(await s.get(Keys.lastAccount))) await s.set(Keys.lastAccount, accountOf(creds.data));
        apiClient = make(creds.data);
        set({ connection: "connecting" });
        try { await apiClient.connect(); set({ connection: "connected", connectionError: null, offlineMode: false }); void get().flushScrobbles(); void get().refreshLibrary(); }
        catch (e) {
          const transient = e instanceof NavidromeError && e.transient;
          set({ connection: transient ? "offline" : "error", connectionError: (e as Error).message, offlineMode: transient && (deps.offline?.count ?? 0) > 0 });
        }
      }
    },

    async signIn(c) {
      const creds = CredentialsSchema.parse(c);
      const client = make(creds);
      set({ connection: "connecting", connectionError: null });
      try { await client.connect(); }
      catch (e) { set({ connection: "error", connectionError: (e as Error).message }); throw e; }
      await forgetOtherAccount(creds);
      const before = get().credentials;
      apiClient = client;
      const accounts = withAccount(get().accounts, creds);
      await save(Keys.credentials, creds); await save(Keys.accounts, accounts);
      // Another account's songs must not linger while this one's library loads.
      set({ credentials: creds, accounts, addingAccount: false, connection: "connected", ...(before && accountOf(before) !== accountOf(creds) ? { library: [], offlineMode: false, lastSync: null } : null) });
      await get().refreshLibrary();
    },

    async signOut() {
      apiClient = null;
      const gone = get().credentials;
      const accounts = gone ? get().accounts.filter((a) => accountOf(a) !== accountOf(gone)) : get().accounts;
      await deps.storage.remove(Keys.credentials); await save(Keys.accounts, accounts);
      set({ credentials: null, accounts, addingAccount: false, connection: "unknown", library: [], offlineMode: false, lastSync: null });
      await (deps.storage.saveLibrary ? deps.storage.saveLibrary([]) : saveLibraryChunked(deps.storage, [])).catch(() => {});
    },

    /** Signs in again with a saved account. The one being left stays saved. */
    async switchAccount(id) {
      const c = get().accounts.find((a) => accountOf(a) === id);
      if (!c || (get().credentials && accountOf(get().credentials!) === id)) return;
      await get().signIn(c);
    },

    async removeAccount(id) {
      const active = get().credentials;
      if (active && accountOf(active) === id) { await get().signOut(); return; }
      const accounts = get().accounts.filter((a) => accountOf(a) !== id);
      await save(Keys.accounts, accounts); set({ accounts });
    },

    setAddingAccount(v) { set({ addingAccount: v }); },

    async refreshLibrary() {
      if (!apiClient) return;
      set({ libraryLoading: true });
      try {
        const library = await apiClient.getLibraryTracks();
        set({ library, connection: "connected", connectionError: null, offlineMode: false });
        void get().flushScrobbles(); void get().sync();
        await (deps.storage.saveLibrary ? deps.storage.saveLibrary(library) : saveLibraryChunked(deps.storage, library)).catch(() => {});
      }
      catch (e) { set({ connection: e instanceof NavidromeError && e.transient ? "offline" : "error", connectionError: (e as Error).message }); }
      finally { set({ libraryLoading: false }); }
    },

    clientName: () => clientName,
    async setGuest(v) { set({ guest: v }); await save("nava.guest", v); },
    async setShowLocal(v) { set({ showLocal: v }); await save(Keys.librarySource, v); },
    trackIndex() {
      const st = get(); const m = new Map<string, MusicTrack>();
      for (const t of st.library) m.set(t.id, t);
      for (const t of st.localTracks) m.set(t.id, t);
      for (const id of deps.offline?.downloadedIds ?? []) { const e = deps.offline!.entry(id); if (e && !m.has(id)) m.set(id, e.track); }
      return m;
    },
    libraryTracks() {
      const st = get();
      if (st.showLocal) return st.localTracks;
      if (st.offlineMode) { const d = (deps.offline?.downloadedIds ?? []).flatMap((id) => { const e = deps.offline!.entry(id); return e ? [e.track] : []; }); return [...d, ...st.localTracks]; }
      return st.library;
    },
    async addLocalFolder() {
      const b = deps.localMusic; if (!b) return;
      const f = await b.pickFolder(); if (!f) return;
      const folders = get().localFolders.some((x) => x.uri === f.uri) ? get().localFolders : [...get().localFolders, f];
      set({ localFolders: folders }); await save(Keys.localFolders, folders);
      await get().rescanLocal();
      if (!get().credentials) await get().setShowLocal(true);
    },
    async removeLocalFolder(id) {
      const folders = get().localFolders.filter((f) => f.id !== id);
      set({ localFolders: folders }); await save(Keys.localFolders, folders);
      await get().rescanLocal();
    },
    async rescanLocal() {
      const b = deps.localMusic; if (!b) return;
      set({ localScan: { running: true, done: 0, total: 0, errors: [] } });
      try {
        const r = await scanLocalFolders(b, get().localFolders, get().localTracks, (done, total) => set({ localScan: { running: true, done, total, errors: [] } }));
        // keep favorites/playlists that point at vanished local tracks; they simply don't resolve until the folder returns
        set({ localTracks: r.tracks, localScan: { running: false, done: r.tracks.length, total: r.tracks.length, errors: r.errors } });
        await save(Keys.localTracks, r.tracks);
      } catch (e) { set({ localScan: { running: false, done: 0, total: 0, errors: [(e as Error).message] } }); }
    },
    async setPlayback(p) {
      const next = { ...get().playback, ...p }; set({ playback: next });
      const m: [keyof PlaybackPrefs, string][] = [["autoAdvance", Keys.autoAdvance], ["speed", Keys.speed], ["replayGain", Keys.replayGainEnabled], ["replayGainAlbum", Keys.replayGainAlbum], ["replayGainPreampDb", Keys.replayGainPreamp], ["visualizer", Keys.visualizer]];
      for (const [k, key] of m) if (k in p) await save(key, next[k]);
    },
    async setDeviceName(n) {
      const name = n.trim() || deps.defaultDeviceName || "Device"; set({ deviceName: name }); await deps.storage.set(Keys.deviceName, name);
      clientName = clientNameFor(name, get().deviceTag);
      if (get().credentials) { apiClient = make(get().credentials!); } // new `c` param takes effect immediately
    },
    async renamePlaylist(from, to) {
      const name = to.trim(); const p = get().playlists;
      if (!name || !p[from] || (name.toLowerCase() !== from.toLowerCase() && Object.keys(p).some((n) => n.toLowerCase() === name.toLowerCase()))) return false;
      const next: Record<string, string[]> = {}; for (const [k, v] of Object.entries(p)) next[k === from ? name : k] = v;
      set({ playlists: next }); await save(Keys.playlists, next); return true;
    },
    async duplicatePlaylist(name) {
      const p = get().playlists; if (!p[name]) return null;
      let n = `${name} copy`, i = 2; while (p[n]) n = `${name} copy ${i++}`;
      const next = { ...p, [n]: [...p[name]!] }; set({ playlists: next }); await save(Keys.playlists, next); return n;
    },
    async addToPlaylist(name, ids) {
      const p = get().playlists; if (!p[name]) return;
      const have = new Set(p[name]); const next = { ...p, [name]: [...p[name]!, ...ids.filter((id) => !have.has(id) && !!have.add(id))] };
      set({ playlists: next }); await save(Keys.playlists, next);
    },
    async dismissTrack(id) { const d = [...new Set([...get().dismissedTracks, id])]; set({ dismissedTracks: d }); await save(Keys.recommendationDismissed, d); },

    async addSearch(query) {
      const q = query.trim();
      if (!q) return;
      const searches = [q, ...get().searches.filter((s) => s.toLowerCase() !== q.toLowerCase())].slice(0, MAX_SEARCHES);
      set({ searches }); await save(Keys.searchHistory, searches);
    },
    async removeSearch(q) { const searches = get().searches.filter((s) => s !== q); set({ searches }); await save(Keys.searchHistory, searches); },
    async clearSearches() { set({ searches: [] }); await save(Keys.searchHistory, []); },

    async setTheme(theme) { set({ theme }); await save(Keys.theme, theme); },
    async setReduceMotion(v) { set({ reduceMotion: v }); await save(Keys.reduceMotion, v); },

    async toggleFavorite(id) {
      const f = new Set(get().favorites);
      const on = !f.has(id);
      if (on) f.add(id); else f.delete(id);
      set({ favorites: f });
      await save(Keys.favorites, [...f]);
      if (apiClient && get().syncEnabled && !isLocalId(id)) {
        try { await (on ? apiClient.star([id]) : apiClient.unstar([id])); } catch { /* reconciled by next full sync */ }
      }
    },

    async savePlaylist(name, ids) { const p = { ...get().playlists, [name]: ids }; set({ playlists: p }); await save(Keys.playlists, p); },
    async deletePlaylist(name) { const p = { ...get().playlists }; delete p[name]; set({ playlists: p }); await save(Keys.playlists, p); },

    async recordPlay(e) {
      const h = [...get().history, e].slice(-MAX_HISTORY);
      set({ history: h });
      await save(Keys.history, h);
    },

    async setScrobbleEnabled(v) { set({ scrobbleEnabled: v }); await save(Keys.scrobbleEnabled, v); },
    async setSyncEnabled(v) { set({ syncEnabled: v }); await save(Keys.syncEnabled, v); },

    async sync() {
      if (!apiClient || !get().syncEnabled) return;
      const c = apiClient;
      const remote: SyncRemote = {
        listPlaylists: () => c.getServerPlaylists(), playlistTrackIds: (id) => c.getServerPlaylistTrackIds(id),
        createPlaylist: (n, ids) => c.createServerPlaylist(n, ids), replacePlaylist: (id, ids) => c.replaceServerPlaylist(id, ids),
        deletePlaylist: (id) => c.deleteServerPlaylist(id), starredIds: () => c.getStarredIds(),
        star: (ids) => c.star(ids), unstar: (ids) => c.unstar(ids),
      };
      try {
        const out = await syncWithServer({
          remote, username: get().credentials!.username, localPlaylists: get().playlists, localFavorites: get().favorites,
          state: decodeSyncState(await deps.storage.get(Keys.syncState)), isLocalId,
        });
        set({ playlists: out.playlists, favorites: out.favorites, lastSync: { at: now(), errors: out.errors, pushed: out.pushed, pulled: out.pulled } });
        await save(Keys.syncState, out.state); await save(Keys.playlists, out.playlists); await save(Keys.favorites, [...out.favorites]);
      } catch (e) {
        set({ lastSync: { at: now(), errors: [(e as Error).message], pushed: 0, pulled: 0 } });
      }
    },

    onTrackStart(t) {
      currentTrack = t;
      tracker.start(t.id, t.duration, now());
      if (get().scrobbleEnabled && apiClient) void apiClient.scrobble(t.id, { submission: false }).catch(() => {});
    },

    onProgress(positionMs) {
      const t = currentTrack;
      if (!t) return;
      const sig = tracker.update(positionMs, now());
      if (sig === "restart") { tracker.start(t.id, t.duration, now()); }
      if (sig === "submit") {
        void get().recordPlay({ id: t.id, artist: t.artist, album: t.album, genre: t.genre, playedAt: tracker.startedAt ?? now() });
        if (get().scrobbleEnabled) {
          queue.add({ id: t.id, t: tracker.startedAt ?? now() });
          void save(Keys.scrobbleQueue, queue.list).then(() => get().flushScrobbles());
        }
      }
    },

    async flushScrobbles() {
      const c = apiClient;
      if (!c) return 0;
      const n = await queue.flush((id, time) => c.scrobble(id, { time }), (e) => e instanceof NavidromeError && e.transient);
      await deps.storage.set(Keys.scrobbleQueue, queue.encode());
      return n;
    },
  };
  });
}

export * from "./flow";
export * from "./queue-sync";
