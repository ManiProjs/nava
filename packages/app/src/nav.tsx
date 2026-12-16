import { createContext, useContext } from "react";
import type { TabName } from "@nava/design-system";
import type { MusicTrack } from "@nava/shared";

export type Page =
  | { kind: "player"; panel?: "queue" | "lyrics" }
  | { kind: "settings" }
  | { kind: "collection"; of: "album" | "artist"; track: MusicTrack }
  | { kind: "menu"; track: MusicTrack }
  | { kind: "add-tracks"; playlist: string }
  | { kind: "playlist"; name: string };

export interface Nav {
  tab: TabName;
  go(tab: TabName): void;
  open(page: Page): void;
  /** Close the topmost page. */
  close(): void;
  /** Increments when the search field should take focus (keyboard shortcut). */
  focusSearch: number;
  insets: { top: number; bottom: number };
  /** Room to leave at the left of a top header for the macOS window controls (desktop app only). */
  titleInset: number;
  /** Phone-style layout (bottom tabs, full-screen pages). */
  compact: boolean;
}

export const NavContext = createContext<Nav | null>(null);
export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error("useNav outside NavaRoot");
  return nav;
}

/** Spread on a header so the desktop app's window can be moved by it (buttons inside stay clickable). No effect elsewhere. */
export const dragRegion = { dataSet: { tauriDragRegion: "deep" } } as object;
