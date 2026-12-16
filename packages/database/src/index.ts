import type { AppStorage, ListeningEvent, MusicTrack } from "@nava/shared";

/** Minimal async SQL surface; adapters: expo-sqlite (mobile/web), tauri-plugin-sql (desktop), bun:sqlite (tests). */
export interface SqlDriver {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: unknown[]): Promise<void>;
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  transaction<T>(fn: () => Promise<T>): Promise<T>;
}

export const MIGRATIONS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS tracks (id TEXT PRIMARY KEY, json TEXT NOT NULL, artist TEXT NOT NULL, album TEXT NOT NULL, title TEXT NOT NULL);
   CREATE INDEX IF NOT EXISTS tracks_artist ON tracks(artist COLLATE NOCASE);
   CREATE INDEX IF NOT EXISTS tracks_album ON tracks(album COLLATE NOCASE);
   CREATE TABLE IF NOT EXISTS history (rowid INTEGER PRIMARY KEY AUTOINCREMENT, track_id TEXT NOT NULL, artist TEXT NOT NULL, album TEXT NOT NULL, genre TEXT NOT NULL DEFAULT '', played_at INTEGER NOT NULL);
   CREATE INDEX IF NOT EXISTS history_time ON history(played_at);
   CREATE TABLE IF NOT EXISTS favorites (track_id TEXT PRIMARY KEY);
   CREATE TABLE IF NOT EXISTS playlists (name TEXT PRIMARY KEY);
   CREATE TABLE IF NOT EXISTS playlist_tracks (playlist TEXT NOT NULL REFERENCES playlists(name) ON DELETE CASCADE ON UPDATE CASCADE, pos INTEGER NOT NULL, track_id TEXT NOT NULL, PRIMARY KEY (playlist, pos));
   CREATE TABLE IF NOT EXISTS scrobbles (rowid INTEGER PRIMARY KEY AUTOINCREMENT, track_id TEXT NOT NULL, played_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS offline (track_id TEXT PRIMARY KEY, path TEXT NOT NULL, art_path TEXT, bytes INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL, downloaded_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
];

export async function migrate(db: SqlDriver): Promise<void> {
  await db.exec("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v INTEGER NOT NULL)");
  const row = (await db.all<{ v: number }>("SELECT v FROM meta WHERE k='version'"))[0];
  let version = row?.v ?? 0;
  for (; version < MIGRATIONS.length; version++) {
    await db.transaction(async () => {
      await db.exec(MIGRATIONS[version]!);
      await db.run("INSERT INTO meta(k,v) VALUES('version',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", [version + 1]);
    });
  }
}

export class Library {
  constructor(private db: SqlDriver) {}

  async replaceTracks(tracks: MusicTrack[]): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run("DELETE FROM tracks");
      for (const t of tracks) {
        await this.db.run("INSERT OR REPLACE INTO tracks(id,json,artist,album,title) VALUES(?,?,?,?,?)", [t.id, JSON.stringify(t), t.artist, t.album, t.title]);
      }
    });
  }
  async allTracks(): Promise<MusicTrack[]> {
    return (await this.db.all<{ json: string }>("SELECT json FROM tracks ORDER BY artist COLLATE NOCASE, album COLLATE NOCASE, title COLLATE NOCASE")).map((r) => JSON.parse(r.json));
  }
  /** Local (offline) search over the cached library. */
  async search(q: string, limit = 100): Promise<MusicTrack[]> {
    const like = `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`;
    return (await this.db.all<{ json: string }>(
      "SELECT json FROM tracks WHERE title LIKE ? ESCAPE '\\' OR artist LIKE ? ESCAPE '\\' OR album LIKE ? ESCAPE '\\' LIMIT ?", [like, like, like, limit],
    )).map((r) => JSON.parse(r.json));
  }

  async addHistory(e: ListeningEvent): Promise<void> {
    await this.db.run("INSERT INTO history(track_id,artist,album,genre,played_at) VALUES(?,?,?,?,?)", [e.id, e.artist, e.album, e.genre ?? "", e.playedAt]);
  }
  async history(limit = 1000): Promise<ListeningEvent[]> {
    const rows = await this.db.all<{ track_id: string; artist: string; album: string; genre: string; played_at: number }>(
      "SELECT * FROM (SELECT * FROM history ORDER BY played_at DESC, rowid DESC LIMIT ?) ORDER BY played_at ASC, rowid ASC", [limit]);
    return rows.map((r) => ({ id: r.track_id, artist: r.artist, album: r.album, genre: r.genre, playedAt: r.played_at }));
  }
  async topArtists(limit = 10): Promise<{ artist: string; count: number }[]> {
    return this.db.all("SELECT artist, COUNT(*) AS count FROM history GROUP BY artist COLLATE NOCASE ORDER BY count DESC, artist LIMIT ?", [limit]);
  }
  async topTracks(limit = 10): Promise<{ track_id: string; count: number }[]> {
    return this.db.all("SELECT track_id, COUNT(*) AS count FROM history GROUP BY track_id ORDER BY count DESC LIMIT ?", [limit]);
  }
  async totalPlays(): Promise<number> { return (await this.db.all<{ n: number }>("SELECT COUNT(*) AS n FROM history"))[0]!.n; }

  async favorites(): Promise<Set<string>> { return new Set((await this.db.all<{ track_id: string }>("SELECT track_id FROM favorites")).map((r) => r.track_id)); }
  async setFavorite(id: string, on: boolean): Promise<void> {
    await this.db.run(on ? "INSERT OR IGNORE INTO favorites(track_id) VALUES(?)" : "DELETE FROM favorites WHERE track_id=?", [id]);
  }
  async replaceFavorites(ids: Iterable<string>): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run("DELETE FROM favorites");
      for (const id of ids) await this.db.run("INSERT OR IGNORE INTO favorites(track_id) VALUES(?)", [id]);
    });
  }

  async playlists(): Promise<Record<string, string[]>> {
    const names = await this.db.all<{ name: string }>("SELECT name FROM playlists ORDER BY name COLLATE NOCASE");
    const out: Record<string, string[]> = Object.fromEntries(names.map((n) => [n.name, []]));
    for (const r of await this.db.all<{ playlist: string; track_id: string }>("SELECT playlist, track_id FROM playlist_tracks ORDER BY playlist, pos")) out[r.playlist]!.push(r.track_id);
    return out;
  }
  async savePlaylist(name: string, ids: string[]): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run("INSERT OR IGNORE INTO playlists(name) VALUES(?)", [name]);
      await this.db.run("DELETE FROM playlist_tracks WHERE playlist=?", [name]);
      for (let i = 0; i < ids.length; i++) await this.db.run("INSERT INTO playlist_tracks(playlist,pos,track_id) VALUES(?,?,?)", [name, i, ids[i]]);
    });
  }
  async replacePlaylists(all: Record<string, string[]>): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run("DELETE FROM playlist_tracks"); await this.db.run("DELETE FROM playlists");
      for (const [n, ids] of Object.entries(all)) {
        await this.db.run("INSERT INTO playlists(name) VALUES(?)", [n]);
        for (let i = 0; i < ids.length; i++) await this.db.run("INSERT INTO playlist_tracks(playlist,pos,track_id) VALUES(?,?,?)", [n, i, ids[i]]);
      }
    });
  }
  async deletePlaylist(name: string): Promise<void> {
    await this.db.run("DELETE FROM playlist_tracks WHERE playlist=?", [name]); await this.db.run("DELETE FROM playlists WHERE name=?", [name]);
  }

  async getKv(key: string): Promise<string | null> { return (await this.db.all<{ value: string }>("SELECT value FROM kv WHERE key=?", [key]))[0]?.value ?? null; }
  async setKv(key: string, value: string): Promise<void> { await this.db.run("INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [key, value]); }
  async removeKv(key: string): Promise<void> { await this.db.run("DELETE FROM kv WHERE key=?", [key]); }
}

/** AppStorage on SQLite: prefs in `kv`, library cache in `tracks` (fast, no giant JSON blobs). */
export function sqlStorage(db: SqlDriver): AppStorage & { ready: Promise<void>; library: Library } {
  const lib = new Library(db);
  const ready = migrate(db);
  return {
    ready, library: lib,
    get: async (k) => { await ready; return lib.getKv(k); },
    set: async (k, v) => { await ready; return lib.setKv(k, v); },
    remove: async (k) => { await ready; return lib.removeKv(k); },
    loadLibrary: async () => { await ready; return lib.allTracks(); },
    saveLibrary: async (t) => { await ready; return lib.replaceTracks(t); },
  };
}
