import { Slot } from "expo-router";
import { useFonts } from "expo-font";
import { View } from "react-native";
import { fontSources } from "../src/fonts";

export default function Root() {
  const [loaded, error] = useFonts(fontSources);
  if (!loaded && !error) return <View style={{ flex: 1, backgroundColor: "#100F0D" }} />;
  return <Slot />;
}
