import React from "react";
import { Image, StyleSheet, View, type ImageStyle, type ViewStyle } from "react-native";
import { isDark, useTheme } from "@nava/design-system";
import { FADE_MS, useLayers } from "./backdrop-layers";

/**
 * A slow, blurred wash of the cover behind now playing (web and desktop).
 *
 * Cheap on purpose: the cover is a 64px thumbnail, it is blurred once (the filter sits on a layer that never
 * changes), and only `transform` and `opacity` animate, which the browser composites on the GPU without
 * repainting. The motion stops when playback pauses and with reduced motion.
 */
export function Backdrop({ uri, playing }: { uri: string | null; playing: boolean }) {
  const { c, name, reduceMotion } = useTheme();
  const layers = useLayers(uri);
  return (
    <View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, { overflow: "hidden", backgroundColor: c.bg }]}>
      {layers.map((l, i) => <Layer key={l.key} uri={l.uri} fadeIn={i > 0 || layers.length === 1} still={reduceMotion} playing={playing} />)}
      {/* Keeps the text and controls readable whatever the cover looks like. */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, opacity: isDark(name) ? 0.52 : 0.7 }]} />
    </View>
  );
}

type Anim = { animationKeyframes: Record<string, object>; animationDuration: string; animationIterationCount: "infinite"; animationTimingFunction: string; animationDirection: "alternate"; animationPlayState: string };
const drift = (from: object, to: object, seconds: number, playing: boolean): Anim => ({
  animationKeyframes: { "0%": from, "100%": to }, animationDuration: `${seconds}s`, animationIterationCount: "infinite",
  animationTimingFunction: "ease-in-out", animationDirection: "alternate", animationPlayState: playing ? "running" : "paused",
});

function Layer({ uri, fadeIn, still, playing }: { uri: string; fadeIn: boolean; still: boolean; playing: boolean }) {
  const blur = { filter: "blur(38px) saturate(1.35)", willChange: "transform" } as unknown as ImageStyle;
  const big = (extra: ViewStyle) => ({ position: "absolute", width: "130%", height: "130%", ...extra }) as ViewStyle;
  // Two copies drifting on different loops, so the colors slide past each other instead of just swaying.
  const a = still ? {} : drift({ transform: "translate(-6%, -4%) rotate(-4deg) scale(1.15)" }, { transform: "translate(6%, 5%) rotate(6deg) scale(1.45)" }, 38, playing);
  const b = still ? {} : drift({ transform: "translate(7%, 6%) rotate(10deg) scale(1.5)" }, { transform: "translate(-7%, -6%) rotate(-8deg) scale(1.2)" }, 53, playing);
  const fade = fadeIn && !still ? ({ animationKeyframes: { "0%": { opacity: 0 }, "100%": { opacity: 1 } }, animationDuration: `${FADE_MS}ms`, animationFillMode: "both", animationTimingFunction: "ease-out" } as unknown as ViewStyle) : null;
  return (
    <View style={[StyleSheet.absoluteFill, fade]}>
      <View style={[big({ left: "-15%", top: "-15%" }), a as unknown as ViewStyle]}><Image source={{ uri }} resizeMode="cover" style={[StyleSheet.absoluteFill, blur]} accessibilityIgnoresInvertColors /></View>
      <View style={[big({ left: "-15%", top: "-15%", opacity: 0.6 }), b as unknown as ViewStyle]}><Image source={{ uri }} resizeMode="cover" style={[StyleSheet.absoluteFill, blur]} accessibilityIgnoresInvertColors /></View>
    </View>
  );
}
