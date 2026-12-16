import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, type ViewStyle } from "react-native";
import { useTheme } from "./theme";
import { motion } from "./tokens";

/** Motion answers the person or keeps a change from teleporting. Nothing loops; all of it stops with reduced motion. */
const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
const native = Platform.OS !== "web";

/** Press feedback for buttons and covers. */
export function usePressStyle() {
  const { reduceMotion } = useTheme();
  return (pressed: boolean): ViewStyle => reduceMotion ? {} : {
    transform: [{ scale: pressed ? 0.97 : 1 }],
    ...(native ? null : ({ transitionProperty: "transform, background-color", transitionDuration: `${motion.fast}ms`, transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)" } as unknown as ViewStyle)),
  };
}

/**
 * Animated style that plays each time `key` changes: a fade, optionally with a small rise or grow.
 * With reduced motion the content is simply there.
 */
export function useAppear(key: unknown, { duration = motion.medium as number, rise = 0, from = 1 }: { duration?: number; rise?: number; from?: number } = {}) {
  const { reduceMotion } = useTheme();
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) { v.setValue(1); return; }
    v.setValue(0);
    const run = Animated.timing(v, { toValue: 1, duration, easing: easeOut, useNativeDriver: native });
    run.start();
    return () => run.stop();
  }, [key, reduceMotion, duration, v]);
  return {
    opacity: v,
    transform: [
      { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) },
      { scale: v.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) },
    ],
  };
}
