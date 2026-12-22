import { useMemo } from "react";
import { NavaApp } from "@nava/app";
import { HtmlAudioEngine } from "@nava/player";
import { browserStorage, desktopStorage, isTauri, tauriFetch } from "../src/tauri";
import { createBrowserOfflineFiles } from "../src/offline-files";
import { createLocalMusic } from "../src/local-music";
import { createDesktopLocalMusic } from "../src/desktop-local-music";

export default function Index() {
  const desktop = isTauri();
  const engine = useMemo(() => new HtmlAudioEngine(), []);
  const storage = useMemo(() => (desktop ? desktopStorage() : browserStorage()), [desktop]);
  const services = useMemo(() => ({
    offlineFiles: createBrowserOfflineFiles(desktop ? tauriFetch : undefined),
    localMusic: desktop ? createDesktopLocalMusic() : createLocalMusic(),
    deviceName: deviceName(desktop),
    cast: castFrom(engine),
  }), [desktop, engine]);
  return <NavaApp services={services} engine={engine} storage={storage} platform={desktop ? "desktop" : "web"} fetch={desktop ? tauriFetch : undefined} />;
}

function castFrom(engine: HtmlAudioEngine) {
  const pick = engine.castPicker();
  return pick ? { pick: () => void pick() } : undefined;
}

function deviceName(desktop: boolean): string {
  const p = typeof navigator === "undefined" ? "" : navigator.platform || navigator.userAgent;
  const os = /Mac/i.test(p) ? "Mac" : /Win/i.test(p) ? "Windows PC" : /Linux|X11/i.test(p) ? "Linux PC" : "Device";
  return desktop ? os : `${os} browser`;
}
