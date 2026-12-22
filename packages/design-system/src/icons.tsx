import React from "react";
import { Platform } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useTheme } from "./theme";

/**
 * Nava's own icon set: 24px grid, 1.8 stroke, round caps/joins, slightly squared geometry.
 * Deliberately NOT Material Icons.
 */
interface Def { s?: string[]; f?: string[]; c?: [number, number, number][]; fc?: [number, number, number][]; r?: [number, number, number, number, number][] }

const speaker = "M4 9.5v5h3.5L12 18V6L7.5 9.5z";
const repeatBase = ["M4 11V9.5A3.5 3.5 0 017.5 6H19", "M16 3l3 3-3 3", "M20 13v1.5a3.5 3.5 0 01-3.5 3.5H5", "M8 21l-3-3 3-3"];

export const ICONS = {
  home: { s: ["M3.5 11L12 3.5 20.5 11", "M5.5 9.5V20h5v-6h3v6h5V9.5"] },
  search: { c: [[11, 11, 6.5]], s: ["M20 20l-4.2-4.2"] },
  library: { s: ["M4.5 4v16", "M9.5 4v16", "M14 5.5l5 14"] },
  playlist: { s: ["M4 6.5h11", "M4 11.5h8", "M4 16.5h6", "M18.5 15V6.5l3 1"], c: [[16.5, 16, 2]] },
  heart: { s: ["M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0112 7.4a4.2 4.2 0 017.5 2.4C19.5 15.4 12 20 12 20z"] },
  "heart-filled": { f: ["M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0112 7.4a4.2 4.2 0 017.5 2.4C19.5 15.4 12 20 12 20z"] },
  stats: { s: ["M5 20V11", "M12 20V4", "M19 20v-6"] },
  settings: { s: ["M4 7h8", "M18 7h2", "M4 17h2", "M12 17h8"], c: [[15, 7, 2.2], [9, 17, 2.2]] },
  close: { s: ["M6 6l12 12", "M18 6L6 18"] },
  play: { f: ["M8 4.8v14.4a.6.6 0 00.9.5l11.5-7.2a.6.6 0 000-1L8.9 4.3a.6.6 0 00-.9.5z"] },
  pause: { r: [[6.5, 5, 3.8, 14, 1.2], [13.7, 5, 3.8, 14, 1.2]], f: [] },
  next: { f: ["M5.5 5.6v12.8a.5.5 0 00.8.4l9-6.4a.5.5 0 000-.8l-9-6.4a.5.5 0 00-.8.4z"], s: ["M19 5v14"] },
  previous: { f: ["M18.5 5.6v12.8a.5.5 0 01-.8.4l-9-6.4a.5.5 0 010-.8l9-6.4a.5.5 0 01.8.4z"], s: ["M5 5v14"] },
  shuffle: { s: ["M3 7h3c5 0 5 10 10 10h4", "M3 17h3c1.4 0 2.4-.8 3.3-2", "M13.5 9c.7-1.2 1.6-2 3-2H20", "M17.5 4l3 3-3 3", "M17.5 14l3 3-3 3"] },
  repeat: { s: repeatBase },
  "repeat-one": { s: [...repeatBase, "M11 10.5l1.4-.9v5.2"] },
  refresh: { s: ["M19.5 11a7.5 7.5 0 10-2.2 5.3", "M19.5 4.5V11H13"] },
  trash: { s: ["M5 7h14", "M10 7V4.5h4V7", "M7 7l.9 12.5h8.2L17 7"] },
  add: { s: ["M12 5v14", "M5 12h14"] },
  minus: { s: ["M5 12h14"] },
  note: { s: ["M9.5 17.5V6l9-1.8v11"], c: [[7.5, 17.5, 2], [16.5, 16, 2]] },
  lyrics: { s: ["M5 5h14v10.5h-7.5L7.5 19v-3.5H5z", "M8.5 9h7", "M8.5 12h4"] },
  download: { s: ["M12 4v11", "M7.5 11l4.5 4.5 4.5-4.5", "M5 20h14"] },
  "download-done": { s: ["M5 12.5l4.5 4.5L19 7"] },
  check: { s: ["M5 12.5l4.5 4.5L19 7"] },
  folder: { s: ["M3.5 6.5h6l2 2.2h9v10.8h-17z"] },
  server: { r: [[4, 4.5, 16, 6, 2], [4, 13.5, 16, 6, 2]], s: ["M8 7.5h.01", "M8 16.5h.01"] },
  flow: { s: ["M3 12c2.5-6 5-6 7.5 0s5 6 7.5 0c.9-2 1.8-3.2 3-3.8"] },
  back: { s: ["M15 5l-7 7 7 7"] },
  up: { s: ["M5 15l7-7 7 7"] },
  down: { s: ["M5 9l7 7 7-7"] },
  more: { fc: [[5.5, 12, 1.4], [12, 12, 1.4], [18.5, 12, 1.4]] },
  offline: { s: ["M2.5 8.5a14 14 0 0119 0", "M5.5 12.2a9.5 9.5 0 0113 0", "M9 15.8a4.7 4.7 0 016 0", "M4 4l16 16"] },
  sync: { s: ["M4.5 9A8 8 0 0118 7l1.5 2", "M19.5 4.5V9H15", "M19.5 15A8 8 0 016 17l-1.5-2", "M4.5 19.5V15H9"] },
  speed: { s: ["M4 17.5a8 8 0 1116 0", "M12 17.5l4-4.5"] },
  ban: { c: [[12, 12, 8]], s: ["M6.5 6.5l11 11"] },
  queue: { s: ["M4 6.5h11", "M4 11.5h8", "M4 16.5h6", "M17 13.5v6", "M14 16.5h6"] },
  device: { r: [[8, 3.5, 8, 17, 2]], s: ["M11 17.5h2"] },
  speaker: { s: [speaker, "M15.5 9a4 4 0 010 6", "M18 6.5a7.5 7.5 0 010 11"] },
  keyboard: { r: [[3, 6, 18, 12, 2]], s: ["M7 10h.01", "M11 10h.01", "M15 10h.01", "M8 14h8"] },
  external: { s: ["M14 4h6v6", "M20 4l-9 9", "M18 14v5H5V6h5"] },
  moon: { s: ["M19.5 14.5A8 8 0 019.5 4.5a8 8 0 1010 10z"] },
  edit: { s: ["M5 19l1-4L16.5 4.5a1.8 1.8 0 012.5 0l.5.5a1.8 1.8 0 010 2.5L9 18z", "M14.5 6.5l3 3"] },
  copy: { r: [[8.5, 8.5, 11, 11, 2]], s: ["M15.5 8.5V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7.5a2 2 0 002 2h2.5"] },
  "arrow-forward": { s: ["M4.5 12h15", "M13.5 6l6 6-6 6"] },
  tune: { s: ["M5 4v16", "M12 4v16", "M19 4v16"], fc: [[5, 15, 2.2], [12, 8, 2.2], [19, 13, 2.2]] },
  expand: { s: ["M14 5h5v5", "M19 5l-6 6", "M10 19H5v-5", "M5 19l6-6"] },
  logout: { s: ["M10 5H5v14h5", "M14 8l4 4-4 4", "M18 12H9"] },
  person: { c: [[12, 8.5, 3.8]], s: ["M5 19.5c1.5-3.5 4-4.8 7-4.8s5.5 1.3 7 4.8"] },
  album: { c: [[12, 12, 8], [12, 12, 2.4]] },
  history: { c: [[12, 12, 8]], s: ["M12 7.5V12l3 2"] },
  trending: { s: ["M4 17l5.5-5.5 3.5 3.5L20 8", "M15 8h5v5"] },
  spark: { s: ["M12 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"] },
  bookmark: { s: ["M7 4.5h10v15l-5-3.5-5 3.5z"] },
  cast: { s: ["M4 8V6.5A1.5 1.5 0 015.5 5h13A1.5 1.5 0 0120 6.5v11a1.5 1.5 0 01-1.5 1.5H14", "M4 12a8 8 0 018 8", "M4 16a4 4 0 014 4"], fc: [[4.8, 19.2, 1.2]] },
  bolt: { s: ["M13 3.5L5.5 13.5h6L11 20.5l7.5-10h-6z"] },
} satisfies Record<string, Def>;

