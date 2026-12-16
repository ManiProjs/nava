import React from "react";
import {
  ActivityIndicator, Image, Pressable, StyleSheet, Text as RNText, TextInput, View,
  type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewStyle,
} from "react-native";
import { Icon, type IconName } from "./icons";
import { useTheme } from "./theme";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { fontSize, fonts, radius, withAlpha } from "./tokens";

type Variant = "body" | "medium" | "bold" | "display" | "caption" | "micro" | "muted";

/** Typography matches Flutter: DM Sans body, Syne Bold for display/brand. */
export type TextInputHandle = React.ComponentRef<typeof TextInput>;
export function Text({ variant = "body", style, ...p }: TextProps & { variant?: Variant }) {
  const { c } = useTheme();
  const base: Record<Variant, TextStyle> = {
    body: { fontFamily: fonts.body, fontSize: fontSize.body, color: c.text },
    medium: { fontFamily: fonts.medium, fontSize: fontSize.small, color: c.text },
    bold: { fontFamily: fonts.bold, fontSize: fontSize.small, color: c.text },
    display: { fontFamily: fonts.display, fontSize: fontSize.heading, color: c.text, letterSpacing: -0.5 },
    caption: { fontFamily: fonts.body, fontSize: fontSize.caption, color: c.muted },
    micro: { fontFamily: fonts.medium, fontSize: fontSize.micro, color: c.muted },
    muted: { fontFamily: fonts.body, fontSize: fontSize.body, color: c.muted },
  };
  return <RNText {...p} style={[base[variant], style]} />;
}

export { Icon, type IconName };

/**
 * Icon control. "plain" = round hover wash (Flutter IconButton), "surface" = bordered tile (top bar),
 * "control" = the player's transport tile. Android gets the native ripple.
 */
export function IconButton({ icon, onPress, label, size = 22, color, active, disabled, style, variant = "plain", box }: {
  icon: IconName; onPress?: () => void; label: string; size?: number; color?: string; active?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
  variant?: "plain" | "surface" | "control"; box?: number;
}) {
  const { c } = useTheme();
  const w = box ?? (variant === "control" ? 44 : 40);
  const shape: ViewStyle = variant === "plain" ? { borderRadius: w / 2 }
    : variant === "surface" ? { borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }
    : { borderRadius: 14, borderWidth: 1, borderColor: active ? c.lime : c.border, backgroundColor: c.surface2 };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, selected: !!active }} disabled={disabled} onPress={onPress}
      hitSlop={6} android_ripple={{ color: withAlpha(c.lime, 0.2), borderless: variant === "plain" }}
      style={({ pressed, hovered }: PressableState) => [{ width: w, height: w, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.4 : 1, overflow: "hidden" }, shape,
        pressed || hovered ? { backgroundColor: withAlpha(c.lime, pressed ? 0.18 : 0.1) } : null, style]}>
      <Icon name={icon} size={size} color={color ?? (active ? c.lime : c.text)} />
    </Pressable>
  );
}

/** Primary transport control: the lime circle. */
export function PlayButton({ playing, onPress, size = 56 }: { playing: boolean; onPress: () => void; size?: number }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={playing ? "Pause" : "Play"} onPress={onPress} android_ripple={{ color: withAlpha(c.onLime, 0.2) }}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: c.lime, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.95 : 1 }] })}>
      <Icon name={playing ? "pause" : "play"} size={size * 0.5} color={c.onLime} />
    </Pressable>
  );
}

type PressableState = { pressed: boolean; hovered?: boolean };

export const Field = React.forwardRef<React.ComponentRef<typeof TextInput>, React.ComponentProps<typeof TextInput> & { label: string; error?: string | null }>(function Field({ label, error, ...p }, ref) {
  const { c } = useTheme();
  const [focus, setFocus] = React.useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text variant="micro" style={{ fontFamily: fonts.bold, letterSpacing: 1 }}>{label.toUpperCase()}</Text>
      <TextInput ref={ref} accessibilityLabel={label} placeholderTextColor={c.muted} autoCapitalize="none" autoCorrect={false}
        {...p} onFocus={(e) => { setFocus(true); p.onFocus?.(e); }} onBlur={(e) => { setFocus(false); p.onBlur?.(e); }}
        style={[{ backgroundColor: c.bg, color: c.text, fontFamily: fonts.body, fontSize: fontSize.body, borderRadius: radius.lg, paddingHorizontal: 13, paddingVertical: 14,
          borderWidth: 1, borderColor: error ? c.danger : focus ? c.lime : c.border, outlineStyle: "none" } as unknown as TextStyle, p.style]} />
      {error ? <Text variant="caption" style={{ color: c.danger }}>{error}</Text> : null}
    </View>
  );
});

