<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import type { LyricLine, LyricSourceId, LyricWord } from "../lyrics/types.ts";
import { activeLineIndex, lyricsController, lyricsState, visibleLines } from "../stores/lyrics-store.ts";
import { usePluginSettings } from "../stores/settings.ts";

const settings = usePluginSettings();
const scrollerRef = ref<HTMLElement | null>(null);
const userScrolled = ref(false);
const showSearchDrawer = ref(false);
const searchInput = ref("");

let scrollResetTimer: ReturnType<typeof setTimeout> | null = null;

const selectedMode = computed<"auto" | LyricSourceId>(() => lyricsState.activeSource ?? "auto");

function isWordActive(word: LyricWord): boolean {
  const t = lyricsState.currentTimeMs;
  return t >= word.startMs && t <= word.endMs;
}

function isWordSung(word: LyricWord): boolean {
  return lyricsState.currentTimeMs > word.endMs;
}

function onLineClick(line: LyricLine): void {
  if (lyricsState.document?.syncType === "plain") return;
  userScrolled.value = false;
  lyricsController.seekTo(line.startMs);
}

function onUserScroll(): void {
  userScrolled.value = true;
  if (scrollResetTimer) clearTimeout(scrollResetTimer);
  scrollResetTimer = setTimeout(() => {
    userScrolled.value = false;
  }, 6000);
}

function resumeAutoScroll(): void {
  userScrolled.value = false;
  scrollActiveLineIntoView();
}

function scrollActiveLineIntoView(): void {
  if (!settings.value.autoScroll || userScrolled.value) return;
  const idx = activeLineIndex.value;
  if (idx < 0 || !scrollerRef.value) return;
  const el = scrollerRef.value.querySelector(`[data-line-index="${idx}"]`) as HTMLElement | null;
  el?.scrollIntoView({ behavior: "smooth", block: "center" });
}

watch(activeLineIndex, async () => {
  await nextTick();
  scrollActiveLineIntoView();
});

watch(
  () => lyricsState.track,
  (track) => {
    userScrolled.value = false;
    if (track && showSearchDrawer.value) {
      searchInput.value = `${track.title} ${track.artist}`;
    }
  },
);

function openSearch(): void {
  showSearchDrawer.value = !showSearchDrawer.value;
  if (showSearchDrawer.value && lyricsState.track) {
    searchInput.value = `${lyricsState.track.title} ${lyricsState.track.artist}`;
    void lyricsController.manualSearch(searchInput.value);
  }
}

function submitSearch(): void {
  if (!searchInput.value.trim()) return;
  void lyricsController.manualSearch(searchInput.value);
}

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec)) return "";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
</script>

