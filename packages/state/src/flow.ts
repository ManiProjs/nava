import type { MusicTrack } from "@nava/shared";
import { Keys, type KeyValueStore } from "@nava/shared";
import type { PlayerController } from "@nava/player";
import {
  type FlowContext, type FlowState, clearHidden, emptyFlow, generateFlowBatch, resetTaste, toggleProtected, withArtistFeedback,
  withExcluded, withPlayed, withTrackFeedback,
} from "@nava/recommendations";

const LOW_WATER = 5;
type Listener = (s: FlowState) => void;

/** Orchestrates Nava Flow on top of the player (port of flow_logic.dart). Persists session + taste to storage. */
export class FlowSession {
  state: FlowState = emptyFlow();
  private listeners = new Set<Listener>();
  constructor(private player: PlayerController, private ctx: () => FlowContext, private storage: KeyValueStore, private byId: () => Map<string, MusicTrack>, private queueSize = 80) {}

  subscribe(l: Listener) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  private set(s: FlowState) { this.state = s; this.listeners.forEach((l) => l(s)); }

  async load() {
    const j = async <T,>(k: string, d: T): Promise<T> => { try { const r = await this.storage.get(k); return r ? (JSON.parse(r) as T) : d; } catch { return d; } };
    const prefs = await j<{ familiarity?: number; variety?: number }>(Keys.flowPreferences, {});
    const taste = await j<{ tracks?: Record<string, number> }>(Keys.tasteProfile, {});
    const sess = await j<{ active?: boolean; currentId?: string | null; positionMs?: number; playedIds?: string[] }>(Keys.flowSession, {});
    this.state = {
      ...emptyFlow(), familiarity: prefs.familiarity ?? 0.62, variety: prefs.variety ?? 0.68, trackFeedback: taste.tracks ?? {},
      artistFeedback: await j(Keys.flowArtistFeedback, {}), hidden: await j(Keys.flowHidden, []), excluded: await j(Keys.flowExcluded, []),
      protectedIds: await j(Keys.flowProtected, []), playedIds: sess.playedIds ?? [],
      active: false, resume: sess.currentId ? { trackId: sess.currentId, positionMs: sess.positionMs ?? 0 } : null,
    };
    this.listeners.forEach((l) => l(this.state));
  }

  private async persistTaste() {
    const s = this.state;
    await this.storage.set(Keys.tasteProfile, JSON.stringify({ tracks: s.trackFeedback }));
    await this.storage.set(Keys.flowArtistFeedback, JSON.stringify(s.artistFeedback));
    await this.storage.set(Keys.flowHidden, JSON.stringify(s.hidden));
    await this.storage.set(Keys.flowExcluded, JSON.stringify(s.excluded));
    await this.storage.set(Keys.flowProtected, JSON.stringify(s.protectedIds));
    await this.storage.set(Keys.flowPreferences, JSON.stringify({ familiarity: s.familiarity, variety: s.variety }));
  }
  /** Best-effort; must never interrupt playback. */
  async saveSession() {
    try {
      const p = this.player.state; const s = this.state;
      await this.storage.set(Keys.flowSession, JSON.stringify({ active: s.active, currentId: p.track?.id ?? s.resume?.trackId ?? null, queueIndex: p.queue.index, playedIds: s.playedIds.slice(-2000), positionMs: p.track ? p.positionMs : s.resume?.positionMs ?? 0 }));
    } catch { /* ignore */ }
  }

  private batch(exclude: Iterable<string>, limit = 80) { return generateFlowBatch(this.state, this.ctx(), exclude, limit); }

  /** First picks for the Flow page, without starting a session. */
  preview(limit = 5) { return this.batch([], limit); }

  /** `shown` are picks already on screen: they play first, so what was listed is what you get. */
  async start(shown: MusicTrack[] = []): Promise<boolean> {
    this.set({ ...this.state, playedIds: [], resume: null });
    const rest = this.batch(shown.map((t) => t.id), Math.max(0, this.queueSize - shown.length));
    const picks = [...shown, ...rest];
    if (!picks.length) return false;
    this.set({ ...this.state, active: true });
    await this.player.playQueue(picks, 0);
    await this.saveSession();
    return true;
  }

