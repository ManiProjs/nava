# Audio architecture & platform validation

`@nava/player` defines `AudioEngine` (one URL at a time + now-playing metadata + remote commands) and `PlayerController` (queue, shuffle/repeat, auto-advance, error skipping, ReplayGain volume, restore-paused). Engines are per platform:

| Platform | Engine | Background / lock screen | Status |
|---|---|---|---|
| Web | `HtmlAudioEngine` (HTMLAudioElement + Media Session) | Media keys + OS now-playing via Media Session where the browser supports it | ✅ verified in headless Chrome: load, play, pause, next, timer, scrobble "now playing" |
| Desktop (Tauri, WebKit/WebView2/WebKitGTK) | same `HtmlAudioEngine` inside the webview | Media Session support depends on the webview (WKWebView ✔ macOS 12+, WebView2 ✔, WebKitGTK ✖/partial → MPRIS integration TODO) | 🟡 app builds; playback in the native webview not yet exercised |
| iOS / Android | `ExpoAudioEngine` (expo-audio 58) | `shouldPlayInBackground`, `UIBackgroundModes: audio`, Android foreground service via config plugin, `setActiveForLockScreen` | 🟡 type-checks, config validated by `expo export`; **not run on a device/simulator** |

## Findings that drove the design (from expo-audio docs/types, SDK 58)
- Expo Audio is *not* uniform: on web it is an HTMLAudioElement wrapper with no Media Session integration, so we use our own `HtmlAudioEngine` on web/desktop to get media keys and now-playing.
- Android needs `setActiveForLockScreen(true, …)` for sustained background playback; otherwise the OS stops audio after ~3 minutes. The engine calls it on every load.
- expo-audio's lock-screen controls cover play/pause/seek. **Next/previous from the lock screen are not exposed by expo-audio**, so they work in-app/Media Session only. Flutter had full notification transport + Android Auto browse tree via `audio_service`; matching that requires a native module (e.g. react-native-track-player) — tracked as the main audio risk (see PROGRESS.md).
- Interruptions: `interruptionMode: "doNotMix"` set; behaviour on phone calls/other apps unverified.
- Gapless playback: not provided (one player, `replace(source)` per track). Flutter's just_audio queue was also per-track here, so parity holds, but there is a short gap between tracks.
- Autoplay policy: browsers may reject `play()` (NotAllowedError); engine downgrades to paused instead of surfacing an error.
