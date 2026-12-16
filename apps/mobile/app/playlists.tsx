import { TabScreen } from "@nava/app";
import { TabSurface } from "../src/TabSurface";

export default function Screen() {
  return <TabSurface><TabScreen route="playlists" /></TabSurface>;
}