<template>
  <div class="cls-root">
    <aside class="cls-sidebar">
      <div class="cls-artwork-wrap">
        <img
          v-if="lyricsState.track?.artworkUrl"
          :src="lyricsState.track.artworkUrl"
          alt="Album artwork"
          class="cls-artwork"
        />
        <div v-else class="cls-artwork cls-artwork-placeholder">♪</div>
      </div>

      <div class="cls-meta" v-if="lyricsState.track">
        <h2 class="cls-title">{{ lyricsState.track.title }}</h2>
        <p class="cls-artist">{{ lyricsState.track.artist }}</p>
        <p class="cls-album" v-if="lyricsState.track.album">{{ lyricsState.track.album }}</p>
      </div>
      <div class="cls-meta" v-else>
        <h2 class="cls-title">Nothing Playing</h2>
        <p class="cls-artist">Play a track in Cider to load lyrics</p>
      </div>

      <div class="cls-controls">
        <div class="cls-source-pills" role="group" aria-label="Lyric source">
          <button
            type="button"
            class="cls-pill"
            :class="{ active: selectedMode === 'auto' }"
            @click="lyricsController.switchSource('auto')"
          >
            Auto
          </button>
          <button
            type="button"
            class="cls-pill"
            :class="{ active: lyricsState.activeSource === 'lrc.red' }"
            @click="lyricsController.switchSource('lrc.red')"
          >
            lrc.red
          </button>
          <button
            type="button"
            class="cls-pill"
            :class="{ active: lyricsState.activeSource === 'lrclib' }"
            @click="lyricsController.switchSource('lrclib')"
          >
            LRCLIB
          </button>
        </div>

        <div class="cls-actions">
          <button type="button" class="cls-btn" @click="openSearch">
            {{ showSearchDrawer ? "Close Search" : "Search / Rematch" }}
          </button>
          <button type="button" class="cls-btn" @click="lyricsController.refresh()">
            Refresh
          </button>
        </div>
      </div>

      <div
        v-if="settings.showSourceBadge && lyricsState.document"
        class="cls-attribution"
      >
        <span>Source:</span>
        <a
          :href="lyricsState.document.attributionUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="cls-attr-link"
        >
          {{ lyricsState.document.attributionLabel }}
        </a>
        <span class="cls-sync-tag">
          {{ lyricsState.document.syncType === "word" ? "Word-synced" : lyricsState.document.syncType === "line" ? "Line-synced" : "Plain" }}
        </span>
      </div>
    </aside>

    <section class="cls-stage">
      <div v-if="showSearchDrawer" class="cls-search-drawer">
        <form class="cls-search-form" @submit.prevent="submitSearch">
          <input
            v-model="searchInput"
            type="text"
            class="cls-search-input"
            placeholder="Search lrc.red and LRCLIB..."
          />
          <button type="submit" class="cls-btn cls-btn-primary" :disabled="lyricsState.searching">
            {{ lyricsState.searching ? "Searching..." : "Search" }}
          </button>
        </form>

        <p v-if="lyricsState.searchError" class="cls-status-msg">{{ lyricsState.searchError }}</p>
        <ul v-else-if="lyricsState.searchResults.length > 0" class="cls-search-results">
          <li
            v-for="item in lyricsState.searchResults"
            :key="`${item.source}-${item.id}`"
            class="cls-search-item"
            @click="lyricsController.applySearchResult(item); showSearchDrawer = false"
          >
            <div class="cls-search-item-main">
              <strong>{{ item.title }}</strong>
              <span>{{ item.artist }}<template v-if="item.album"> · {{ item.album }}</template></span>
            </div>
            <div class="cls-search-item-meta">
              <span class="cls-badge">{{ item.source }}</span>
              <span v-if="item.hasSynced" class="cls-badge cls-badge-synced">Synced</span>
              <span v-if="item.durationSec" class="cls-dur">{{ formatDuration(item.durationSec) }}</span>
            </div>
          </li>
        </ul>
        <p v-else-if="!lyricsState.searching" class="cls-status-msg">No search results yet.</p>
      </div>

      <div v-if="lyricsState.status === 'loading'" class="cls-center-state">
        Loading lyrics...
      </div>

      <div v-else-if="lyricsState.status === 'error'" class="cls-center-state">
        <p>{{ lyricsState.errorMessage || "Could not load lyrics." }}</p>
        <button type="button" class="cls-btn" @click="lyricsController.refresh()">Retry</button>
      </div>

      <div v-else-if="lyricsState.status === 'empty'" class="cls-center-state">
        <p>No lyrics found on lrc.red or LRCLIB for this track.</p>
        <button type="button" class="cls-btn" @click="openSearch">Search Manually</button>
      </div>

      <div v-else-if="lyricsState.status === 'idle'" class="cls-center-state">
        Start playing a song to view lyrics from lrc.red or LRCLIB.
      </div>

      <div
        v-else
        ref="scrollerRef"
        class="cls-scroller"
        :style="{ '--cls-font-size': `${settings.fontSizePx}px` }"
        @wheel.passive="onUserScroll"
        @touchmove.passive="onUserScroll"
      >
        <div
          v-for="(line, index) in visibleLines"
          :key="line.id"
          :data-line-index="index"
          class="cls-line"
          :class="{
            'is-active': index === activeLineIndex,
            'is-past': activeLineIndex >= 0 && index < activeLineIndex,
            'is-bg': line.isBackground,
            'is-plain': lyricsState.document?.syncType === 'plain',
          }"
          @click="onLineClick(line)"
        >
          <template v-if="line.words && line.words.length > 0">
            <span
              v-for="(word, wIdx) in line.words"
              :key="`${line.id}-w-${wIdx}`"
              class="cls-word"
              :class="{
                'is-word-active': index === activeLineIndex && isWordActive(word),
                'is-word-sung': index === activeLineIndex && isWordSung(word),
              }"
            >
              {{ word.text }}{{ word.tail ?? " " }}
            </span>
          </template>
          <template v-else>
            {{ line.text }}
          </template>
        </div>

        <div class="cls-footer-pad"></div>
      </div>

      <button
        v-if="userScrolled && lyricsState.document?.syncType !== 'plain'"
        type="button"
        class="cls-resume-btn"
        @click="resumeAutoScroll"
      >
        Resume auto-scroll
      </button>
    </section>
  </div>
</template>

<style scoped>
.cls-root {
  display: grid;
  grid-template-columns: minmax(260px, 340px) 1fr;
  gap: 32px;
  height: 100%;
  width: 100%;
  padding: 28px 36px;
  box-sizing: border-box;
  color: rgba(255, 255, 255, 0.92);
  font-family: inherit;
}

