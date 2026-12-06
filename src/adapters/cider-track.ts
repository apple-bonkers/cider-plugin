import { AppleMusic } from "@ciderapp/pluginkit";
import { watch, type WatchStopHandle } from "vue";
import { normalizeText } from "../lyrics/matching.ts";
import type { TrackQuery } from "../lyrics/types.ts";

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" ? (value as UnknownRecord) : {};
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((v): v is string => typeof v === "string" && v.trim().length > 0)?.trim();
}

function finitePositive(...values: unknown[]): number | undefined {
  return values.find((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
}

function formatArtworkUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  return raw.replace(/\{w\}/gi, "600").replace(/\{h\}/gi, "600");
}

export function readNowPlayingItem(): unknown {
  try {
    if (AppleMusic.nowPlayingItem) return AppleMusic.nowPlayingItem;
  } catch {
    // Fallback below when host store is not ready
  }
  const pluginsys = (window as unknown as { __PLUGINSYS__?: any }).__PLUGINSYS__;
  const ciderApp = (window as unknown as { CiderApp?: any }).CiderApp;
  return pluginsys?.Stores?.appleMusicStore?.nowPlayingItem ?? ciderApp?.musicKitStore?.player?.nowPlayingItem ?? null;
}

export function trackQueryFromMediaItem(item: unknown): TrackQuery | null {
  const media = asRecord(item);
  const attributes = asRecord(media.attributes);
  const playParams = asRecord(attributes.playParams ?? media.playParams);
  const artwork = asRecord(attributes.artwork ?? media.artwork);

  const title = firstString(attributes.name, attributes.title, media.title, media.name);
  const artist = firstString(attributes.artistName, media.artistName, attributes.artist, media.artist);
  if (!title || !artist) return null;

  const album = firstString(attributes.albumName, media.albumName, attributes.album, media.album);
  const durationInMillis = finitePositive(attributes.durationInMillis, media.durationInMillis);
  const playbackDuration = finitePositive(attributes.playbackDuration, media.playbackDuration);
  const durationMs =
    durationInMillis ??
    (playbackDuration ? (playbackDuration < 86_400 ? playbackDuration * 1000 : playbackDuration) : undefined);

  const appleMusicId = firstString(media.id, attributes.id, playParams.catalogId, playParams.id);
  const rawIsrc = firstString(attributes.isrc, media.isrc)?.replace(/-/g, "").toUpperCase();
  const isrc = rawIsrc && /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(rawIsrc) ? rawIsrc : undefined;
  const artworkUrl = formatArtworkUrl(firstString(artwork.url, attributes.artworkUrl, media.artworkUrl));

  return {
    title,
    artist,
    ...(album ? { album } : {}),
    ...(durationMs ? { durationMs: Math.round(durationMs) } : {}),
    ...(isrc ? { isrc } : {}),
    ...(appleMusicId ? { appleMusicId } : {}),
    ...(artworkUrl ? { artworkUrl } : {}),
  };
}

export function trackIdentity(track: TrackQuery | null): string {
  if (!track) return "none";
  if (track.appleMusicId) return `am:${track.appleMusicId}`;
  return [
    normalizeText(track.title),
    normalizeText(track.artist),
    normalizeText(track.album ?? ""),
    Math.round((track.durationMs ?? 0) / 5000),
  ].join("|");
}

export function getHostAudioElement(): HTMLAudioElement | null {
  const pluginsys = (window as unknown as { __PLUGINSYS__?: any }).__PLUGINSYS__;
  const ciderApp = (window as unknown as { CiderApp?: any }).CiderApp;
  return (
    pluginsys?.Stores?.appleMusicStore?.audioElement ??
    ciderApp?.musicKitStore?.player?.mediaElement ??
    document.querySelector("audio")
  );
}

export function getPlaybackTimeMs(): number {
  const sec = getHostAudioElement()?.currentTime;
  return typeof sec === "number" && Number.isFinite(sec) ? Math.round(sec * 1000) : 0;
}

export function seekPlaybackMs(timeMs: number): boolean {
  const audio = getHostAudioElement();
  if (!audio || !Number.isFinite(timeMs) || timeMs < 0) return false;
  try {
    audio.currentTime = timeMs / 1000;
    return true;
  } catch {
    return false;
  }
}

export class CiderTrackWatcher {
  private watchStop: WatchStopHandle | undefined;
  private pollTimer: ReturnType<typeof setInterval> | undefined;
  private debounceTimer: ReturnType<typeof setTimeout> | undefined;
  private lastId = "__init__";

  constructor(private readonly onTrackChange: (track: TrackQuery | null) => void) {}

  start(): void {
    if (this.pollTimer) return;
    this.watchStop = watch(
      () => readNowPlayingItem(),
      () => this.schedule(),
      { immediate: true },
    );
    this.pollTimer = setInterval(() => this.check(), 1000);
  }

  stop(): void {
    this.watchStop?.();
    this.watchStop = undefined;
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = undefined;
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = undefined;
  }

  private schedule(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => this.check(), 150);
  }

  private check(): void {
    const track = trackQueryFromMediaItem(readNowPlayingItem());
    const id = trackIdentity(track);
    if (id === this.lastId) return;
    this.lastId = id;
    this.onTrackChange(track);
  }
}
