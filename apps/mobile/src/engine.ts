import type { AudioEngine } from "@nava/player";
import { ExpoAudioEngine } from "./expo-engine";
export const createEngine = (): AudioEngine => new ExpoAudioEngine();
