import { Platform, View } from "react-native";
import { SafeAreaView } from "react-native-screens/experimental";

/**
 * Keeps the mini player above the native tab bar. Only iOS needs help: on Android, expo-router already wraps
 * each native tab in a bottom safe area, and a second one leaves a blank box the height of the tab bar.
 */
export function TabSurface({ children }: { children: React.ReactNode }) {
  if (Platform.OS !== "ios") return <View style={{ flex: 1 }}>{children}</View>;
  return <SafeAreaView edges={{ bottom: true }} style={{ flex: 1 }}>{children}</SafeAreaView>;
}
