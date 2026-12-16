# Nava redesign: the running order

Status: the user delegated the choices ("make it exactly you like"), 2026-12-16.

## Intent
Nava should feel unlike other Navidrome players and carry no filler. It already has what they mostly lack:
Flow, an on-device listening history and queue handoff. The app opens ready to play, not on a shop window of covers.

## Approaches considered
1. Flow first: home is the listening station. Most distinctive, most work. **Chosen**, styled like 2.
2. Record catalogue: same structure, restyled. Low risk, difference mostly cosmetic.
3. Listening diary: home is history. Personal, but empty for new users.

## Home
- Stage: cover, title, artist, play, favorite; familiarity and variety sliders beside it.
- Running order: what comes next, each with the clock time it will start and one fact from local history
  ("Favorite", "Never played", "Not heard since October"). The signature element; nothing else competes with it.
  The fact column is hidden when every row would say the same thing.
- One row of recently played covers.
- Removed: greeting, Flow card, Flow welcome page, most-played shelf, stat tiles, artist chips, discovery shelves, favorites list.

## Everywhere
Plain rows instead of boxes; sentence case; no slogans or explanatory subtitles; no gradient wash; lime only for
"playing now" and the main action. Palette, Syne/DM Sans, Nava icons and native mobile controls stay.

## Motion
Press scale, mini player entrance, track-change crossfade, favorite pop, short tab fade. Nothing loops.
Off when either Nava's or the system's reduced-motion setting is on.

## Non-goals
No new data sent anywhere, no changes to sync, storage or playback behaviour, no new dependencies.

## Revision (same day, after first use)

These replace the Home section above.

- Home is about recommendations, not what is playing: steerable picks with the reason for each, then albums
  from artists you play, songs not heard in a month, and albums never opened. Picks hold still until you steer,
  ask for new ones, or the library changes. Now playing stays in the mini player.
- Library also holds your playlists, liked songs and recently played, above albums and artists.
- Search keeps the last 12 searches on the device, removable one by one or all at once.
- Now Playing sizes its cover and type from the space it has.
- Flow has its own tab in the navigation bar. Home has no Flow controls; it adds rows by time of day, artist, genre, neglected favorites and unheard artists.
- Artist and album pages redesigned: round artist portraits from Navidrome (getArtists, one request), albums listed by disc and track number.
