import React, { createContext, useContext, useMemo } from "react";
import { palettes, type Palette, type ThemeName } from "./tokens";

interface ThemeValue { name: ThemeName; c: Palette; reduceMotion: boolean }
const Ctx = createContext<ThemeValue>({ name: "dark", c: palettes.dark, reduceMotion: false });

export function ThemeProvider({ name, reduceMotion = false, children }: { name: ThemeName; reduceMotion?: boolean; children: React.ReactNode }) {
  const v = useMemo(() => ({ name, c: palettes[name], reduceMotion }), [name, reduceMotion]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
