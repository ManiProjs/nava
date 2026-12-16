import { useCallback, useMemo } from "react";
import { Platform, View } from "react-native";
import { router } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { NavaRoot } from "@nava/app";
import { isDark, useTheme, type TabName } from "@nava/design-system";
import { fontSources } from "../src/fonts";
import { createEngine } from "../src/engine";
import { createStorage } from "../src/storage";
import { createOfflineFiles } from "../src/offline-files";
import { createLocalMusic } from "../src/local-music";

const ROUTES: Record<TabName, string> = { home: "/", search: "/search", library: "/library", playlists: "/playlists", favorites: "/library", stats: "/library" };

export default function Root() {
  const [loaded, error] = useFonts(fontSources);
  // Fall back to system fonts if loading fails rather than blocking the app.
  if (!loaded && !error) return <View style={{ flex: 1, backgroundColor: "#100F0D" }} />;
  return <SafeAreaProvider><App /></SafeAreaProvider>;
}

function App() {
  const insets = useSafeAreaInsets();
  const engine = useMemo(createEngine, []);
  const storage = useMemo(createStorage, []);
  const services = useMemo(() => ({ offlineFiles: createOfflineFiles(), localMusic: createLocalMusic(), deviceName: Platform.OS === "ios" ? "iPhone" : "Android phone" }), []);
  const onTab = useCallback((tab: TabName) => router.navigate(ROUTES[tab] as never), []);
  return (
    <NavaRoot engine={engine} storage={storage} services={services} platform={Platform.OS === "ios" ? "ios" : "android"} insets={insets} onTab={onTab}>
      <Tabs />
    </NavaRoot>
  );
}

/** The platform's own tab bar (UITabBar / Material navigation bar) carrying Nava's icons. */
function Tabs() {
  const { c, name } = useTheme();
  return (
    <>
      <StatusBar style={isDark(name) ? "light" : "dark"} />
      <NativeTabs backgroundColor={c.bg} tintColor={c.lime} iconColor={{ default: c.muted, selected: c.lime }} indicatorColor={c.surface2} rippleColor={c.surface2}
        labelStyle={{ default: { color: c.muted }, selected: { color: c.lime } }} labelVisibilityMode="labeled">
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Icon src={require("../assets/tabs/home.png")} renderingMode="template" />
          <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="search">
          <NativeTabs.Trigger.Icon src={require("../assets/tabs/search.png")} renderingMode="template" />
          <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="library">
          <NativeTabs.Trigger.Icon src={require("../assets/tabs/library.png")} renderingMode="template" />
          <NativeTabs.Trigger.Label>Library</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="playlists">
          <NativeTabs.Trigger.Icon src={require("../assets/tabs/playlist.png")} renderingMode="template" />
          <NativeTabs.Trigger.Label>Playlists</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    </>
  );
}
