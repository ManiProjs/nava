# Nava (next)

## What's new

- **Search finds artists and albums**, not just songs.
- **Now playing backdrop**: the cover's colors drift slowly behind the player. Off with "Reduce animations".
- **Lyrics from your Navidrome server** come first (tags or `.lrc` files); LRCLIB fills in when the server has none.
- **Several accounts**: Settings lists every server you have signed in to, with one-tap switching and "Add account".
- **Cast and AirPlay**: a device button in the player. AirPlay on iOS; Chromecast and AirPlay on web and desktop where the browser supports them.
- **Android Auto** is back: browse Favorites, Recently played and playlists, with play, pause, skip and seek.
- **Play next / Add to queue** for a whole album or playlist, and a **Rediscover** smart playlist of songs you once played a lot.

## Known limits

- Chromecast from the Android app is not included yet.
- Android Auto needs the app to have been opened once since the phone started, and sideloaded builds need Android Auto's developer mode.

---

# Nava v1.0.0

Nava has been rebuilt with Expo for iOS and Android and Tauri for Windows, macOS and Linux.

## What's new

- **A new design** built around recommendations, with a Flow tab.
- **Sleep timer** in the full player: 15, 30, 45 or 60 minutes, or the end of the song.
- **CarPlay** support in the source (Favorites, Recently played, playlists). It is not enabled in the downloads, because Apple has to approve it first.

## Changed since v0.2.0

- **Android Auto is not available** in this version.
- **Next and previous are missing from the phone lock screen**; play, pause and seek work there.
- The app identifiers changed, so v1.0.0 installs alongside v0.2.0 instead of updating it. Sign in again after installing.

## Downloads

- The iOS `.ipa` is **unsigned**: sign it with your own Apple ID (for example with AltStore or Sideloadly) to install it.
- The desktop builds are not code-signed, so macOS and Windows will warn on first launch.

---

# Nava v0.2.0

This release brings Nava to the car, adds synchronized lyrics and smart playlists, and improves playback personalization and loudness handling.

## What's new

- **Android Auto** — browse your music library, favorites, recent tracks and playlists from a compatible car display, with playback controls and metadata.
- **Synchronized lyrics** — fetch timed lyrics from LRCLIB and follow along with the currently playing track. Plain-text lyrics are supported when timed lyrics are unavailable.
- **Smart playlists** — automatically generated collections for Recently played, Most played, Never played, Forgotten favorites and Short & sweet.
- **ReplayGain normalization** — use track or album gain metadata from Navidrome and supported local audio tags. Choose a preamp level, and use peak metadata to help avoid clipping. Tracks without ReplayGain tags play normally.

## Improvements

- **Flow** — more consistent artist variety, session-aware queue generation, track exclusions and the ability to resume a Flow session.
- **Player experience** — clearer tactile playback controls, plus lyrics and Up Next panels that switch in the same player area.
- **App identity** — platform application identifiers now use `com.maniarasteh.nava`.
- **Playback integration** — more complete media metadata and controls for Android's media experience.

## Upgrade notes

- Android treats the new application ID as a different app from earlier builds using `com.example.nava`. The previous installation may remain separately installed; transfer or back up any local-only data before removing it.
- ReplayGain only changes tracks that include usable gain metadata. It does not analyze audio or create ReplayGain tags.

---
