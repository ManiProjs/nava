/**
 * Form controls for web and desktop, drawn to match the Flutter app's Material widgets.
 * iOS and Android use `controls.native.tsx` (real platform controls); keep the exports identical.
 */
import React, { useState } from "react";
import { ActivityIndicator, Pressable, Text as RNText, View } from "react-native";
import { Icon, type IconName } from "./icons";
import { useTheme } from "./theme";
import { fonts, radius, withAlpha } from "./tokens";

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={() => onChange(!value)} hitSlop={8}
      style={{ width: 52, height: 32, borderRadius: 16, paddingHorizontal: value ? 2 : 6, backgroundColor: value ? c.lime : c.surface2, borderWidth: 2, borderColor: value ? c.lime : c.border, alignItems: value ? "flex-end" : "flex-start", justifyContent: "center" }}>
      <View style={{ width: value ? 24 : 16, height: value ? 24 : 16, borderRadius: 12, backgroundColor: value ? c.onLime : c.muted }} />
    </Pressable>
  );
}

export interface ButtonProps { title: string; onPress?: () => void; variant?: "filled" | "outlined" | "text"; disabled?: boolean; loading?: boolean; icon?: IconName }
export function Button({ title, onPress, variant = "filled", disabled, loading, icon }: ButtonProps) {
  const { c } = useTheme();
  const filled = variant === "filled";
  const fg = filled ? c.onLime : variant === "text" ? c.lime : c.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }} disabled={disabled || loading} onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: radius.button,
        paddingHorizontal: filled ? 17 : 15, paddingVertical: filled ? 14 : 12, opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        backgroundColor: filled ? c.lime : pressed ? withAlpha(c.lime, 0.1) : "transparent", borderWidth: variant === "outlined" ? 1 : 0, borderColor: c.border })}>
      {loading ? <ActivityIndicator size="small" color={fg} /> : icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <RNText style={{ fontFamily: fonts.bold, fontSize: 12, color: fg }}>{title}</RNText>
    </Pressable>
  );
}

/** Track with a round thumb; reports the value when the pointer is released. */
export function Slider({ value, max = 1, onCommit, label }: { value: number; max?: number; onCommit: (v: number) => void; label: string }) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? value;
  const pct = max > 0 ? Math.min(1, Math.max(0, shown / max)) : 0;
  const at = (x: number) => Math.min(1, Math.max(0, w ? x / w : 0)) * max;
  return (
    <View accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
      onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 24, justifyContent: "center" }}
      onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => setDrag(at(e.nativeEvent.locationX))} onResponderMove={(e) => setDrag(at(e.nativeEvent.locationX))}
      onResponderRelease={(e) => { onCommit(at(e.nativeEvent.locationX)); setDrag(null); }} onResponderTerminate={() => setDrag(null)}>
      <View pointerEvents="none" style={{ height: 4, borderRadius: 3, backgroundColor: c.border }}><View style={{ width: `${pct * 100}%`, height: 4, borderRadius: 3, backgroundColor: c.lime }} /></View>
      <View pointerEvents="none" style={{ position: "absolute", left: Math.max(0, pct * w - 6), width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: c.text, backgroundColor: c.lime }} />
    </View>
  );
}

export interface SelectOption<T extends string | number> { value: T; label: string }
/** One-of-N choice. A compact row of outlined buttons on web/desktop; a native menu picker on phones. */
export function Select<T extends string | number>({ value, options, onChange, label }: { value: T; options: SelectOption<T>[]; onChange: (v: T) => void; label: string }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {options.map((o) => (
        <Pressable key={o.value} accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ checked: o.value === value }} onPress={() => onChange(o.value)}
          style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.sm, borderWidth: 1, borderColor: o.value === value ? c.lime : c.border, backgroundColor: o.value === value ? withAlpha(c.lime, 0.1) : "transparent" }}>
          <RNText style={{ fontFamily: fonts.bold, fontSize: 12, color: o.value === value ? c.lime : c.text }}>{o.label}</RNText>
        </Pressable>
      ))}
    </View>
  );
}
