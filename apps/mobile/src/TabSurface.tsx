import { Platform, View } from "react-native";
import { SafeAreaView } from "react-native-screens/experimental";
import { liquidGlass, useTheme } from "@nava/design-system";

/**
 * Places a tab's content against the native tab bar. With Liquid Glass the content runs underneath the bar.
 * Older iOS needs the mini player kept above it. On Android, expo-router already wraps each native tab in a
 * bottom safe area, and a second one leaves a blank box the height of the tab bar.
 */
export function TabSurface({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  if (Platform.OS !== "ios" || liquidGlass) return <View style={{ flex: 1, backgroundColor: c.bg }}>{children}</View>;
  return <View style={{ flex: 1, backgroundColor: c.bg }}><SafeAreaView edges={{ bottom: true }} style={{ flex: 1 }}>{children}</SafeAreaView></View>;
}
