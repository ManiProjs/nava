import React from "react";

/** Only iOS has glass (`glass-bar.ios.tsx`); this is never drawn elsewhere. */
export function GlassBar({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
