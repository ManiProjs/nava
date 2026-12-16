# Nava 1.0 migration — progress

_Last updated 2026-12-16. The Flutter app is untouched and still builds from `lib/`. Nothing is committed._

## Honest summary
All shared logic and UI for the Flutter feature set is written, and the UI now follows the Flutter app's layout. **Verified:** 99 automated tests, strict `tsc` (web and mobile), a 50-check browser e2e at 1280×800 and 390×844 against a mock Navidrome with screenshots compared to the Flutter build, web export, Android and iOS Hermes bundle exports. **Not verified:** anything running on an iOS/Android device or emulator (none is installed here), so the native tab bar, controls, sheets and alerts have never been seen; Windows, Linux, a signed release build, the macOS folder dialog and media keys, real Navidrome servers, and `expo-audio` at runtime. See 02-PARITY-CHECKLIST.md for per-feature status.

## Decisions
- Bun workspaces (hoisted linker; Metro needs a flat `node_modules`). One universal UI package `@nava/app` for Expo mobile, Expo Web and Tauri.
- **Redesign (branch `redesign`):** Home leads with recommendations; see `docs/superpowers/specs/2026-12-16-redesign-design.md`. Before it, layout followed the Flutter app. Icons stay Nava's own SVG set (no Material glyphs).
- **Native elements in the Expo app:** platform tab bar (`NativeTabs`, Nava icons as template PNGs), switch/button/slider/picker from `@expo/ui` (`controls.native.tsx`), iOS page-sheet modals, system alert for destructive confirmation. Web and desktop draw the Flutter-style controls.
- Kept although Flutter lacks them: "Browse your library" (albums/artists) under the Library shelves, move up/down instead of drag-to-reorder, queue/Flow actions in the track menu.
- Storage: expo-sqlite + SecureStore (mobile), IndexedDB (web/desktop) + OS keychain via Rust (desktop). AsyncStorage was removed (its v3 native module is missing in Expo Go — the reported error).
- Handoff follows `docs/superpowers/specs/2026-11-26-queue-handoff-design.md`: device identity in the Subsonic `c` param (`Nava · <name> · <tag>`), compares server timestamps only, saves only after real local activity.
- Overlays use React Native `Modal` so menus open above list rows on every platform.

## Bugs found by testing and fixed
- Render loop from an unstable player-state snapshot (regression test).
- `useTheme()` called conditionally in `SignIn` (user-reported).
- `HtmlAudioEngine` left a paused load (restore/handoff) stuck in "loading", so the mini player showed Pause (regression test).
- `addToPlaylist` didn't de-duplicate ids within one call.

## Known gaps / limitations
- **Lock-screen next/previous and Android Auto browse** are not exposed by `expo-audio`; needs a native module (react-native-track-player) in a dev build. Lock-screen play/pause/seek metadata is wired but unrun.
- **Visualizer** and **sleep timer** not ported. Playlist drag-to-reorder is up/down buttons.
- `L` opens lyrics here; in Flutter it likes/unlikes the track.
- Native: replacing the track menu with an album/artist page dismisses one iOS modal while presenting another — needs a device check.
- Native tab taps do not update the app's `tab` state, so Library keeps showing Favorites/Stats until you go back.
- Mobile: local-folder scanning reads whole files for tags (slow on big libraries); SAF permission persistence on Android untested.
- Browser: File System Access folders need re-permission each visit; Firefox/Safari fall back to `<input webkitdirectory>` and must re-pick the folder after a reload. Plain web needs the Navidrome server to allow CORS.
- Desktop: `tauri build` not re-run since adding the dialog plugin/asset protocol; Windows/Linux never built.
- No deep links (navigation is tab state, as in Flutter); no screen-reader audit; no CI.
- Library/album-art caching relies on the platform image cache; no custom LRU.

## Desktop (Tauri)
The macOS debug app was driven from inside (14 checks against the mock, separate app identifier so the real keychain item is untouched). Fixed there: window could not be dragged; full-screen headers sat under the traffic lights; artwork and audio from a plain-`http` domain were blocked (`src-tauri/Info.plist`). Window now matches Flutter (min 900×620, centred, lowered traffic lights).

## Expo Go
Lock screen controls and reliable background playback on Android need a development build (`cd apps/mobile && bunx expo run:android`): the playback service is added by the `expo-audio` config plugin at native build time. In Expo Go they are skipped.

## How to run
```
bun install
bun test packages                      # unit tests
bunx tsc -p apps/web/tsconfig.json --noEmit
cd apps/mobile && bunx expo start -c   # -c clears Metro cache; Expo Go or dev build
cd apps/web && bunx expo export --platform web --output-dir dist
cd apps/desktop && env -u CI bunx tauri build --debug --bundles app
bun tools/mock-navidrome.ts 4599       # demo / demo
bun tools/e2e-web.ts <appUrl> <mockUrl> <outDir> [w] [h]   # Chrome: --remote-debugging-port=9333 --autoplay-policy=no-user-gesture-required --mute-audio
```