  async resume(): Promise<boolean> {
    const r = this.state.resume; const t = r ? this.byId().get(r.trackId) : undefined;
    if (!r || !t) return this.start();
    this.set({ ...this.state, active: true });
    const upcoming = this.batch([...this.state.playedIds, t.id], this.queueSize);
    await this.player.restore([t, ...upcoming], 0, r.positionMs);
    this.set({ ...this.state, resume: null });
    await this.saveSession();
    return true;
  }

  async end() { this.set({ ...this.state, active: false }); await this.saveSession(); }

  /** Called when the playing track changes; keeps ≥ LOW_WATER upcoming tracks. */
  async onTrackChanged(t: MusicTrack) {
    if (!this.state.active) return;
    this.set(withPlayed(this.state, t.id));
    await this.appendIfLow();
    await this.saveSession();
  }
  async appendIfLow() {
    const q = this.player.state.queue;
    if (!this.state.active || q.tracks.length - q.index - 1 > LOW_WATER) return;
    const inQueue = q.tracks.slice(q.index).map((t) => t.id);
    let b = this.batch([...this.state.playedIds, ...inQueue], 20);
    if (!b.length) { const cur = this.player.state.track?.id; this.set({ ...this.state, playedIds: cur ? [cur] : [] }); b = this.batch([...(cur ? [cur] : []), ...inQueue], 20); }
    if (b.length) this.player.appendTracks(b);
  }

  /** Rebuild upcoming tracks after feedback changed; protected tracks stay. */
  refreshQueue() {
    const q = this.player.state.queue; const cur = this.player.state.track;
    const prot = q.tracks.slice(q.index + (cur ? 1 : 0)).filter((t) => this.state.protectedIds.includes(t.id));
    const played = [...this.state.playedIds, ...prot.map((t) => t.id)];
    let gen = this.batch(played, this.queueSize);
    if (!gen.length) { this.set({ ...this.state, playedIds: cur ? [cur.id] : [] }); gen = this.batch([...(cur ? [cur.id] : []), ...prot.map((t) => t.id)], this.queueSize); }
    this.player.replaceUpcoming([...prot, ...gen]);
  }

  async setTrackFeedback(id: string, v: number) { this.set(withTrackFeedback(this.state, id, v)); await this.persistTaste(); if (this.state.active) this.refreshQueue(); }
  async setArtistFeedback(artist: string, v: number) { this.set(withArtistFeedback(this.state, artist, v)); await this.persistTaste(); if (this.state.active) this.refreshQueue(); }
  async setPreferences(p: { familiarity?: number; variety?: number }) { this.set({ ...this.state, ...p }); await this.persistTaste(); }
  async toggleProtected(id: string) { this.set(toggleProtected(this.state, id)); await this.persistTaste(); }
  async clearHidden() { this.set(clearHidden(this.state)); await this.persistTaste(); if (this.state.active) this.refreshQueue(); }
  async resetTaste() { this.set(resetTaste(this.state)); await this.persistTaste(); if (this.state.active) this.refreshQueue(); }

  /** "Never this track": excluded forever, then skip. */
  async excludeCurrent() {
    const t = this.player.state.track; if (!t || !this.state.active) return;
    this.set(withExcluded(this.state, t.id)); await this.persistTaste();
    await this.appendIfLow(); await this.player.next(); await this.saveSession();
  }
  /** Skip for this session only. */
  async hideCurrentForSession() {
    const t = this.player.state.track; if (!t || !this.state.active) return;
    this.set(withPlayed(this.state, t.id)); await this.appendIfLow(); await this.player.next(); await this.saveSession();
  }
  /** Swap an upcoming track for a fresh pick. */
  async regenerateAt(i: number) {
    const q = this.player.state.queue; if (!this.state.active || i <= q.index || i >= q.tracks.length) return;
    const old = q.tracks[i]!;
    const repl = this.batch([...this.state.playedIds, old.id, ...q.tracks.map((t) => t.id)], 1);
    if (!repl.length) return;
    this.player.replaceAt(i, repl[0]!);
    this.set({ ...withPlayed(this.state, old.id), protectedIds: this.state.protectedIds.filter((x) => x !== old.id) }); await this.persistTaste(); await this.saveSession();
  }
}
