import { AccessibilityInfo } from "react-native";
import React, { createContext, useContext, useMemo, useEffect, useState } from "react";
import { palettes, type Palette, type ThemeName } from "./tokens";

interface ThemeValue { name: ThemeName; c: Palette; reduceMotion: boolean }
const Ctx = createContext<ThemeValue>({ name: "dark", c: palettes.dark, reduceMotion: false });

export function ThemeProvider({ name, reduceMotion = false, children }: { name: ThemeName; reduceMotion?: boolean; children: React.ReactNode }) {
  // The system's reduced-motion setting counts as much as Nava's own.
  const [system, setSystem] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setSystem).catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setSystem);
    return () => sub?.remove();
  }, []);
  const v = useMemo(() => ({ name, c: palettes[name], reduceMotion: reduceMotion || system }), [name, reduceMotion, system]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
