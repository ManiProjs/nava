import { isLocalTrack, type MusicTrack } from "@nava/shared";

export type DownloadStatus = "none" | "queued" | "downloading" | "downloaded" | "failed";

export interface FetchedFile { bytes: number; contentType: string; contentDisposition?: string }

/** Per-platform file backend (expo-file-system, Cache API/OPFS in browsers/Tauri). Names are flat file names. */
export interface OfflineFiles {
  init(): Promise<void>;
  /** Stream `url` into `name`. Report progress 0..1 (never called if length unknown). Reject (any error) when `signal` aborts. */
  fetchTo(name: string, url: string, o: { onProgress(f: number): void; signal: AbortSignal }): Promise<FetchedFile>;
  rename(from: string, to: string): Promise<void>;
  exists(name: string): Promise<boolean>;
  delete(name: string): Promise<void>;
  /** URL the audio engine / <Image> can load. */
  urlFor(name: string): Promise<string>;
}

export interface OfflineEntry { track: MusicTrack; file: string; bytes: number; art: string | null }

export interface DownloadSource { downloadUrl(id: string): string; coverArtUrl(id: string | null | undefined, size?: number): string | null }

export const safeName = (v: string) => v.replace(/[^A-Za-z0-9_-]/g, "_");

const clean = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
export function extensionFor(track: Pick<MusicTrack, "suffix">, f: Pick<FetchedFile, "contentType" | "contentDisposition">): string {
  if (track.suffix && clean(track.suffix)) return clean(track.suffix);
  const m = f.contentDisposition && /filename\*?=(?:UTF-8'')?"?[^";]*\.([A-Za-z0-9]+)"?/.exec(f.contentDisposition);
  if (m) return clean(m[1]!);
  switch (f.contentType.split(";")[0]!.trim()) {
    case "audio/mpeg": return "mp3";
    case "audio/flac": case "audio/x-flac": return "flac";
    case "audio/ogg": case "application/ogg": return "ogg";
    case "audio/opus": return "opus";
    case "audio/mp4": case "audio/x-m4a": case "audio/aac": return "m4a";
    case "audio/wav": case "audio/x-wav": return "wav";
    default: return "audio";
  }
}

interface Job { track: MusicTrack; src: DownloadSource; ctl: AbortController; done: Promise<void>; resolve(): void; cancelled: boolean }

/** Port of Flutter `OfflineStore`: bounded-concurrency download queue with progress, cancel, remove and a persisted index. */
export class OfflineStore {
  private entries = new Map<string, OfflineEntry>();
  private jobs = new Map<string, Job>();
  private queue: Job[] = [];
  private active = 0;
  private progress = new Map<string, number>();
  private failures = new Map<string, string>();
  private listeners = new Set<() => void>();
  /** bumped on every change; handy for React `useSyncExternalStore` snapshots. */
  version = 0;

  constructor(private files: OfflineFiles, private persist: (encoded: string) => Promise<void>, private maxConcurrent = 2) {}

  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  private notify() { this.version++; this.listeners.forEach((l) => l()); }

  has(id: string) { return this.entries.has(id); }
  get count() { return this.entries.size; }
  get totalBytes() { let n = 0; for (const e of this.entries.values()) n += e.bytes; return n; }
  get downloadedIds(): string[] { return [...this.entries.keys()]; }
  entry(id: string) { return this.entries.get(id); }
  failure(id: string) { return this.failures.get(id); }
  statusOf(id: string): DownloadStatus {
    if (this.entries.has(id)) return "downloaded";
    const j = this.jobs.get(id);
    if (j) return this.queue.includes(j) ? "queued" : "downloading";
    return this.failures.has(id) ? "failed" : "none";
  }
  /** 0..1, or -1 while the size is unknown; undefined when not downloading. */
  progressOf(id: string) { return this.progress.get(id); }
  get activeCount() { return this.jobs.size; }

  async playbackUrl(id: string): Promise<string | null> { const e = this.entries.get(id); return e ? this.files.urlFor(e.file) : null; }
  async artUrl(id: string): Promise<string | null> { const e = this.entries.get(id); return e?.art ? this.files.urlFor(e.art) : null; }

