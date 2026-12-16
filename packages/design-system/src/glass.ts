import { Platform } from "react-native";

/** iOS 26 and later draw the tab bar, its accessory and buttons in Liquid Glass. */
export const liquidGlass = Platform.OS === "ios" && Number.parseInt(String(Platform.Version), 10) >= 26;