.cls-sidebar {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 18px;
  min-width: 0;
}

.cls-artwork-wrap {
  width: 100%;
  max-width: 280px;
  aspect-ratio: 1;
  border-radius: 18px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.08);
  box-shadow: 0 18px 42px rgba(0, 0, 0, 0.35);
}

.cls-artwork {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cls-artwork-placeholder {
  display: grid;
  place-items: center;
  font-size: 64px;
  color: rgba(255, 255, 255, 0.35);
}

.cls-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cls-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
}

.cls-artist {
  margin: 0;
  font-size: 15px;
  color: rgba(255, 255, 255, 0.72);
}

.cls-album {
  margin: 0;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.5);
}

.cls-controls {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cls-source-pills {
  display: inline-flex;
  gap: 6px;
  padding: 4px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.08);
  width: fit-content;
}

.cls-pill,
.cls-btn {
  border: 1px solid transparent;
  background: transparent;
  color: rgba(255, 255, 255, 0.78);
  border-radius: 9px;
  padding: 6px 12px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease, border-color 0.18s ease;
}

.cls-pill.active {
  background: rgba(227, 6, 19, 0.85);
  color: #fff;
}

.cls-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.cls-btn {
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.12);
}

.cls-btn:hover,
.cls-pill:hover {
  background: rgba(255, 255, 255, 0.18);
  color: #fff;
}

.cls-btn-primary {
  background: rgba(227, 6, 19, 0.85);
  border-color: transparent;
  color: #fff;
}

.cls-attribution {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
}

.cls-attr-link {
  color: #ff6b74;
  text-decoration: none;
  font-weight: 600;
}

.cls-attr-link:hover {
  text-decoration: underline;
}

.cls-sync-tag {
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  color: rgba(255, 255, 255, 0.78);
}

.cls-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
}

.cls-scroller {
  flex: 1;
  overflow-y: auto;
  padding: 25vh 12px 35vh 8px;
  scrollbar-width: none;
}

.cls-scroller::-webkit-scrollbar {
  display: none;
}

.cls-line {
  font-size: var(--cls-font-size, 28px);
  font-weight: 700;
  line-height: 1.38;
  margin-bottom: 18px;
  color: rgba(255, 255, 255, 0.42);
  cursor: pointer;
  transition: color 0.2s ease, transform 0.2s ease, opacity 0.2s ease;
  transform-origin: left center;
}

.cls-line:hover {
  color: rgba(255, 255, 255, 0.78);
}

.cls-line.is-active {
  color: #ffffff;
  transform: scale(1.02);
}

.cls-line.is-past {
  color: rgba(255, 255, 255, 0.32);
}

.cls-line.is-bg {
  font-size: calc(var(--cls-font-size, 28px) * 0.78);
  font-weight: 600;
  opacity: 0.8;
}

.cls-line.is-plain {
  color: rgba(255, 255, 255, 0.88);
  cursor: default;
}

.cls-word {
  color: rgba(255, 255, 255, 0.48);
  transition: color 0.1s linear;
}

.cls-line.is-active .cls-word.is-word-active,
.cls-line.is-active .cls-word.is-word-sung {
  color: #ffffff;
}

.cls-center-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  text-align: center;
  color: rgba(255, 255, 255, 0.7);
  font-size: 16px;
}

.cls-resume-btn {
  position: absolute;
  bottom: 20px;
  right: 20px;
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(20, 20, 24, 0.78);
  backdrop-filter: blur(12px);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.cls-search-drawer {
  background: rgba(18, 18, 22, 0.84);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  padding: 14px;
  margin-bottom: 14px;
  max-height: 45%;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cls-search-form {
  display: flex;
  gap: 8px;
}

.cls-search-input {
  flex: 1;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
  font-size: 14px;
}

.cls-search-results {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.cls-search-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 8px 10px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  cursor: pointer;
}

.cls-search-item:hover {
  background: rgba(255, 255, 255, 0.14);
}

.cls-search-item-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  font-size: 13px;
}

.cls-search-item-main span {
  color: rgba(255, 255, 255, 0.65);
  font-size: 12px;
}

.cls-search-item-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.cls-badge {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
}

.cls-badge-synced {
  background: rgba(227, 6, 19, 0.35);
}

.cls-dur,
.cls-status-msg {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.65);
  margin: 0;
}

.cls-footer-pad {
  height: 120px;
}

@media (max-width: 820px) {
  .cls-root {
    grid-template-columns: 1fr;
    padding: 18px;
    gap: 16px;
  }

  .cls-artwork-wrap {
    max-width: 96px;
  }

  .cls-sidebar {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
  }
}
</style>
