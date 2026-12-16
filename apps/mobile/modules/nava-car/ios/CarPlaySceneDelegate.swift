import CarPlay

/**
 * The CarPlay screen: a list of lists, then songs. Now Playing is the system template, fed by the same
 * now-playing info and next/previous commands as the lock screen.
 */
@objc(NavaCarPlaySceneDelegate)
public class CarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate {
  private var controller: CPInterfaceController?
  private let root = CPListTemplate(title: "Nava", sections: [])

  public func templateApplicationScene(_ scene: CPTemplateApplicationScene, didConnect interfaceController: CPInterfaceController) {
    controller = interfaceController
    root.emptyViewSubtitleVariants = ["Open Nava on your phone to load your music"]
    render()
    CarStore.shared.onChange = { [weak self] in self?.render() }
    interfaceController.setRootTemplate(root, animated: false, completion: nil)
  }

  public func templateApplicationScene(_ scene: CPTemplateApplicationScene, didDisconnectInterfaceController interfaceController: CPInterfaceController) {
    controller = nil
    CarStore.shared.onChange = nil
  }

  private func render() {
    let items = CarStore.shared.sections.map { section -> CPListItem in
      let item = CPListItem(text: section.title, detailText: "\(section.items.count) songs")
      item.accessoryType = .disclosureIndicator
      item.handler = { [weak self] _, done in
        self?.open(section)
        done()
      }
      return item
    }
    root.updateSections([CPListSection(items: items)])
  }

  private func open(_ section: CarSection) {
    let songs = section.items.prefix(Int(CPListTemplate.maximumItemCount)).enumerated().map { index, song -> CPListItem in
      let item = CPListItem(text: song.title, detailText: song.subtitle)
      item.handler = { [weak self] _, done in
        CarStore.shared.onSelect?(section.id, index)
        self?.showNowPlaying()
        done()
      }
      return item
    }
    controller?.pushTemplate(CPListTemplate(title: section.title, sections: [CPListSection(items: songs)]), animated: true, completion: nil)
  }

  private func showNowPlaying() {
    let playing = CPNowPlayingTemplate.shared
    if controller?.topTemplate !== playing {
      controller?.pushTemplate(playing, animated: true, completion: nil)
    }
  }
}
