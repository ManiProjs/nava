import React from "react";
import { Pressable, View } from "react-native";
import { Artwork, IconButton, Text, fonts, useTheme } from "@nava/design-system";
import { usePlayer, usePlayerState } from "../runtime";
import { useArtwork } from "../hooks";
import { useNav } from "../nav";

/**
 * The mini player inside iOS 26's tab bar accessory. The system draws the glass, so this has no background.
 * `inline` is the narrow form used when the tab bar is minimised.
 */
export function AccessoryPlayer({ inline }: { inline: boolean }) {
  const { c } = useTheme(); const nav = useNav();
  const p = usePlayer(); const s = usePlayerState();
  const art = useArtwork(s.track, 96);
  if (!s.track) return null;
  const playing = s.status === "playing" || s.status === "loading";
  return (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingRight: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open player" onPress={() => nav.open({ kind: "player" })} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Artwork uri={art} size={inline ? 26 : 32} radiusPx={7} seed={s.track.album} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13 }}>{s.track.title}</Text>
          {inline ? null : <Text numberOfLines={1} style={{ fontSize: 11, color: c.muted }}>{s.status === "error" ? s.error ?? "Playback error" : s.track.artist}</Text>}
        </View>
      </Pressable>
      <IconButton box={40} size={22} icon={playing ? "pause" : "play"} label={playing ? "Pause" : "Play"} onPress={() => void p.toggle()} />
      {inline ? null : <IconButton box={40} size={22} icon="next" label="Next track" onPress={() => void p.next()} />}
    </View>
  );
}
