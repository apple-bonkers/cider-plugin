<script setup lang="ts">
import { savePluginSettings, usePluginSettings } from "../stores/settings.ts";

const settings = usePluginSettings();

function onUpdate(): void {
  savePluginSettings();
}
</script>

<template>
  <div class="cls-settings">
    <h3>Lyrics Sources (lrc.red &amp; LRCLIB)</h3>

    <label class="cls-field">
      <span>Source priority</span>
      <select v-model="settings.sourcePriority" @change="onUpdate">
        <option value="lrc.red-first">lrc.red first, fallback to LRCLIB</option>
        <option value="lrclib-first">LRCLIB first, fallback to lrc.red</option>
        <option value="lrc.red-only">lrc.red only</option>
        <option value="lrclib-only">LRCLIB only</option>
      </select>
    </label>

    <label class="cls-field">
      <span>Lyric font size ({{ settings.fontSizePx }}px)</span>
      <input
        v-model.number="settings.fontSizePx"
        type="range"
        min="18"
        max="44"
        step="1"
        @change="onUpdate"
      />
    </label>

    <label class="cls-toggle">
      <input v-model="settings.preferWordSync" type="checkbox" @change="onUpdate" />
      <span>Prefer word-by-word TTML sync on lrc.red</span>
    </label>

    <label class="cls-toggle">
      <input v-model="settings.showBackgroundVocals" type="checkbox" @change="onUpdate" />
      <span>Show background vocals</span>
    </label>

    <label class="cls-toggle">
      <input v-model="settings.autoScroll" type="checkbox" @change="onUpdate" />
      <span>Auto-scroll to active lyric line</span>
    </label>

    <label class="cls-toggle">
      <input v-model="settings.showSourceBadge" type="checkbox" @change="onUpdate" />
      <span>Show source attribution badge</span>
    </label>

    <p class="cls-credits">
      Powered by
      <a href="https://lrc.red" target="_blank" rel="noopener noreferrer">lrc.red</a>
      and
      <a href="https://lrclib.net" target="_blank" rel="noopener noreferrer">LRCLIB</a>.
    </p>
  </div>
</template>

<style scoped>
.cls-settings {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  max-width: 480px;
}

.cls-settings h3 {
  margin: 0 0 4px;
  font-size: 18px;
}

.cls-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 14px;
}

.cls-field select {
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.08);
  color: inherit;
}

.cls-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  cursor: pointer;
}

.cls-credits {
  margin: 6px 0 0;
  font-size: 12px;
  opacity: 0.75;
}

.cls-credits a {
  color: #ff6b74;
}
</style>
