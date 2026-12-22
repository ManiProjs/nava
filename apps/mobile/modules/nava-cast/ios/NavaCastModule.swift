import ExpoModulesCore
import AVKit

/// The system's own AirPlay button. Tapping it opens the route picker; the audio session expo-audio already
/// holds is what gets routed, so playback needs no other change.
final class RoutePickerView: ExpoView {
  let picker = AVRoutePickerView()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    picker.prioritizesVideoDevices = false
    picker.backgroundColor = .clear
    addSubview(picker)
  }

  override func layoutSubviews() {
    picker.frame = bounds
  }
}

public class NavaCastModule: Module {
  public func definition() -> ModuleDefinition {
    Name("NavaCast")

    View(RoutePickerView.self) {
      Prop("tint") { (view: RoutePickerView, color: UIColor) in
        view.picker.tintColor = color
        view.picker.activeTintColor = color
      }
    }
  }
}
