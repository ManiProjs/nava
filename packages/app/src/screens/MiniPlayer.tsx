import React from "react";
import { Animated, Pressable, View } from "react-native";
import { Artwork, IconButton, PlayButton, ProgressBar, Text, fonts, useAppear, useTheme } from "@nava/design-system";
import { usePlayer, usePlayerState } from "../runtime";
import { useArtwork } from "../hooks";
import { useNav } from "../nav";

export function MiniPlayer() {
  const { c } = useTheme(); const nav = useNav();
  const p = usePlayer(); const s = usePlayerState();
  const art = useArtwork(s.track, 128);
  const enter = useAppear(!!s.track, { rise: 24 });
  if (!s.track) return null;
  const open = () => nav.open({ kind: "player" });
  const playing = s.status === "playing" || s.status === "loading";
  return (
    <Animated.View style={[{ backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border }, enter]}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingVertical: 9 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Open player" onPress={open} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Artwork uri={art} size={42} seed={s.track.album} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 12 }}>{s.track.title}</Text>
            <Text numberOfLines={1} style={{ fontSize: 10, color: c.muted }}>{s.status === "error" ? s.error ?? "Playback error" : s.track.artist}</Text>
          </View>
        </Pressable>
        <PlayButton size={40} playing={playing} onPress={() => void p.toggle()} />
        <View style={{ width: 8 }} />
        <IconButton variant="control" box={40} size={21} icon="next" label="Next track" onPress={() => void p.next()} />
        <IconButton icon="expand" size={18} label="Expand player" onPress={open} />
      </View>
      <ProgressBar value={s.positionMs} max={s.durationMs || s.track.duration * 1000} />
    </Animated.View>
  );
}
