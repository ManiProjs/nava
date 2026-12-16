import React from "react";
import { Pressable, View } from "react-native";
import { Button, Icon, IconButton, Text, Wordmark, fonts, layout, useTheme, type IconName, type TabName } from "@nava/design-system";
import { useApp, useHandoff, usePlatform, usePlayerState } from "./runtime";
import { MiniPlayer } from "./screens/MiniPlayer";
import { Home } from "./screens/Home";
import { Search } from "./screens/Search";
import { Library } from "./screens/Library";
import { Playlists } from "./screens/Playlists";
import { Favorites } from "./screens/Favorites";
import { Stats } from "./screens/Stats";
import { useShortcuts } from "./shortcuts";
import { dragRegion, useNav } from "./nav";

export const NAV: { tab: TabName; label: string; icon: IconName }[] = [
  { tab: "home", label: "Home", icon: "home" }, { tab: "search", label: "Search", icon: "search" },
  { tab: "library", label: "Library", icon: "library" }, { tab: "playlists", label: "Playlists", icon: "playlist" },
  { tab: "favorites", label: "Favorites", icon: "heart" }, { tab: "stats", label: "Stats", icon: "stats" },
];

export function TabPage({ tab }: { tab: TabName }) {
  const Screen = { home: Home, search: Search, library: Library, playlists: Playlists, favorites: Favorites, stats: Stats }[tab];
  return <Screen />;
}

/** Offline and "continue from another device" strips. */
export function Notices() {
  const { c } = useTheme();
  const offlineMode = useApp((x) => x.offlineMode);
  const handoff = useHandoff(); const banner = handoff.banner;
  const strip = { paddingHorizontal: layout.pagePadding, backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.border, flexDirection: "row", alignItems: "center" } as const;
  return (
    <>
      {offlineMode ? <View accessibilityLiveRegion="polite" style={[strip, { paddingVertical: 6, gap: 8 }]}><Icon name="offline" size={16} color={c.lime} /><Text variant="caption">Offline — playing downloads and local music</Text></View> : null}
      {banner ? (
        <View accessibilityLiveRegion="polite" style={[strip, { paddingVertical: 12, gap: 12, flexWrap: "wrap" }]}>
          <Icon name="device" size={18} color={c.lime} />
          <View style={{ flex: 1, minWidth: 160 }}><Text variant="bold" style={{ fontSize: 13 }}>Continue from {banner.fromName}</Text><Text variant="caption" numberOfLines={1}>{banner.track ? `${banner.track.title} · ${banner.track.artist}` : "Your queue is waiting"}</Text></View>
          <Button title="Continue here" onPress={() => void handoff.accept()} /><Button title="Dismiss" variant="outlined" onPress={() => void handoff.dismiss()} />
        </View>
      ) : null}
    </>
  );
}

/** Web and desktop frame: the Flutter app's top bar + sidebar, or its bottom tabs on narrow screens. */
export function Shell({ onSearchShortcut, onEscape }: { onSearchShortcut: () => void; onEscape: () => void }) {
  const { c } = useTheme(); const nav = useNav();
  const platform = usePlatform();
  const connected = useApp((x) => x.connection === "connected");
  const hasTrack = !!usePlayerState().track;
  const dot = <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: connected ? c.lime : c.muted }} />;

  useShortcuts({ enabled: true, onSettings: () => nav.open({ kind: "settings" }), onSearch: onSearchShortcut, onLyrics: () => nav.open({ kind: "player", panel: "lyrics" }), onEscape });

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {!nav.compact ? (
        <View {...dragRegion} style={{ height: layout.topBarHeightDesktop, paddingLeft: nav.titleInset || layout.pagePadding, paddingRight: layout.pagePadding, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: c.border }}>
          <Wordmark />
          <View style={{ flex: 1 }} />
          <Pressable accessibilityRole="button" accessibilityLabel={connected ? "Navidrome" : "Connect"} onPress={() => nav.go("library")} style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface2 }}>
            {dot}<Text style={{ fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.5 }}>{connected ? "NAVIDROME" : "CONNECT"}</Text>
          </Pressable>
          {hasTrack ? <IconButton variant="surface" icon="flow" label="Show player" onPress={() => nav.open({ kind: "player" })} /> : null}
          <IconButton variant="surface" icon="settings" label="Settings" onPress={() => nav.open({ kind: "settings" })} />
        </View>
      ) : null}
      <Notices />
      <View style={{ flex: 1, flexDirection: "row" }}>
        {!nav.compact ? (
          <View accessibilityRole="menu" style={{ width: layout.desktopSidebarWidth, paddingHorizontal: 16, paddingTop: 22, paddingBottom: 18, borderRightWidth: 1, borderRightColor: c.border }}>
            <Text style={{ paddingHorizontal: 14, paddingBottom: 18, fontFamily: fonts.bold, fontSize: 10, letterSpacing: 1.3, color: c.muted }}>WORKSPACE</Text>
            {NAV.map((n) => <NavItem key={n.tab} {...n} active={nav.tab === n.tab} onPress={() => nav.go(n.tab)} />)}
            <View style={{ flex: 1 }} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
              {dot}<Text style={{ fontSize: 10, color: c.muted }}>{connected ? "Server connected" : "Not connected"}</Text>
            </View>
          </View>
        ) : null}
        <View style={{ flex: 1 }}><TabPage tab={nav.tab} /></View>
      </View>
      <MiniPlayer />
      {nav.compact ? <TabBar /> : null}
    </View>
  );
}

function NavItem({ label, icon, active, onPress }: { label: string; icon: IconName; active: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="menuitem" accessibilityState={{ selected: active }} accessibilityLabel={label} onPress={onPress}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 14, marginBottom: 6, borderRadius: 10, backgroundColor: active ? c.surface2 : hovered ? c.surface : "transparent" })}>
      <Icon name={icon} size={22} color={active ? c.lime : c.muted} />
      <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: active ? c.text : c.muted }}>{label}</Text>
    </Pressable>
  );
}

/** Narrow web only; iOS and Android use the native tab bar. */
function TabBar() {
  const { c } = useTheme(); const nav = useNav();
  return (
    <View accessibilityRole="tablist" style={{ height: 70, flexDirection: "row", paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: c.border }}>
      {NAV.slice(0, 4).map((n) => {
        const active = nav.tab === n.tab || (n.tab === "library" && (nav.tab === "favorites" || nav.tab === "stats"));
        return (
          <Pressable key={n.tab} accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={n.label} onPress={() => nav.go(n.tab)} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 3 }}>
            <Icon name={n.icon} size={22} color={active ? c.lime : c.muted} />
            <Text style={{ fontFamily: fonts.medium, fontSize: 10, color: active ? c.lime : c.muted }}>{n.label}</Text>
            {active ? <View style={{ position: "absolute", bottom: 0, width: 18, height: 2, borderRadius: 1, backgroundColor: c.lime }} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
