import ExpoModulesCore

struct CarItem: Record {
  @Field var title: String = ""
  @Field var subtitle: String = ""
}

struct CarSection: Record {
  @Field var id: String = ""
  @Field var title: String = ""
  @Field var items: [CarItem] = []
}

/** What JavaScript last published, shared with the CarPlay scene. */
final class CarStore {
  static let shared = CarStore()
  var sections: [CarSection] = [] { didSet { onChange?() } }
  var onChange: (() -> Void)?
  var onSelect: ((String, Int) -> Void)?
}

public class NavaCarModule: Module {
  public func definition() -> ModuleDefinition {
    Name("NavaCar")
    Events("onSelect")

    OnCreate {
      CarStore.shared.onSelect = { [weak self] sectionId, index in
        self?.sendEvent("onSelect", ["sectionId": sectionId, "index": index])
      }
    }

    AsyncFunction("publish") { (sections: [CarSection]) in
      CarStore.shared.sections = sections
    }.runOnQueue(.main)
  }
}
