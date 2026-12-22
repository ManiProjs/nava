package expo.modules.navacar

import androidx.core.os.bundleOf
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class NavaCarModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("NavaCar")
    Events("onSelect", "onCommand")

    OnCreate {
      CarStore.onSelect = { sectionId, index -> sendEvent("onSelect", bundleOf("sectionId" to sectionId, "index" to index)) }
      CarStore.onCommand = { command, positionMs ->
        sendEvent("onCommand", if (positionMs == null) bundleOf("command" to command) else bundleOf("command" to command, "positionMs" to positionMs.toDouble()))
      }
    }
    OnDestroy {
      CarStore.onSelect = null
      CarStore.onCommand = null
    }

    AsyncFunction("publish") { sections: List<Any?> ->
      CarStore.sections = CarStore.parseSections(sections)
    }

    AsyncFunction("setPlayback") { state: Map<String, Any?>? ->
      CarStore.playback = CarStore.parsePlayback(state)
    }
  }
}
