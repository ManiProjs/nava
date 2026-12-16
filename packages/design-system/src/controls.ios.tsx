/** iOS: the SwiftUI button, in Liquid Glass where the system has it. Other controls are shared with Android. */
import React from "react";
import { ActivityIndicator } from "react-native";
import { Host } from "@expo/ui";
import { Button as SwiftUIButton, Text as SwiftUIText } from "@expo/ui/swift-ui";
import { buttonStyle, controlSize, disabled as disabledModifier, font, foregroundStyle, tint } from "@expo/ui/swift-ui/modifiers";
import type { ButtonProps } from "./controls";
import { liquidGlass } from "./glass";
import { useTheme } from "./theme";
import { isDark } from "./tokens";

export { Select, Slider, Toggle } from "./controls.native";

export function Button({ title, onPress, variant = "filled", disabled, loading }: ButtonProps) {
  const { c, name } = useTheme();
  if (loading) return <ActivityIndicator accessibilityLabel={title} color={c.lime} style={{ padding: 12 }} />;
  const style = variant === "filled" ? (liquidGlass ? "glassProminent" : "borderedProminent")
    : variant === "outlined" ? (liquidGlass ? "glass" : "bordered") : "plain";
  // Lime is a light colour: white text on it cannot be read, so the label takes the background's dark.
  const label = variant === "filled" ? (isDark(name) ? c.bg : c.text) : variant === "outlined" ? c.text : c.lime;
  return (
    <Host matchContents seedColor={c.lime} colorScheme={isDark(name) ? "dark" : "light"}>
      <SwiftUIButton onPress={onPress} modifiers={[buttonStyle(style), controlSize("large"), tint(c.lime), disabledModifier(!!disabled)]}>
        <SwiftUIText modifiers={[font({ size: 16, weight: "semibold" }), foregroundStyle(label)]}>{title}</SwiftUIText>
      </SwiftUIButton>
    </Host>
  );
}
