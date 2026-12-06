import { addImmersiveLayout, definePluginContext, removeImmersiveLayout } from "@ciderapp/pluginkit";
import { defineCustomElement } from "vue";
import LyricsSourcesLayout from "./components/LyricsSourcesLayout.vue";
import PluginSettings from "./components/PluginSettings.vue";
import pluginConfig from "./plugin.config.ts";
import { lyricsController } from "./stores/lyrics-store.ts";
import { bindPluginSettings, DEFAULT_SETTINGS, type PluginSettings as SettingsModel } from "./stores/settings.ts";

export const CustomElements = {
  settings: defineCustomElement(PluginSettings, { shadowRoot: false }),
  "immersive-layout": defineCustomElement(LyricsSourcesLayout, { shadowRoot: false }),
};

const immersiveLayout = {
  name: "lrc.red & LRCLIB",
  identifier: `${pluginConfig.identifier}.immersive`,
  component: "",
  type: "normal" as const,
};

let initialized = false;

const context = definePluginContext({
  ...pluginConfig,
  CustomElements,
  setup() {
    if (initialized) return;
    initialized = true;

    for (const [name, ctor] of Object.entries(CustomElements)) {
      const tag = context.customElementName(name);
      if (!customElements.get(tag)) {
        customElements.define(tag, ctor);
      }
    }

    immersiveLayout.component = context.customElementName("immersive-layout");
    addImmersiveLayout(immersiveLayout);
    lyricsController.start();

    window.addEventListener(
      "beforeunload",
      () => {
        lyricsController.stop();
        removeImmersiveLayout(immersiveLayout);
      },
      { once: true },
    );
  },
});

const configRef = context.setupConfig<SettingsModel>({ ...DEFAULT_SETTINGS });
bindPluginSettings(configRef, () => {
  (context as unknown as { saveConfig?: () => void }).saveConfig?.();
});
context.plugin.SettingsElement = context.customElementName("settings");

export const { setupConfig, customElementName, goToPage, useCPlugin } = context;
export default context.plugin;