  async load(encoded: string | null): Promise<void> {
    await this.files.init();
    this.entries.clear();
    if (encoded) {
      try {
        for (const raw of JSON.parse(encoded) as OfflineEntry[]) {
          if (raw?.track?.id && raw.file && (await this.files.exists(raw.file))) this.entries.set(raw.track.id, { track: raw.track, file: raw.file, bytes: raw.bytes ?? 0, art: raw.art ?? null });
        }
      } catch { /* corrupt index → start empty */ }
    }
    this.notify();
  }
  private save() { return this.persist(JSON.stringify([...this.entries.values()])); }

  download(track: MusicTrack, src: DownloadSource): Promise<void> {
    if (isLocalTrack(track) || !track.id || this.has(track.id)) return Promise.resolve();
    const existing = this.jobs.get(track.id);
    if (existing) return existing.done;
    this.failures.delete(track.id);
    let resolve!: () => void;
    const done = new Promise<void>((r) => (resolve = r));
    const job: Job = { track, src, ctl: new AbortController(), done, resolve, cancelled: false };
    this.jobs.set(track.id, job); this.queue.push(job);
    this.notify(); this.pump();
    return done;
  }
  downloadAll(tracks: Iterable<MusicTrack>, src: DownloadSource) { return Promise.all([...tracks].map((t) => this.download(t, src))).then(() => {}); }

  cancel(id: string) {
    const job = this.jobs.get(id); if (!job) return;
    job.cancelled = true; job.ctl.abort();
    const qi = this.queue.indexOf(job);
    if (qi >= 0) { this.queue.splice(qi, 1); this.jobs.delete(id); job.resolve(); this.notify(); }
  }
  cancelAll() { for (const id of [...this.jobs.keys()]) this.cancel(id); }

  async remove(id: string) {
    this.cancel(id);
    const e = this.entries.get(id); if (!e) return;
    this.entries.delete(id);
    await this.files.delete(e.file).catch(() => {});
    if (e.art && ![...this.entries.values()].some((x) => x.art === e.art)) await this.files.delete(e.art).catch(() => {});
    this.notify(); await this.save();
  }
  async removeAll() {
    this.cancelAll();
    const names = new Set<string>();
    for (const e of this.entries.values()) { names.add(e.file); if (e.art) names.add(e.art); }
    this.entries.clear();
    for (const n of names) await this.files.delete(n).catch(() => {});
    this.notify(); await this.save();
  }

  private pump() {
    while (this.active < this.maxConcurrent && this.queue.length) {
      const job = this.queue.shift()!;
      this.active++;
      void this.run(job).finally(() => {
        this.active--; this.jobs.delete(job.track.id); this.progress.delete(job.track.id);
        job.resolve(); this.notify(); this.pump();
      });
    }
  }

  private async run(job: Job) {
    const { track, src } = job;
    const base = safeName(track.id), part = `${base}.part`;
    try {
      this.progress.set(track.id, -1); this.notify();
      const f = await this.files.fetchTo(part, src.downloadUrl(track.id), {
        signal: job.ctl.signal,
        onProgress: (p) => { if (p - (this.progress.get(track.id) ?? 0) > 0.02) { this.progress.set(track.id, p); this.notify(); } },
      });
      if (job.cancelled) throw new Error("cancelled");
      if (/json|xml/.test(f.contentType)) throw new Error("The server refused to download this track");
      if (f.bytes === 0) throw new Error("The downloaded file was empty");
      const file = `${base}.${extensionFor(track, f)}`;
      await this.files.rename(part, file);
      const art = await this.downloadArt(track, src);
      this.entries.set(track.id, { track, file, bytes: f.bytes, art });
      this.failures.delete(track.id);
      await this.save();
    } catch (e) {
      await this.files.delete(part).catch(() => {});
      if (!job.cancelled) this.failures.set(track.id, (e as Error).message.replace(/^Error: /, ""));
    }
  }

  private async downloadArt(track: MusicTrack, src: DownloadSource): Promise<string | null> {
    const url = src.coverArtUrl(track.coverArt);
    if (!track.coverArt || !url) return null;
    const name = `art_${safeName(track.coverArt)}.jpg`;
    if (await this.files.exists(name)) return name;
    try {
      const f = await this.files.fetchTo(`${name}.part`, url, { onProgress() {}, signal: AbortSignal.timeout(20_000) });
      if (!f.contentType.startsWith("image/") || f.bytes === 0) { await this.files.delete(`${name}.part`); return null; }
      await this.files.rename(`${name}.part`, name);
      return name;
    } catch { await this.files.delete(`${name}.part`).catch(() => {}); return null; }
  }
}
