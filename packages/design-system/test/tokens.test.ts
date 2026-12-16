import { expect, test } from "bun:test";
import { palettes, withAlpha, layout } from "../src/tokens";

test("palettes match the Flutter C class exactly", () => {
  expect(palettes.dark).toMatchObject({ bg: "#100F0D", surface: "#1B1916", surface2: "#24211D", border: "#302D28", lime: "#D6FF39" });
  expect(palettes.amoled).toMatchObject({ bg: "#000000", surface: "#090909", surface2: "#141414", border: "#242424" });
  expect(palettes.light).toMatchObject({ bg: "#F6F6F3", lime: "#426600", danger: "#B42318", onLime: "#FFFFFF" });
});
test("alpha helper", () => { expect(withAlpha("#D6FF39", 0.08)).toBe("#D6FF3914"); expect(layout.desktopSidebarWidth).toBe(252); });
