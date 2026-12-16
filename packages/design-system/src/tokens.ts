/**
 * Nava design tokens. Source of truth: the Flutter app
 * (`C` in lib/main.dart, ThemeData in lib/src/app_widgets.dart). Values are copied verbatim.
 */
export type ThemeName = "dark" | "amoled" | "light";

export interface Palette {
  bg: string; surface: string; surface2: string; border: string; text: string; muted: string;
  /** Brand accent ("lime") */
  lime: string;
  /** Foreground drawn on top of lime (Flutter `C.black`) */
  onLime: string; danger: string; onDanger: string; scrim: string;
}

const darkBase = { text: "#F5F3EC", muted: "#A29D91", lime: "#D6FF39", danger: "#FF8585", onDanger: "#FFFFFF", scrim: "#000000" };

export const palettes: Record<ThemeName, Palette> = {
  dark: { ...darkBase, bg: "#100F0D", surface: "#1B1916", surface2: "#24211D", border: "#302D28", onLime: "#100F0D" },
  amoled: { ...darkBase, bg: "#000000", surface: "#090909", surface2: "#141414", border: "#242424", onLime: "#000000" },
  light: {
    bg: "#F6F6F3", surface: "#FFFFFF", surface2: "#EBEBE6", border: "#D8D8D0", text: "#171713", muted: "#68685F",
    lime: "#426600", onLime: "#FFFFFF", danger: "#B42318", onDanger: "#FFFFFF", scrim: "#000000",
  },
};

export const isDark = (t: ThemeName) => t !== "light";

/** Font families. Names match the files in assets/fonts (see loadFonts in each app). */
export const fonts = {
  display: "Syne-Bold",   // Flutter `SyneBold`
  body: "DMSans-Regular", // `DMSans`
  medium: "DMSans-Medium",// `DMSansMedium`
  bold: "DMSans-Bold",    // `DMSansBold`
} as const;

/** Font sizes in use across the Flutter app, by frequency: 10, 12, 11, 13, 22, 35, 20, 14, 42 ... */
export const fontSize = { micro: 10, caption: 11, small: 12, body: 13, base: 14, title: 20, heading: 22, brand: 23, display: 35, hero: 42 } as const;

/** Border radii observed in Flutter (BorderRadius.circular). */
export const radius = { xs: 4, sm: 8, md: 10, button: 11, lg: 12, xl: 16, pill: 20, brandMark: 9 } as const;

/** Spacing is a loose 2/4/8-ish scale in Flutter; named steps for the recurring values. */
export const space = { xxs: 2, xs: 4, sm: 8, md: 10, lg: 13, xl: 17, page: 22 } as const;

/** Durations (ms) and the dominant curve (easeOutCubic). */
export const motion = {
  fast: 150, base: 160, medium: 250, slow: 320, ambient: 700,
  easeOutCubic: [0.215, 0.61, 0.355, 1] as const,
} as const;

/** Layout constants taken from lib/src/home_layout.dart etc. */
export const layout = {
  desktopSidebarWidth: 252,
  topBarHeightDesktop: 54,
  topBarHeightMobile: 64,
  /** content max width */
  contentMaxWidth: 1280,
  /** full-player / flow column max width */
  readableMaxWidth: 720,
  /** macOS traffic-light inset on the top bar */
  macTitleInset: 82,
  pagePadding: 22,
  /** library grid switches from 2 to 3 columns at this width */
  gridThreeColumnsAt: 900,
  /** player goes two-column above this width */
  playerWideAt: 680,
  /** below this width, use the touch/mobile navigation */
  desktopBreakpoint: 900,
} as const;

export const tabs = ["home", "search", "flow", "library", "playlists", "favorites", "stats"] as const;
export type TabName = (typeof tabs)[number];

export const withAlpha = (hex: string, alpha: number): string => {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255).toString(16).padStart(2, "0");
  return `${hex}${a}`.toUpperCase();
};
