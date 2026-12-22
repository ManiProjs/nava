import { useEffect, useRef, useState } from "react";

export const FADE_MS = 1100;

/**
 * The cover URLs to draw, oldest first. A new cover is added on top and fades in; once it has, the ones under it go.
 * `key` makes a layer's identity stable so React keeps the one that is already fading in.
 */
export function useLayers(uri: string | null): { key: number; uri: string }[] {
  const next = useRef(0);
  const [layers, setLayers] = useState<{ key: number; uri: string }[]>(() => (uri ? [{ key: next.current++, uri }] : []));
  useEffect(() => {
    if (!uri) { setLayers([]); return; }
    setLayers((l) => (l.at(-1)?.uri === uri ? l : [...l.slice(-1), { key: next.current++, uri }]));
    const t = setTimeout(() => setLayers((l) => l.slice(-1)), FADE_MS + 100);
    return () => clearTimeout(t);
  }, [uri]);
  return layers;
}