export function Card({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { c } = useTheme();
  return <View style={[{ backgroundColor: c.surface, borderRadius: 20, borderWidth: 1, borderColor: c.border, padding: 18 }, style]}>{children}</View>;
}

/** Flutter's OutlinedButton with an optional icon. */
export function Chip({ label, onPress, active, icon, tint, style }: { label: string; onPress?: () => void; active?: boolean; icon?: IconName; tint?: string; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const fg = active ? c.lime : tint ?? c.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active }} onPress={onPress} android_ripple={{ color: withAlpha(c.lime, 0.2) }}
      style={({ hovered, pressed }: PressableState) => [{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, overflow: "hidden",
        backgroundColor: pressed || hovered ? withAlpha(c.lime, 0.1) : active ? withAlpha(c.lime, 0.1) : "transparent",
        borderColor: active ? c.lime : c.border, borderWidth: 1, borderRadius: radius.button, paddingHorizontal: 12, paddingVertical: 10 }, style]}>
      {icon ? <Icon name={icon} size={17} color={fg} /> : null}
      <RNText style={{ fontFamily: fonts.bold, fontSize: fontSize.small, color: fg }}>{label}</RNText>
    </Pressable>
  );
}

/** Flutter `_actionButton`: lime label with a trailing arrow on a surface tile. */
export function ActionButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} android_ripple={{ color: withAlpha(c.lime, 0.2) }}
      style={({ hovered, pressed }: PressableState) => ({ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 8, overflow: "hidden", borderRadius: 12, borderWidth: 1, borderColor: c.border,
        backgroundColor: pressed || hovered ? withAlpha(c.lime, 0.1) : c.surface2, paddingHorizontal: 16, paddingVertical: 13 })}>
      <RNText style={{ fontFamily: fonts.bold, fontSize: fontSize.small, color: c.lime }}>{label}</RNText>
      <Icon name="arrow-forward" size={15} color={c.lime} />
    </Pressable>
  );
}

