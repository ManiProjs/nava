# Flutter app audit (source of truth for the migration)

Audited at commit `61c77ae` on branch `queue-handoff`. Flutter code (`lib/`, ~13.7k lines Dart) stays untouched.

## Architecture
Single Flutter app; `lib/main.dart` declares one `part`-split library (`lib/src/*.dart`) with a giant `_HomeScreenState`. State is `ValueNotifier` + `SharedPreferences` (JSON blobs under `nava.*` keys, see `packages/shared/src/storage.ts` — same key names). No DB.

| Concern | Flutter source | Notes |
|---|---|---|
| Navidrome/Subsonic client | `lib/navidrome_client.dart` | token auth md5(pw+salt), API 1.16.1, `c=Nava`; ping, search3, getAlbumList2/getAlbum paging (8 concurrent), playlists CRUD, starred2/star/unstar, scrobble, stream, download, getCoverArt |
| Recommendations | `recommendTracks`, `buildFlowQueue` (same file) | explainable on-device scoring; Flow = softmax sampling with artist/album spacing |
| Flow (taste radio) | `lib/src/flow_logic.dart`, `flow_ui.dart` | session persisted; feedback (more/less/never track/artist); hidden/protected tracks; taste profile |
| Playback | `lib/src/playback.dart`, `lib/nava_audio_handler.dart`, just_audio + audio_service | mobile only gets audio_service (notification, lock screen, Android Auto browse tree) |
| Offline | `lib/offline_store.dart` | queued downloads, progress, cancel, remove, per-playlist/favorites download |
| Sync | `lib/server_sync.dart` | 3-way merge of playlists (by name) and favorites against server snapshot |
| Scrobble | `lib/scrobbler.dart` | Last.fm rule (>30s, half or 4min); durable retry queue (500) |
| Lyrics | `lib/lyrics_service.dart`, `src/lyrics.dart` | LRCLIB, synced LRC highlighting |
| Local music | `main.dart`, `settings.dart` | folder scan, embedded tags (ReplayGain, art), Android SAF channel |
| UI | `lib/src/*` | tabs: Home, Search, Library, Playlists, Favorites, Stats; settings; mini player; full player (+queue "Up Next", lyrics, visualizer); Flow screen |
| Desktop | `integrations.dart` | keyboard shortcuts + media keys, macOS traffic-light inset |
| Credentials | platform channel `app.nava/secure_credentials` | Keychain/Keystore |

## Design system (extracted verbatim → `packages/design-system/src/tokens.ts`)
**Colors** (`C` in `lib/main.dart`): three themes `dark | amoled | light`.

| token | dark | amoled | light |
|---|---|---|---|
| bg | #100F0D | #000000 | #F6F6F3 |
| surface | #1B1916 | #090909 | #FFFFFF |
| surface2 | #24211D | #141414 | #EBEBE6 |
| border | #302D28 | #242424 | #D8D8D0 |
| text | #F5F3EC | = dark | #171713 |
| muted | #A29D91 | = dark | #68685F |
| lime (accent) | #D6FF39 | = dark | #426600 |
| onLime (`C.black`) | bg | bg | #FFFFFF |
| danger | #FF8585 | = dark | #B42318 |
Overlays: `#99000000`, `#55000000`, `#4D000000`. Misc artwork placeholder tints: #3D3329 #3B4430 #35333E #303C3A.

**Typography**: Syne Bold (display/brand, 29 uses), DM Sans Regular/Medium/Bold. Sizes by frequency: 10 (66), 12 (45), 11 (30), 13 (17), 22, 35, 20, 14, 42, 23, 21, 30, 18, 15, 38. Brand wordmark "nava" Syne 23, letterSpacing -1. Material 3 base.
**Radii**: 12 (19x), 9, 10, 20, 8, 16, 4, 3, 18, 11 (button), 14, 13. Buttons: radius 11, padding 17×14 (filled) / 15×13 (outlined), DMSansBold 12. Inputs: filled bg, radius 12, 1px border → lime on focus, padding 13×14, hint DMSans 13.
**Motion**: easeOutCubic dominant; durations 60/70/150/160/170/250/300/320/500/700 ms. A "reduce motion" setting exists (`nava.reduce-motion`).
**Layout**: desktop sidebar 252px; top bar 54 (desktop) / 64 (mobile); content max 1280; player/flow column max 720; player two-column > 680; library grid 2→3 cols at ≥900; brand mark = 28px lime rounded square (r=9) with three vertical bars (12/15/9 tall, 2px gaps).
**Icons**: ~70 Material icons (`Icons.*`). Plan: map to `@expo/vector-icons` MaterialIcons (same glyph names) so icons stay identical.
**Interactions**: lime hover 8% / splash 18% overlays; pill (r=20) chips with surface2 fill + border.

## Desktop keyboard map (from `integrations.dart`)
Media keys (play/pause/next/prev), Space play/pause, ←/→ seek, Esc back/close, ⌘/Ctrl+, settings, ⌘/Ctrl+F or `/` search, `?` shortcuts help, L lyrics, S shuffle, R repeat.

## Known Flutter-side limitation worth noting
Credentials are only stored securely on platforms implementing the `app.nava/secure_credentials` channel.
