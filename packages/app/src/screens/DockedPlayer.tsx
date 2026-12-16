import React from "react";
import { liquidGlass } from "@nava/design-system";
import { GlassBar } from "../glass-bar";
import { usePlayerState } from "../runtime";
import { AccessoryPlayer } from "./AccessoryPlayer";
import { MiniPlayer } from "./MiniPlayer";

/** The mini player at the foot of a page that covers the tabs: glass on iOS 26, the usual bar elsewhere. */
export function DockedPlayer() {
  const hasTrack = !!usePlayerState().track;
  if (!liquidGlass) return <MiniPlayer />;
  return hasTrack ? <GlassBar><AccessoryPlayer inline={false} /></GlassBar> : null;
}
