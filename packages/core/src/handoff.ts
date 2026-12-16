import type { MusicTrack } from "@nava/shared";

/** Subsonic `c` param carries device identity: "Nava · <device name> · <tag>". */
export const SEP = " · ";
export function clientNameFor(deviceName: string, tag: string): string { return ["Nava", deviceName.replace(/·/g, "-").trim() || "Device", tag].join(SEP); }
export function parseClientName(c: string): { name: string; tag: string | null } | null {
  const parts = c.split(SEP);
  if (parts[0] !== "Nava") return null;
  if (parts.length >= 3) return { name: parts.slice(1, -1).join(SEP), tag: parts.at(-1)! };
  return { name: parts[1] ?? "another device", tag: null };
}
export const newDeviceTag = (rnd: () => number = Math.random) => Array.from({ length: 4 }, () => Math.floor(rnd() * 16).toString(16)).join("");

export interface ServerQueueInfo { currentId: string; positionMs: number; changed: string; changedBy: string }
export interface LocalQueueInfo { currentId: string | null; positionMs: number }

export type BannerDecision = { show: false } | { show: true; fromName: string; changed: string };

const POSITION_SLACK_MS = 10_000;
/** Compares only server timestamps with each other (never the device clock) so a wrong clock can't break it. */
export function bannerFor(o: { server: ServerQueueInfo | null; local: LocalQueueInfo; ownTag: string; lastSeenChanged: string | null }): BannerDecision {
  const s = o.server; if (!s || !s.changed) return { show: false };
  const who = parseClientName(s.changedBy);
  if (!who || who.tag === o.ownTag) return { show: false };               // own save, or a non-Nava client
  if (o.lastSeenChanged && Date.parse(s.changed) <= Date.parse(o.lastSeenChanged)) return { show: false }; // stale / already handled
  const same = o.local.currentId === s.currentId && Math.abs(o.local.positionMs - s.positionMs) <= POSITION_SLACK_MS;
  if (same) return { show: false };
  return { show: true, fromName: who.name, changed: s.changed };
}

/** Server-saveable queue: local-folder tracks are dropped; if the current one is local we skip the save. */
export function savePayload(tracks: MusicTrack[], currentId: string | null): { ids: string[]; currentId: string } | null {
  if (!currentId || currentId.startsWith("local:")) return null;
  const ids = tracks.map((t) => t.id).filter((id) => !id.startsWith("local:"));
  return ids.length && ids.includes(currentId) ? { ids, currentId } : null;
}
