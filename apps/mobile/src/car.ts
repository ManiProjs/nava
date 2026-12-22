import { requireOptionalNativeModule } from "expo";
import type { CarBridge, CarCommand, CarPlayback } from "@nava/app";
interface NavaCar {
  publish(sections: unknown): void;
  setPlayback?(s: CarPlayback | null): void;
  addListener(event: "onSelect", listener: (e: { sectionId: string; index: number }) => void): { remove(): void };
  addListener(event: "onCommand", listener: (e: { command: CarCommand; positionMs?: number }) => void): { remove(): void };
}
/** CarPlay (iOS) and Android Auto. Only in a native build: elsewhere the module is absent and the feature is off. */
export function createCar(): CarBridge | undefined {
  const native = requireOptionalNativeModule<NavaCar>("NavaCar");
  return native ? {
    publish: (sections) => native.publish(sections),
    onSelect: (f) => { const sub = native.addListener("onSelect", (e) => f(e.sectionId, e.index)); return () => sub.remove(); },
    // iOS has no such call: CarPlay takes the phone's own now-playing from the system.
    setPlayback: native.setPlayback ? (s) => native.setPlayback!(s) : undefined,
    onCommand: native.setPlayback ? (f) => { const sub = native.addListener("onCommand", (e) => f(e.command, e.positionMs)); return () => sub.remove(); } : undefined,
  } : undefined;
}
