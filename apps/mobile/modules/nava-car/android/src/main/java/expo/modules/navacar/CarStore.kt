package expo.modules.navacar

/** What JavaScript last published, shared between the module (talks to JavaScript) and the service (talks to the car). */
object CarStore {
  data class Item(val title: String, val subtitle: String)
  data class Section(val id: String, val title: String, val items: List<Item>)
  data class Playback(val title: String, val artist: String, val album: String, val durationMs: Long, val positionMs: Long, val playing: Boolean)

  @Volatile var sections: List<Section> = emptyList()
    set(value) { field = value; onSections?.invoke() }
  @Volatile var playback: Playback? = null
    set(value) { field = value; onPlayback?.invoke() }

  // The car side listens to these...
  @Volatile var onSections: (() -> Unit)? = null
  @Volatile var onPlayback: (() -> Unit)? = null
  // ...and the JavaScript side to these.
  @Volatile var onSelect: ((String, Int) -> Unit)? = null
  @Volatile var onCommand: ((String, Long?) -> Unit)? = null

  /** Parses what JavaScript sends: `[{ id, title, items: [{ title, subtitle }] }]`. */
  fun parseSections(raw: List<Any?>): List<Section> = raw.mapNotNull { s ->
    val m = s as? Map<*, *> ?: return@mapNotNull null
    val id = m["id"] as? String ?: return@mapNotNull null
    val items = (m["items"] as? List<*>).orEmpty().mapNotNull { i ->
      val im = i as? Map<*, *> ?: return@mapNotNull null
      Item(im["title"] as? String ?: "", im["subtitle"] as? String ?: "")
    }
    Section(id, m["title"] as? String ?: id, items)
  }

  fun parsePlayback(m: Map<*, *>?): Playback? {
    if (m == null) return null
    fun num(k: String) = (m[k] as? Number)?.toLong() ?: 0L
    return Playback(m["title"] as? String ?: "", m["artist"] as? String ?: "", m["album"] as? String ?: "", num("durationMs"), num("positionMs"), m["playing"] as? Boolean ?: false)
  }
}
