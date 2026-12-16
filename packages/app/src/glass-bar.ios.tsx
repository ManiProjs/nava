import React from "react";
import { GlassView } from "expo-glass-effect";

/** A floating Liquid Glass capsule, the shape of the tab bar's own accessory. */
export function GlassBar({ children }: { children: React.ReactNode }) {
  return <GlassView glassEffectStyle="regular" isInteractive style={{ height: 54, marginHorizontal: 16, marginTop: 6, marginBottom: 4, borderRadius: 27, flexDirection: "row" }}>{children}</GlassView>;
}
