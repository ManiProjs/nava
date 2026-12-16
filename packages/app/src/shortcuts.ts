import { useEffect } from "react";
import { usePlayer } from "./runtime";

/** Desktop/web keyboard map from Flutter `integrations.dart`: Space, ←/→ (seek 5s), ⌘/Ctrl+, , ⌘/Ctrl+F or "/", S shuffle, R repeat, Esc. */
export function useShortcuts(o: { enabled: boolean; onSettings: () => void; onSearch: () => void; onEscape: () => void; onLyrics?: () => void }) {
  const player = usePlayer();
  useEffect(() => {
    if (!o.enabled || typeof window === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) { if (e.key === "Escape") t.blur(); return; }
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key === ",") { e.preventDefault(); o.onSettings(); }
      else if ((mod && e.key.toLowerCase() === "f") || (e.key === "/" && !e.shiftKey)) { e.preventDefault(); o.onSearch(); }
      else if (e.key === "Escape") o.onEscape();
      else if (e.key === " " && !e.repeat) { e.preventDefault(); void player.toggle(); }
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); void player.seek(player.state.positionMs + (e.key === "ArrowRight" ? 5000 : -5000)); }
      else if (!mod && e.key.toLowerCase() === "s") player.setShuffle(!player.state.queue.shuffle);
      else if (!mod && e.key.toLowerCase() === "r") player.cycleRepeat();
      else if (!mod && e.key.toLowerCase() === "l" && o.onLyrics) o.onLyrics();
      else if (e.key === "MediaTrackNext") void player.next();
      else if (e.key === "MediaTrackPrevious") void player.previous();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [o.enabled, o.onSettings, o.onSearch, o.onEscape, o.onLyrics, player]);
}
