import { isAudioName, type LocalFileRef, type LocalFolder, type LocalMusicBackend } from "@nava/core";

/** Browser: File System Access API where available (Chromium), otherwise <input webkitdirectory> (session-only handles). */
interface DirHandle { name: string; kind: "directory"; values(): AsyncIterable<DirHandle | FileHandle>; queryPermission?(o: { mode: "read" }): Promise<string>; requestPermission?(o: { mode: "read" }): Promise<string> }
interface FileHandle { name: string; kind: "file"; getFile(): Promise<File> }

const dirs = new Map<string, DirHandle>();        // folder.uri -> handle (picker or restored)
const files = new Map<string, File>();             // ref.uri -> File (fallback + resolved handles)
const urls = new Map<string, string>();            // ref.uri -> object URL

// Handles survive reloads in IndexedDB (they are structured-cloneable) so folders keep working next launch.
const HDB = "nava-handles";
const idb = () => new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open(HDB, 1); r.onupgradeneeded = () => r.result.createObjectStore("h"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function saveHandle(key: string, h: DirHandle) { const db = await idb(); await new Promise<void>((res) => { const t = db.transaction("h", "readwrite"); t.objectStore("h").put(h, key); t.oncomplete = () => res(); t.onerror = () => res(); }); }
async function loadHandle(key: string): Promise<DirHandle | null> { try { const db = await idb(); return await new Promise((res) => { const q = db.transaction("h").objectStore("h").get(key); q.onsuccess = () => res((q.result as DirHandle) ?? null); q.onerror = () => res(null); }); } catch { return null; } }

async function walk(h: DirHandle, prefix: string, out: { ref: LocalFileRef; file: File }[]) {
  for await (const e of h.values()) {
    if (e.kind === "directory") await walk(e, `${prefix}${e.name}/`, out);
    else if (isAudioName(e.name)) { const f = await e.getFile(); out.push({ ref: { name: e.name, uri: `${prefix}${e.name}`, size: f.size, modified: f.lastModified }, file: f }); }
  }
}

export function createLocalMusic(): LocalMusicBackend {
  const supportsFsa = typeof window !== "undefined" && "showDirectoryPicker" in window;
  const pickViaInput = () => new Promise<LocalFolder | null>((resolve) => {
    const input = document.createElement("input"); input.type = "file"; input.multiple = true;
    (input as HTMLInputElement & { webkitdirectory: boolean }).webkitdirectory = true;
    input.onchange = () => {
      const list = Array.from(input.files ?? []).filter((f) => isAudioName(f.name)); if (!list.length) return resolve(null);
      const root = (list[0] as File & { webkitRelativePath: string }).webkitRelativePath.split("/")[0] || "Music";
      const id = `input:${root}:${Date.now()}`;
      for (const f of list) files.set(`${id}/${(f as File & { webkitRelativePath: string }).webkitRelativePath}`, f);
      resolve({ id, name: root, uri: id });
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
  return {
    async pickFolder() {
      if (!supportsFsa) return pickViaInput();
      try {
        const h = await (window as unknown as { showDirectoryPicker(o?: object): Promise<DirHandle> }).showDirectoryPicker({ mode: "read" });
        const id = `fsa:${h.name}:${Date.now()}`; dirs.set(id, h); await saveHandle(id, h); return { id, name: h.name, uri: id };
      } catch { return null; }
    },
    async list(folder) {
      if (folder.uri.startsWith("input:")) {
        const prefix = `${folder.uri}/`; const refs = [...files.entries()].filter(([k]) => k.startsWith(prefix)).map(([k, f]) => ({ name: f.name, uri: k, size: f.size, modified: f.lastModified }));
        if (!refs.length) throw new Error(`Choose “${folder.name}” again to rescan it (browsers forget folders between visits).`);
        return refs;
      }
      let h = dirs.get(folder.uri) ?? (await loadHandle(folder.uri)); if (!h) throw new Error(`Folder is no longer available: ${folder.name}`);
      if (h.queryPermission && (await h.queryPermission({ mode: "read" })) !== "granted") { if (!h.requestPermission || (await h.requestPermission({ mode: "read" })) !== "granted") throw new Error(`Permission to read “${folder.name}” was not granted.`); }
      dirs.set(folder.uri, h);
      const out: { ref: LocalFileRef; file: File }[] = []; await walk(h, `${folder.uri}/`, out);
      for (const o of out) files.set(o.ref.uri, o.file);
      return out.map((o) => o.ref);
    },
    async open(ref) { const f = files.get(ref.uri); if (!f) throw new Error("File is not available"); return f; },
    playbackUrl(ref) {
      let u = urls.get(ref.uri); if (u) return u;
      const f = files.get(ref.uri); if (!f) throw new Error("File is not available — rescan the folder");
      u = URL.createObjectURL(f); urls.set(ref.uri, u); return u;
    },
  };
}
