import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, BackHandler, View, useWindowDimensions } from "react-native";
import { IconButton, Text, ThemeProvider, layout, useTheme, type TabName } from "@nava/design-system";
import type { AudioEngine } from "@nava/player";
import type { AppStorage } from "@nava/shared";
import { RuntimeProvider, useApp, type AppFetch, type NavaPlatform, type PlatformServices } from "./runtime";
import { NavContext, useNav, type Nav, type Page } from "./nav";
import { Notices, Shell, TabPage } from "./Shell";
import { MiniPlayer } from "./screens/MiniPlayer";
import { DockedPlayer } from "./screens/DockedPlayer";
import { Overlay } from "./screens/Overlay";
import { FullPlayer } from "./screens/FullPlayer";
import { Settings } from "./screens/Settings";
import { Collection } from "./screens/Collection";
import { TrackMenu } from "./screens/TrackMenu";
import { AddTracks, PlaylistPage } from "./screens/Playlists";

export interface NavaProps { engine: AudioEngine; storage: AppStorage; platform: NavaPlatform; fetch?: AppFetch; services?: PlatformServices }
interface HostProps {
  children: React.ReactNode; platform: NavaPlatform;
  insets?: Nav["insets"];
  /** Called when a tab is chosen, so a native navigator can follow. */
  onTab?: (tab: TabName) => void;
}

const NONE = { top: 0, bottom: 0 };
const SHEETS = { player: "page", collection: "page", playlist: "page", settings: "panel", menu: "sheet", "add-tracks": "sheet" } as const;

/** Theme, navigation state and the layers above the app. */
function Host({ children, platform, insets = NONE, onTab }: HostProps) {
  const theme = useApp((s) => s.theme); const motion = useApp((s) => s.reduceMotion); const ready = useApp((s) => s.ready);
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<TabName>("home");
  const [pages, setPages] = useState<Page[]>([]);
  const [focusSearch, setFocusSearch] = useState(0);
  const go = useCallback((t: TabName) => { setTab(t); setPages([]); onTab?.(t); }, [onTab]);
  const open = useCallback((page: Page) => setPages((all) => [...all.filter((p) => p.kind !== page.kind), page]), []);
  const close = useCallback(() => setPages((all) => all.slice(0, -1)), []);
  const compact = platform === "ios" || platform === "android" || (platform === "web" && width < layout.desktopBreakpoint);
  const macWindow = platform === "desktop" && typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);
  const nav: Nav = { tab, go, open, close, focusSearch, insets, compact, titleInset: macWindow ? layout.macTitleInset : 0 };

  const layer = (i: number): React.ReactNode => {
    const p = pages[i];
    if (!p) return null;
    const content = (
      p.kind === "player" ? <FullPlayer initialPanel={p.panel} />
          : p.kind === "settings" ? <Settings />
          : p.kind === "collection" ? <Collection of={p.of} track={p.track} />
          : p.kind === "playlist" ? <PlaylistPage name={p.name} />
          : p.kind === "menu" ? <TrackMenu track={p.track} />
          : <AddTracks playlist={p.playlist} />
    );
    // Pages that cover the tabs keep the mini player with them; the player itself and small sheets do not need it.
    const docked = p.kind === "collection" || p.kind === "playlist" || (p.kind === "settings" && compact);
    return (
      <Overlay key={`${i}-${p.kind}`} kind={SHEETS[p.kind]} onClose={close} above={layer(i + 1)}>
        {docked ? <><View style={{ flex: 1 }}>{content}</View><DockedPlayer /></> : content}
      </Overlay>
    );
  };

  return (
    <ThemeProvider name={theme} reduceMotion={motion}>
      <NavContext.Provider value={nav}>
        {platform === "ios" || platform === "android" ? children : <Shell onSearchShortcut={() => { go("search"); setFocusSearch((n) => n + 1); }} onEscape={close} />}
        {layer(0)}
        {!ready ? <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", backgroundColor: "#100F0D" }}><ActivityIndicator color="#D6FF39" /></View> : null}
      </NavContext.Provider>
    </ThemeProvider>
  );
}

/** Web and desktop: the whole app. */
export function NavaApp({ engine, storage, platform, fetch, services }: NavaProps) {
  return <RuntimeProvider engine={engine} storage={storage} platform={platform} fetch={fetch} services={services}><Host platform={platform}>{null}</Host></RuntimeProvider>;
}

/** iOS and Android: providers around the app's native tab navigator. */
export function NavaRoot({ engine, storage, platform, fetch, services, ...host }: NavaProps & Omit<HostProps, "platform">) {
  return <RuntimeProvider engine={engine} storage={storage} platform={platform} fetch={fetch} services={services}><Host platform={platform} {...host} /></RuntimeProvider>;
}

/** Content of one native tab. Favorites and Stats open inside Library, as on the Flutter phone layout. */
export function TabScreen({ route, focused = true, miniPlayer = true }: { route: "home" | "search" | "flow" | "library" | "playlists"; focused?: boolean; miniPlayer?: boolean }) {
  const { c } = useTheme(); const nav = useNav();
  const sub = route === "library" && (nav.tab === "favorites" || nav.tab === "stats") ? nav.tab : null;
  useEffect(() => {
    if (!sub || !focused) return; // a hidden tab must not swallow the back button
    const h = BackHandler.addEventListener("hardwareBackPress", () => { nav.go("library"); return true; });
    return () => h.remove();
  }, [sub, focused, nav.go]);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: nav.insets.top }}>
      <Notices />
      {sub ? <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12 }}><IconButton icon="back" label="Back to Library" onPress={() => nav.go("library")} /><Text variant="caption">Library</Text></View> : null}
      <View style={{ flex: 1 }}><TabPage tab={sub ?? route} /></View>
      {miniPlayer ? <MiniPlayer /> : null}
    </View>
  );
}