/** Flutter `_sectionTitle`: title with an optional small lime action on the right. */
export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 2, marginBottom: 14, gap: 8 }}>
      <RNText accessibilityRole="header" style={{ flex: 1, fontFamily: fonts.bold, fontSize: 19, color: c.text }}>{title}</RNText>
      {action ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${action}: ${title}`} onPress={onAction}
          style={({ hovered, pressed }: PressableState) => ({ borderRadius: 9, borderWidth: 1, borderColor: c.border, backgroundColor: hovered || pressed ? withAlpha(c.lime, 0.1) : c.surface2, paddingHorizontal: 11, paddingVertical: 8 })}>
          <RNText style={{ fontFamily: fonts.bold, fontSize: 11, color: c.lime }}>{action}</RNText>
        </Pressable>
      ) : null}
    </View>
  );
}

export function StatTile({ value, label, style }: { value: string | number; label: string; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View style={[{ flex: 1, padding: 13, gap: 5, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }, style]}>
      <RNText style={{ fontFamily: fonts.bold, fontSize: 21, color: c.text }}>{value}</RNText>
      <RNText numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.5, color: c.muted }}>{label}</RNText>
    </View>
  );
}

/** Lime rounded square with three vertical bars (12/15/9) — Nava brand mark from Flutter `_brandLine`. */
export function BrandMark({ size = 28 }: { size?: number }) {
  const { c } = useTheme();
  const k = size / 28;
  return (
    <View accessibilityLabel="Nava" style={{ width: size, height: size, borderRadius: radius.brandMark * k, backgroundColor: c.lime, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 2 * k }}>
      {[12, 15, 9].map((h, i) => <View key={i} style={{ width: 2.5 * k, height: h * k, borderRadius: 2, backgroundColor: c.onLime }} />)}
    </View>
  );
}
export function Wordmark() {
  const { c } = useTheme();
  return (<View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><BrandMark /><RNText style={{ fontFamily: fonts.display, fontSize: fontSize.brand, letterSpacing: -1, color: c.text }}>nava</RNText></View>);
}

const PLACEHOLDER_TINTS = ["#3B4430", "#35333E", "#3D3329", "#303C3A"];
/** Artwork with deterministic tint placeholder (Flutter's fallback tints) while loading / missing. */
export function Artwork({ uri, size, radiusPx = radius.sm, seed = "" }: { uri?: string | null; size: number; radiusPx?: number; seed?: string }) {
  const { c } = useTheme();
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => setFailed(false), [uri]);
  const tint = PLACEHOLDER_TINTS[[...seed].reduce((a, ch) => a + ch.charCodeAt(0), 0) % PLACEHOLDER_TINTS.length]!;
  return (
    <View style={{ width: size, height: size, borderRadius: radiusPx, backgroundColor: tint, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
      {uri && !failed ? <Image source={{ uri }} onError={() => setFailed(true)} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
        : <><Icon name="note" size={size * 0.4} color={c.lime} />{!uri && size >= 80 ? <View style={{ position: "absolute", right: 8, bottom: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: c.lime }} /> : null}</>}
    </View>
  );
}

/** Read-only progress line (mini player). Seeking uses `Slider`. */
export function ProgressBar({ value, max, height = 2 }: { value: number; max: number; height?: number }) {
  const { c } = useTheme();
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return <View style={{ height }}><View style={{ width: `${pct * 100}%`, height, backgroundColor: c.lime }} /></View>;
}

export const fmtTime = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: 40, gap: 8 }}>
      <RNText style={{ fontFamily: fonts.bold, fontSize: 17, color: c.text, textAlign: "center" }}>{title}</RNText>
      {body ? <RNText style={{ fontFamily: fonts.body, fontSize: 12, lineHeight: 19, color: c.muted, textAlign: "center" }}>{body}</RNText> : null}
      {action ? <View style={{ marginTop: 8 }}>{action}</View> : null}
    </View>
  );
}

/** Flutter `_trackRow`: number, artwork, title over "artist · album", duration, trailing controls. */
export function TrackRow({ title, artist, album, artwork, index, duration, trailing, onPress, active, onLongPress, onArtist, onAlbum }: {
  title: string; artist: string; album: string; artwork?: string | null; index: number; duration?: number; trailing?: React.ReactNode;
  onPress?: () => void; onLongPress?: () => void; active?: boolean; onArtist?: () => void; onAlbum?: () => void;
}) {
  const { c } = useTheme();
  const sub: TextStyle = { fontFamily: fonts.body, fontSize: 11, color: c.muted, flexShrink: 1 };
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${artist} · ${album}`} onPress={onPress} onLongPress={onLongPress} android_ripple={{ color: withAlpha(c.lime, 0.2) }}
        style={({ pressed, hovered }: PressableState) => ({ flex: 1, flexDirection: "row", alignItems: "center", paddingVertical: 8, borderRadius: 12,
          backgroundColor: pressed ? withAlpha(c.lime, 0.12) : hovered ? c.surface : "transparent" })}>
        <RNText style={{ width: 22, textAlign: "center", fontFamily: fonts.medium, fontSize: 11, color: active ? c.lime : c.muted }}>{active ? "♫" : index + 1}</RNText>
        <View style={{ marginLeft: 10, marginRight: 12 }}><Artwork uri={artwork} size={46} seed={album} /></View>
        <View style={{ flex: 1, gap: 4 }}>
          <RNText numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, color: active ? c.lime : c.text }}>{title}</RNText>
          <View style={{ flexDirection: "row", gap: 5 }}>
            <RNText numberOfLines={1} style={sub} onPress={onArtist}>{artist}</RNText>
            <RNText style={sub}>·</RNText>
            <RNText numberOfLines={1} style={sub} onPress={onAlbum}>{album}</RNText>
          </View>
        </View>
        {duration != null ? <RNText style={{ marginLeft: 8, fontFamily: fonts.body, fontSize: 10, color: c.muted }}>{fmtTime(duration * 1000)}</RNText> : null}
      </Pressable>
      {trailing}
    </View>
  );
}

/** The player's restrained accent wash (Flutter `_playerOverlay` gradient): tinted top-right, fading to bg. */
export function Ambient() {
  const { c } = useTheme();
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="nava-ambient" x1="1" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c.lime} stopOpacity={0.18} />
          <Stop offset="0.48" stopColor={c.lime} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#nava-ambient)" />
    </Svg>
  );
}
