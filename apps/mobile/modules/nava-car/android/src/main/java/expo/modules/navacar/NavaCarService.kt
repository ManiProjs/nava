package expo.modules.navacar

import android.os.Bundle
import android.support.v4.media.MediaBrowserCompat
import android.support.v4.media.MediaDescriptionCompat
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.media.MediaBrowserServiceCompat

/**
 * What Android Auto sees of Nava: a browsable list of the same sections CarPlay shows, and a player that mirrors
 * the one on the phone. Songs are not played here. A tap or a button goes to JavaScript, which plays through
 * the same player as everything else, and the state it reports back is what the car displays.
 */
class NavaCarService : MediaBrowserServiceCompat() {
  private lateinit var session: MediaSessionCompat

  override fun onCreate() {
    super.onCreate()
    session = MediaSessionCompat(this, "NavaCar").apply {
      setCallback(object : MediaSessionCompat.Callback() {
        override fun onPlay() { CarStore.onCommand?.invoke("play", null) }
        override fun onPause() { CarStore.onCommand?.invoke("pause", null) }
        override fun onSkipToNext() { CarStore.onCommand?.invoke("next", null) }
        override fun onSkipToPrevious() { CarStore.onCommand?.invoke("previous", null) }
        override fun onSeekTo(pos: Long) { CarStore.onCommand?.invoke("seek", pos) }
        override fun onPlayFromMediaId(mediaId: String?, extras: Bundle?) {
          val at = mediaId?.lastIndexOf('|') ?: -1
          if (mediaId == null || at < 0) return
          val index = mediaId.substring(at + 1).toIntOrNull() ?: return
          CarStore.onSelect?.invoke(mediaId.substring(0, at), index)
        }
      })
      isActive = true
    }
    sessionToken = session.sessionToken
    CarStore.onSections = {
      notifyChildrenChanged(ROOT)
      CarStore.sections.forEach { notifyChildrenChanged(it.id) }
    }
    CarStore.onPlayback = { publishPlayback() }
    publishPlayback()
  }

  override fun onDestroy() {
    CarStore.onSections = null
    CarStore.onPlayback = null
    session.isActive = false
    session.release()
    super.onDestroy()
  }

  override fun onGetRoot(clientPackageName: String, clientUid: Int, rootHints: Bundle?) = BrowserRoot(ROOT, null)

  override fun onLoadChildren(parentId: String, result: Result<MutableList<MediaBrowserCompat.MediaItem>>) {
    val items = if (parentId == ROOT) {
      CarStore.sections.map { item(it.id, it.title, "${it.items.size} songs", MediaBrowserCompat.MediaItem.FLAG_BROWSABLE) }
    } else {
      CarStore.sections.firstOrNull { it.id == parentId }?.items.orEmpty().mapIndexed { i, s ->
        item("$parentId|$i", s.title, s.subtitle, MediaBrowserCompat.MediaItem.FLAG_PLAYABLE)
      }
    }
    result.sendResult(items.toMutableList())
  }

  private fun item(id: String, title: String, subtitle: String, flag: Int) = MediaBrowserCompat.MediaItem(
    MediaDescriptionCompat.Builder().setMediaId(id).setTitle(title).setSubtitle(subtitle).build(), flag,
  )

  private fun publishPlayback() {
    val p = CarStore.playback
    session.setMetadata(
      if (p == null) null else MediaMetadataCompat.Builder()
        .putString(MediaMetadataCompat.METADATA_KEY_TITLE, p.title)
        .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, p.artist)
        .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, p.album)
        .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, p.durationMs)
        .build(),
    )
    val actions = PlaybackStateCompat.ACTION_PLAY or PlaybackStateCompat.ACTION_PAUSE or PlaybackStateCompat.ACTION_PLAY_PAUSE or
      PlaybackStateCompat.ACTION_SKIP_TO_NEXT or PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS or PlaybackStateCompat.ACTION_SEEK_TO or
      PlaybackStateCompat.ACTION_PLAY_FROM_MEDIA_ID
    val state = when { p == null -> PlaybackStateCompat.STATE_NONE; p.playing -> PlaybackStateCompat.STATE_PLAYING; else -> PlaybackStateCompat.STATE_PAUSED }
    session.setPlaybackState(PlaybackStateCompat.Builder().setActions(actions).setState(state, p?.positionMs ?: 0L, if (p?.playing == true) 1f else 0f).build())
  }

  private companion object { const val ROOT = "nava-root" }
}
