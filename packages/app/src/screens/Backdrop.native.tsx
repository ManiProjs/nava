import React, { useEffect, useRef } from "react";
import { Animated, Easing, Image, StyleSheet, View } from "react-native";
import { isDark, useTheme } from "@nava/design-system";
import { FADE_MS, useLayers } from "./backdrop-layers";

/**
 * A slow, blurred wash of the cover behind now playing (iOS and Android).
 *
 * Cheap on purpose: the cover is a 64px thumbnail blurred by the image view, and everything that moves is a
 * transform or opacity run by the native driver, so the JS thread does nothing per frame. The motion stops
 * when playback pauses and with reduced motion.
 */
export function Backdrop({ uri, playing }: { uri: string | null; playing: boolean }) {
  const { c, name, reduceMotion } = useTheme();
  const layers = useLayers(uri);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { overflow: "hidden", backgroundColor: c.bg }]}>
      {layers.map((l, i) => <Layer key={l.key} uri={l.uri} fadeIn={i > 0 || layers.length === 1} still={reduceMotion} playing={playing} />)}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, opacity: isDark(name) ? 0.52 : 0.7 }]} />
    </View>
  );
}

/** 0 → 1 → 0, forever, while `run`. Stopping keeps the value, so it picks up where it left off. */
function useDrift(seconds: number, run: boolean) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!run) return;
    const step = (to: number) => Animated.timing(v, { toValue: to, duration: seconds * 1000, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [run, seconds, v]);
  return v;
}

function Layer({ uri, fadeIn, still, playing }: { uri: string; fadeIn: boolean; still: boolean; playing: boolean }) {
  const run = playing && !still;
  const a = useDrift(38, run); const b = useDrift(53, run);
  const opacity = useRef(new Animated.Value(fadeIn && !still ? 0 : 1)).current;
  useEffect(() => {
    if (!fadeIn || still) { opacity.setValue(1); return; }
    const f = Animated.timing(opacity, { toValue: 1, duration: FADE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    f.start();
    return () => f.stop();
  }, [fadeIn, still, opacity]);
  const lerp = (v: Animated.Value, out: [number, number]) => v.interpolate({ inputRange: [0, 1], outputRange: out });
  const deg = (v: Animated.Value, out: [number, number]) => v.interpolate({ inputRange: [0, 1], outputRange: [`${out[0]}deg`, `${out[1]}deg`] });
  // Sized in points so the offsets stay proportional to the screen without measuring it.
  const wash = { position: "absolute", left: "-30%", top: "-30%", width: "160%", height: "160%" } as const;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
      <Animated.View style={[wash, { transform: [{ translateX: lerp(a, [-30, 30]) }, { translateY: lerp(a, [-20, 26]) }, { rotate: deg(a, [-4, 6]) }, { scale: lerp(a, [1, 1.28]) }] }]}>
        <Image source={{ uri }} resizeMode="cover" blurRadius={22} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
      </Animated.View>
      <Animated.View style={[wash, { opacity: 0.6, transform: [{ translateX: lerp(b, [34, -34]) }, { translateY: lerp(b, [30, -24]) }, { rotate: deg(b, [10, -8]) }, { scale: lerp(b, [1.3, 1.02]) }] }]}>
        <Image source={{ uri }} resizeMode="cover" blurRadius={22} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
      </Animated.View>
    </Animated.View>
  );
}