export type IconName = keyof typeof ICONS;

/** Icons are decoration: hidden from screen readers. The web SVG rejects the phone-only props. */
const DECORATIVE = (Platform.OS === "web" ? { "aria-hidden": true } : { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" }) as object;

export function Icon({ name, size = 22, color, strokeWidth = 1.8 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const { c } = useTheme();
  const col = color ?? c.text;
  const d: Def = ICONS[name];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" {...DECORATIVE}>
      {d.s?.map((p, i) => <Path key={"s" + i} d={p} stroke={col} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />)}
      {d.c?.map(([x, y, r], i) => <Circle key={"c" + i} cx={x} cy={y} r={r} stroke={col} strokeWidth={strokeWidth} />)}
      {d.r?.map(([x, y, w, h, rx], i) => <Rect key={"r" + i} x={x} y={y} width={w} height={h} rx={rx} stroke={name === "pause" ? undefined : col} fill={name === "pause" ? col : undefined} strokeWidth={strokeWidth} />)}
      {d.f?.map((p, i) => <Path key={"f" + i} d={p} fill={col} stroke={col} strokeWidth={1} strokeLinejoin="round" />)}
      {d.fc?.map(([x, y, r], i) => <Circle key={"fc" + i} cx={x} cy={y} r={r} fill={col} />)}
    </Svg>
  );
}
