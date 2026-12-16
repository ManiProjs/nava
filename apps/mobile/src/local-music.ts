import { Directory, File } from "expo-file-system";
import { isAudioName, type LocalFileRef, type LocalFolder, type LocalMusicBackend } from "@nava/core";

/** Local folders on iOS/Android via the system folder picker (SAF on Android, security-scoped URLs on iOS). */
export function createLocalMusic(): LocalMusicBackend {
  const walk = async (dir: Directory, out: LocalFileRef[]): Promise<void> => {
    for (const e of dir.list()) {
      if (e instanceof Directory) await walk(e, out);
      else if (isAudioName(e.name)) out.push({ name: e.name, uri: e.uri, size: e.size ?? 0, modified: e.modificationTime ?? 0 });
    }
  };
  return {
    async pickFolder(): Promise<LocalFolder | null> {
      try { const d = await Directory.pickDirectoryAsync(); return d ? { id: d.uri, name: d.name || "Music", uri: d.uri } : null; } catch { return null; }
    },
    async list(folder) {
      const d = new Directory(folder.uri);
      if (!d.exists) throw new Error(`Folder is no longer available: ${folder.name}`);
      const out: LocalFileRef[] = []; await walk(d, out); return out;
    },
    async open(ref) { return new Blob([await new File(ref.uri).bytes()]); },
    playbackUrl: (ref) => ref.uri,
  };
}
