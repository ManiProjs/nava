import { requireOptionalNativeModule } from "expo";
import type { CarBridge } from "@nava/app";

interface NavaCar {
  publish(sections: unknown): void;
  addListener(event: "onSelect", listener: (e: { sectionId: string; index: number }) => void): { remove(): void };
}

/** CarPlay only for now, and only in a native build: elsewhere the module is absent and the feature is off. */
export function createCar(): CarBridge | undefined {
  const native = requireOptionalNativeModule<NavaCar>("NavaCar");
  return native ? {
    publish: (sections) => native.publish(sections),
    onSelect: (f) => { const sub = native.addListener("onSelect", (e) => f(e.sectionId, e.index)); return () => sub.remove(); },
  } : undefined;
}
