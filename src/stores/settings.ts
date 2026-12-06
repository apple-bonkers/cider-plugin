import { ref, type Ref } from "vue";
import type { SourcePriority } from "../lyrics/index.ts";

export interface PluginSettings {
  sourcePriority: SourcePriority;
  preferWordSync: boolean;
  fontSizePx: number;
  showBackgroundVocals: boolean;
  showSourceBadge: boolean;
  autoScroll: boolean;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  sourcePriority: "lrc.red-first",
  preferWordSync: true,
  fontSizePx: 28,
  showBackgroundVocals: true,
  showSourceBadge: true,
  autoScroll: true,
};

let settingsRef: Ref<PluginSettings> = ref({ ...DEFAULT_SETTINGS });
let persistFn: (() => void) | null = null;

export function bindPluginSettings(configRef: Ref<PluginSettings>, saveFn?: () => void): void {
  settingsRef = configRef;
  persistFn = saveFn ?? null;
}

export function usePluginSettings(): Ref<PluginSettings> {
  return settingsRef;
}

export function savePluginSettings(): void {
  persistFn?.();
}
