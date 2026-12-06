import { computed, reactive } from "vue";
import { CiderTrackWatcher, getPlaybackTimeMs, seekPlaybackMs, trackIdentity } from "../adapters/cider-track.ts";
import {
  fetchFromSource,
  getSourceOrder,
  loadSearchResultDocument,
  searchAllSources,
  type LyricDocument,
  type LyricSearchResult,
  type LyricSourceId,
  type TrackQuery,
} from "../lyrics/index.ts";
import { usePluginSettings } from "./settings.ts";

export type LoadStatus = "idle" | "loading" | "loaded" | "empty" | "error";

interface LyricsState {
  track: TrackQuery | null;
  status: LoadStatus;
  errorMessage: string | null;
  document: LyricDocument | null;
  activeSource: LyricSourceId | null;
  cacheBySource: Partial<Record<LyricSourceId, LyricDocument | null>>;
  currentTimeMs: number;
  searching: boolean;
  searchResults: LyricSearchResult[];
  searchError: string | null;
}

export const lyricsState = reactive<LyricsState>({
  track: null,
  status: "idle",
  errorMessage: null,
  document: null,
  activeSource: null,
  cacheBySource: {},
  currentTimeMs: 0,
  searching: false,
  searchResults: [],
  searchError: null,
});

const settings = usePluginSettings();
let activeController: AbortController | null = null;
let rafId: number | null = null;

export const visibleLines = computed(() => {
  const doc = lyricsState.document;
  if (!doc) return [];
  if (settings.value.showBackgroundVocals) return doc.lines;
  return doc.lines.filter((line) => !line.isBackground);
});

export const activeLineIndex = computed(() => {
  const doc = lyricsState.document;
  if (!doc || doc.syncType === "plain") return -1;
  const lines = visibleLines.value;
  const t = lyricsState.currentTimeMs;

  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startMs <= t) {
      active = i;
    } else {
      break;
    }
  }
  return active;
});

async function loadTrackLyrics(track: TrackQuery | null, preferredSource?: LyricSourceId): Promise<void> {
  activeController?.abort();
  activeController = new AbortController();
  const signal = activeController.signal;

  lyricsState.track = track;
  lyricsState.errorMessage = null;

  if (!track) {
    lyricsState.status = "idle";
    lyricsState.document = null;
    lyricsState.activeSource = null;
    lyricsState.cacheBySource = {};
    return;
  }

  lyricsState.status = "loading";
  const order = preferredSource ? [preferredSource] : getSourceOrder(settings.value.sourcePriority);

  try {
    for (const source of order) {
      if (signal.aborted) return;

      if (source in lyricsState.cacheBySource) {
        const cached = lyricsState.cacheBySource[source] ?? null;
        if (cached) {
          lyricsState.document = cached;
          lyricsState.activeSource = source;
          lyricsState.status = "loaded";
          return;
        }
        continue;
      }

      try {
        const doc = await fetchFromSource(source, track, {
          preferWordSync: settings.value.preferWordSync,
          signal,
        });
        if (signal.aborted) return;
        lyricsState.cacheBySource[source] = doc;
        if (doc) {
          lyricsState.document = doc;
          lyricsState.activeSource = source;
          lyricsState.status = "loaded";
          return;
        }
      } catch (err) {
        if (signal.aborted) return;
        // If one source fails, try the next fallback source
        if (source === order[order.length - 1] && !lyricsState.document) {
          throw err;
        }
      }
    }

    lyricsState.document = null;
    lyricsState.activeSource = preferredSource ?? null;
    lyricsState.status = "empty";
  } catch (err) {
    if (signal.aborted) return;
    lyricsState.status = "error";
    lyricsState.errorMessage = err instanceof Error ? err.message : "Failed to fetch lyrics.";
  }
}

const watcher = new CiderTrackWatcher((track) => {
  const prevId = trackIdentity(lyricsState.track);
  const nextId = trackIdentity(track);
  if (prevId !== nextId) {
    lyricsState.cacheBySource = {};
    lyricsState.document = null;
    lyricsState.activeSource = null;
    lyricsState.searchResults = [];
  }
  void loadTrackLyrics(track);
});

function tickPlayback(): void {
  lyricsState.currentTimeMs = getPlaybackTimeMs();
  rafId = requestAnimationFrame(tickPlayback);
}

export const lyricsController = {
  start(): void {
    watcher.start();
    if (rafId === null) {
      rafId = requestAnimationFrame(tickPlayback);
    }
  },
  stop(): void {
    watcher.stop();
    activeController?.abort();
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  },
  async switchSource(source: LyricSourceId | "auto"): Promise<void> {
    if (source === "auto") {
      await loadTrackLyrics(lyricsState.track);
    } else {
      await loadTrackLyrics(lyricsState.track, source);
    }
  },
  async refresh(): Promise<void> {
    lyricsState.cacheBySource = {};
    await loadTrackLyrics(lyricsState.track, lyricsState.activeSource ?? undefined);
  },
  async manualSearch(queryText: string): Promise<void> {
    lyricsState.searching = true;
    lyricsState.searchError = null;
    try {
      lyricsState.searchResults = await searchAllSources(queryText);
    } catch (err) {
      lyricsState.searchError = err instanceof Error ? err.message : "Search failed.";
      lyricsState.searchResults = [];
    } finally {
      lyricsState.searching = false;
    }
  },
  async applySearchResult(result: LyricSearchResult): Promise<void> {
    lyricsState.status = "loading";
    try {
      const doc = await loadSearchResultDocument(result, {
        preferWordSync: settings.value.preferWordSync,
      });
      if (doc) {
        lyricsState.cacheBySource[result.source] = doc;
        lyricsState.document = doc;
        lyricsState.activeSource = result.source;
        lyricsState.status = "loaded";
      } else {
        lyricsState.status = "empty";
      }
    } catch (err) {
      lyricsState.status = "error";
      lyricsState.errorMessage = err instanceof Error ? err.message : "Failed to load selected lyrics.";
    }
  },
  seekTo(ms: number): void {
    seekPlaybackMs(ms);
  },
};
