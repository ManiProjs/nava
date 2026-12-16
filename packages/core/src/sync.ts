import type { ServerPlaylist } from "@nava/shared";

export interface SyncRemote {
  listPlaylists(): Promise<ServerPlaylist[]>;
  playlistTrackIds(id: string): Promise<string[]>;
  createPlaylist(name: string, ids: string[]): Promise<string>;
  replacePlaylist(id: string, ids: string[]): Promise<void>;
  deletePlaylist(id: string): Promise<void>;
  starredIds(): Promise<Set<string>>;
  star(ids: Iterable<string>): Promise<void>;
  unstar(ids: Iterable<string>): Promise<void>;
}

export interface SyncState {
  playlistIds: Record<string, string>;
  playlistSnapshot: Record<string, string[]>;
  favoriteSnapshot: string[];
}
export const emptySyncState = (): SyncState => ({ playlistIds: {}, playlistSnapshot: {}, favoriteSnapshot: [] });
export function decodeSyncState(raw: string | null): SyncState {
  if (!raw) return emptySyncState();
  try {
    const j = JSON.parse(raw);
    return { playlistIds: j.playlistIds ?? {}, playlistSnapshot: j.playlistSnapshot ?? {}, favoriteSnapshot: j.favoriteSnapshot ?? [] };
  } catch { return emptySyncState(); }
}

export interface SyncOutcome {
  playlists: Record<string, string[]>; favorites: Set<string>; state: SyncState;
  errors: string[]; pushed: number; pulled: number;
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];

export interface FavoritePlan { merged: Set<string>; toStar: Set<string>; toUnstar: Set<string> }

/** Three-way favorites merge: ids in the snapshot missing from either side were deliberately removed. */
export function planFavoriteSync(p: {
  local: Set<string>; server: Set<string>; snapshot: Set<string>; isLocalId: (id: string) => boolean;
}): FavoritePlan {
  const localServer = new Set([...p.local].filter((id) => !p.isLocalId(id)));
  const merged = new Set<string>();
  for (const id of new Set([...localServer, ...p.server])) {
    if (p.snapshot.has(id) && (!localServer.has(id) || !p.server.has(id))) continue;
    merged.add(id);
  }
  return {
    merged,
    toStar: new Set([...merged].filter((id) => !p.server.has(id))),
    toUnstar: new Set([...p.server].filter((id) => !merged.has(id))),
  };
}

/** Full playlist + favorites sync. One failing playlist never aborts the others. */
export async function syncWithServer(o: {
  remote: SyncRemote; /** The signed-in account; only its playlists take part. */ username: string; localPlaylists: Record<string, string[]>; localFavorites: Set<string>;
  state: SyncState; isLocalId: (id: string) => boolean; syncPlaylists?: boolean; syncFavorites?: boolean;
}): Promise<SyncOutcome> {
  const errors: string[] = [];
  let pushed = 0, pulled = 0;
  const playlists: Record<string, string[]> = Object.fromEntries(Object.entries(o.localPlaylists).map(([k, v]) => [k, [...v]]));
  const ids = { ...o.state.playlistIds };
  const snapshot: Record<string, string[]> = { ...o.state.playlistSnapshot };

  if (o.syncPlaylists ?? true) {
    const byName = new Map<string, ServerPlaylist>();
    // Playlists shared by other accounts are left alone: an admin account could otherwise rewrite or delete them.
    const me = o.username.toLowerCase();
    for (const p of await o.remote.listPlaylists()) if ((p.owner == null || p.owner.toLowerCase() === me) && !byName.has(p.name)) byName.set(p.name, p);
    const serverTracks = new Map<string, string[]>();
    const failed = new Set<string>();
    const pending = [...byName.values()];
    for (let i = 0; i < pending.length; i += 6) {
      await Promise.all(pending.slice(i, i + 6).map(async (p) => {
        try { serverTracks.set(p.name, await o.remote.playlistTrackIds(p.id)); }
        catch (e) { failed.add(p.name); errors.push(`Could not read “${p.name}”: ${(e as Error).message}`); }
      }));
    }
    const names = new Set([...Object.keys(o.localPlaylists), ...byName.keys(), ...Object.keys(snapshot)]);
    for (const name of names) {
      if (failed.has(name)) continue;
      const local = o.localPlaylists[name];
      const localServer = local?.filter((id) => !o.isLocalId(id));
      const localOnly = local?.filter(o.isLocalId) ?? [];
      const remote = byName.get(name);
      const server = serverTracks.get(name);
      const base = snapshot[name];
      try {
        if (local && remote && server) {
          let result: string[];
          if (!base) result = union(server, localServer!);
          else {
            const lc = !same(localServer!, base), sc = !same(server, base);
            result = !lc ? server : !sc ? localServer! : union(server, localServer!);
          }
          if (!same(result, server)) { await o.remote.replacePlaylist(remote.id, result); pushed++; }
          if (!same(result, localServer!)) pulled++;
          playlists[name] = [...result, ...localOnly];
          ids[name] = remote.id; snapshot[name] = result;
        } else if (local && !remote) {
          if (base && same(localServer!, base)) { delete playlists[name]; delete ids[name]; delete snapshot[name]; pulled++; }
          else { ids[name] = await o.remote.createPlaylist(name, localServer!); snapshot[name] = [...localServer!]; pushed++; }
        } else if (!local && remote && server) {
          if (base && same(server, base)) { await o.remote.deletePlaylist(remote.id); delete ids[name]; delete snapshot[name]; pushed++; }
          else { playlists[name] = [...server]; ids[name] = remote.id; snapshot[name] = [...server]; pulled++; }
        } else if (!local && !remote) { delete ids[name]; delete snapshot[name]; }
      } catch (e) { errors.push(`Could not sync “${name}”: ${(e as Error).message}`); }
    }
  }

  let favorites = new Set(o.localFavorites);
  let favoriteSnapshot = o.state.favoriteSnapshot;
  if (o.syncFavorites ?? true) {
    try {
      const server = await o.remote.starredIds();
      const plan = planFavoriteSync({ local: o.localFavorites, server, snapshot: new Set(o.state.favoriteSnapshot), isLocalId: o.isLocalId });
      if (plan.toStar.size) await o.remote.star(plan.toStar);
      if (plan.toUnstar.size) await o.remote.unstar(plan.toUnstar);
      pushed += plan.toStar.size + plan.toUnstar.size;
      pulled += [...plan.merged].filter((id) => !o.localFavorites.has(id)).length;
      favorites = new Set([...plan.merged, ...[...o.localFavorites].filter(o.isLocalId)]);
      favoriteSnapshot = [...plan.merged];
    } catch (e) { errors.push(`Could not sync favorites: ${(e as Error).message}`); }
  }
  return { playlists, favorites, state: { playlistIds: ids, playlistSnapshot: snapshot, favoriteSnapshot }, errors, pushed, pulled };
}
