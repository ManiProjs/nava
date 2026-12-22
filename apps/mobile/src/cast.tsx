import React from "react";
import { Platform, View } from "react-native";
import { requireNativeView, requireOptionalNativeModule } from "expo";
import type { CastBridge } from "@nava/app";

/** AirPlay on iOS, through the system's own button. Android and Expo Go have no such module, so the button is not drawn. */
export function createCast(): CastBridge | undefined {
  if (Platform.OS !== "ios" || !requireOptionalNativeModule("NavaCast")) return undefined;
  const Native = requireNativeView<{ tint: string; style: object }>("NavaCast");
  return { Button: ({ size, color }) => <View style={{ width: 42, height: 42, alignItems: "center", justifyContent: "center" }}><Native tint={color} style={{ width: size, height: size }} /></View> };
}
