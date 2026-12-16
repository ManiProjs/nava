# Feature parity checklist
Legend: ✅ implemented **and automatically tested** · 🌐 verified end-to-end in a real browser against a mock Navidrome · 🟡 implemented, bundles/type-checks, **not run on a device/OS or real server** · ❌ not possible with the chosen stack (see notes)

## Shared logic (`packages/*`)
| Feature | Status | Where / evidence |
|---|---|---|
| Subsonic client (auth, ping, search3, library paging, playlists, stars, scrobble, stream/download/cover URLs, `get/savePlayQueue`) | ✅ | `@nava/api` unit tests |
| Lyrics (LRC parse, active line, LRCLIB fetch) | ✅ parse · 🟡 network fetch | `@nava/api` |
| ReplayGain (track/album, pre-amp, peak limit) | ✅ | `@nava/shared`, `@nava/player` |
| Recommendations + Flow batch generation | ✅ | `@nava/recommendations` |
| Flow session (start/resume/end, top-up, taste feedback, never-track/artist, protected, swap, hidden, persistence) | ✅ 🌐 | `@nava/state/flow.ts`, `flow.test.ts`, e2e |
| Scrobble tracker + durable retry queue | ✅ | `@nava/core` |
| Favorites/playlist 3-way server sync | ✅ | `@nava/core` |
| Queue (shuffle, repeat, next/prev, play next, enqueue, move, remove, clear upcoming) | ✅ | `@nava/player` |
| Player controller (auto-advance toggle, repeat-one, restart-after-3 s, error skipping, restore paused, ReplayGain, async source resolution) | ✅ | `@nava/player` |
| SQLite schema + repositories | ✅ (bun:sqlite) · 🟡 expo-sqlite adapter | `@nava/database` |
| Offline downloads (queue, concurrency 2, progress, cancel, remove, remove-all, storage size, offline-first playback + artwork) | ✅ 🌐 (browser Cache API) · 🟡 mobile file adapter | `@nava/core/offline.ts`, e2e |
| Offline mode (server unreachable + downloads ⇒ library = downloads + local) | ✅ | `store2.test.ts` |
| Local music folders (recursive scan, incremental rescan, tags: title/artist/album/genre/track/ReplayGain, FLAC/MP3/Opus/M4A) | ✅ | `@nava/core/local.ts` + ffmpeg fixtures |
| Queue handoff across devices (device identity in `c`, save rules, debounce/throttle, banner decision, accept/dismiss, same-device resume) | ✅ 🌐 | `@nava/core/handoff.ts`, `@nava/state/queue-sync.ts`, e2e |
| Zustand app store (sign-in, hydrate, offline detection, favorites, playlists rename/duplicate/add, history, scrobbling, sync, playback prefs, device name, local sources) | ✅ | `@nava/state` (25 tests) |

## UI (`packages/app`) — one React Native codebase for mobile, web and desktop
| Feature | Status |
|---|---|
| Sign-in (+ “use music on this device” without a server) | 🌐 sign-in · 🟡 local-only path |
| Home: recommendations, recently played, Flow card (start/resume/end, familiarity & variety) | 🌐 |
| Search (server, falls back to cached/offline/local library) | 🌐 |
| Library: albums/artists/tracks, server ⇄ this-device switch, album download | 🌐 browse · 🟡 download album |
| Playlists: create, open, play, shuffle, add tracks picker, rename, duplicate, delete, remove track, download | 🌐 |
| Favorites: list, play, shuffle | 🌐 |
| Stats | 🌐 (rendered) |
| Mini player + full player (seek, shuffle, repeat, speed, lyrics, queue panel) | 🌐 |
| Queue editing (move, remove, clear upcoming, save as playlist) | 🌐 save/clear logic via unit tests · 🟡 move buttons |
| Per-track menu (play next, enqueue, add to playlist, download/remove, more/less like this, love, never in Flow, artist feedback) | 🌐 |
| Flow controls in player (more/less, skip, never track/artist, end) | 🌐 |
| Settings: theme (dark/AMOLED/light), reduce motion, Navidrome account, playback (auto-advance, speed, ReplayGain), Flow taste, downloads, local folders, scrobbling & sync, device name, shortcuts | 🌐 theme, downloads · 🟡 rest |
| Handoff banner (“Continue from <device>”) | 🌐 |
| Offline banner | 🟡 |
| Keyboard shortcuts (Space, ←/→, S, R, L, ⌘/Ctrl+F, /, ⌘/Ctrl+,, Esc, media keys) | 🟡 (Space/arrows/theme exercised; L untested) |
| Responsive layout: sidebar ≥ 900 px, bottom tabs on phones | 🌐 both widths (earlier build) |

## Platform integration
| Feature | Web | macOS/Win/Linux (Tauri) | iOS / Android |
|---|---|---|---|
| Playback engine | 🌐 HTMLAudioElement | 🟡 same engine in webview | 🟡 `expo-audio` (bundles; **not run**) |
| Media keys / OS now-playing | 🟡 Media Session | 🟡 Media Session in webview | 🟡 lock-screen via `setActiveForLockScreen` |
| Lock-screen **next/previous** | n/a | n/a | ❌ not exposed by `expo-audio` |
| CarPlay | n/a | n/a | 🟡 iOS, opt-in; needs Apple's entitlement; not yet tried in a car or simulator |
| Android Auto browse tree | n/a | n/a | ❌ not implemented |
| Credentials | IndexedDB (no keychain in browsers) | 🟡 OS keychain (Rust `keyring`) | 🟡 SecureStore |
| Offline file store | 🌐 Cache API | 🟡 Cache API | 🟡 `expo-file-system/legacy` resumable downloads |
| Local folders | 🟡 File System Access API / `<input webkitdirectory>` | 🟡 Rust walk and asset playback run; native folder dialog not exercised | 🟡 `Directory.pickDirectoryAsync` |
| Verified build artifact | ✅ `expo export` | ✅ macOS debug `.app`, driven end to end (sign-in, keychain, http streaming and artwork, local folder playback, relaunch) | ✅ Hermes bundles export; no device/emulator run by me |
| Visualizer | ⬜ not ported (setting exists in Flutter; low value, no audio-analysis API in expo-audio) |
