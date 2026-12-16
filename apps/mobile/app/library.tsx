import { useIsFocused } from "expo-router";
import { TabScreen } from "@nava/app";
import { liquidGlass } from "@nava/design-system";
import { TabSurface } from "../src/TabSurface";

export default function Screen() {
  const focused = useIsFocused();
  return <TabSurface><TabScreen miniPlayer={!liquidGlass} route="library" focused={focused} /></TabSurface>;
}
