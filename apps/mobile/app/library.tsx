import { useIsFocused } from "expo-router";
import { TabScreen } from "@nava/app";
import { TabSurface } from "../src/TabSurface";

export default function Screen() {
  const focused = useIsFocused();
  return <TabSurface><TabScreen route="library" focused={focused} /></TabSurface>;
}
