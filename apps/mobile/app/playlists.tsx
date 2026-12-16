import { TabScreen } from "@nava/app";
import { liquidGlass } from "@nava/design-system";
import { TabSurface } from "../src/TabSurface";

export default function Screen() {
  return <TabSurface><TabScreen miniPlayer={!liquidGlass} route="playlists" /></TabSurface>;
}
