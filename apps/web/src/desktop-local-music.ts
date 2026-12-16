import { type LocalFolder, type LocalMusicBackend } from "@nava/core";

/** Tauri desktop: native folder dialog + Rust directory walk; audio is served through the scoped asset protocol. */
export function createDesktopLocalMusic(): LocalMusicBackend {
  const core = () => import("@tauri-apps/api/core");
  const allowed = new Set<string>();
  const parent = (p: string) => p.replace(/[\\/][^\\/]*$/, "");
  const ensure = async (filePath: string) => { const d = parent(filePath); if (allowed.has(d)) return; await (await core()).invoke("allow_folder", { dir: d }); allowed.add(d); };
  return {
    async pickFolder(): Promise<LocalFolder | null> {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const dir = await open({ directory: true, multiple: false, title: "Choose your music folder" });
      if (typeof dir !== "string") return null;
      return { id: dir, name: dir.split(/[\\/]/).filter(Boolean).pop() ?? dir, uri: dir };
    },
    async list(folder) {
      const files = await (await core()).invoke<{ name: string; path: string; size: number; modified: number }[]>("list_audio_files", { dir: folder.uri });
      allowed.add(folder.uri);
      return files.map((f) => ({ name: f.name, uri: f.path, size: f.size, modified: f.modified }));
    },
    async open(ref) { await ensure(ref.uri); const r = await fetch((await core()).convertFileSrc(ref.uri)); if (!r.ok) throw new Error(`Cannot read ${ref.name}`); return r.blob(); },
    async playbackUrl(ref) { await ensure(ref.uri); return (await core()).convertFileSrc(ref.uri); },
  };
}
