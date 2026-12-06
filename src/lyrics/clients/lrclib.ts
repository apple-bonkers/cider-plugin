import { parseLrc } from "../lrc.ts";
import { pickBestCandidate } from "../matching.ts";
import type { LyricDocument, LyricSearchResult, TrackQuery } from "../types.ts";

const BASE_URL = "https://lrclib.net";
const CLIENT_ID = "cider-lyrics-sources/1.0.0 (https://github.com/ciderapp/cider-lyrics-sources)";

interface LrclibRecord {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

function lrclibHeaders(): HeadersInit {
  return {
    "Lrclib-Client": CLIENT_ID,
  };
}

export function lrclibResultToDocument(record: {
  id?: string | number;
  title?: string;
  trackName?: string;
  artist?: string;
  artistName?: string;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental?: boolean;
}): LyricDocument | null {
  const title = record.trackName ?? record.title;
  const artist = record.artistName ?? record.artist;
  const id = record.id ? String(record.id) : undefined;
  const attributionUrl = id ? `${BASE_URL}/` : BASE_URL;

  if (record.syncedLyrics && record.syncedLyrics.trim().length > 0) {
    const parsed = parseLrc(record.syncedLyrics);
    if (parsed.lines.length > 0) {
      return {
        source: "lrclib",
        syncType: parsed.syncType,
        lines: parsed.lines,
        plainText: record.plainLyrics ?? undefined,
        trackTitle: title,
        artistName: artist,
        attributionLabel: "LRCLIB",
        attributionUrl,
        instrumental: record.instrumental,
      };
    }
  }

  if (record.plainLyrics && record.plainLyrics.trim().length > 0) {
    const lines = record.plainLyrics
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text, index) => ({
        id: `lrclib-plain-${index}`,
        startMs: 0,
        text,
      }));
    return {
      source: "lrclib",
      syncType: "plain",
      lines,
      plainText: record.plainLyrics,
      trackTitle: title,
      artistName: artist,
      attributionLabel: "LRCLIB",
      attributionUrl,
      instrumental: record.instrumental,
    };
  }

  if (record.instrumental) {
    return {
      source: "lrclib",
      syncType: "plain",
      lines: [
        {
          id: "lrclib-instrumental",
          startMs: 0,
          text: "Instrumental",
        },
      ],
      trackTitle: title,
      artistName: artist,
      attributionLabel: "LRCLIB",
      attributionUrl,
      instrumental: true,
    };
  }

  return null;
}

export async function searchLrclib(query: string, signal?: AbortSignal): Promise<LyricSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const res = await fetch(`${BASE_URL}/api/search?q=${encodeURIComponent(trimmed)}`, {
    headers: lrclibHeaders(),
    signal,
  });

  if (!res.ok) {
    throw new Error(`LRCLIB search failed (${res.status})`);
  }

  const records = (await res.json()) as LrclibRecord[];
  return records.map((rec) => ({
    source: "lrclib",
    id: String(rec.id),
    title: rec.trackName,
    artist: rec.artistName,
    album: rec.albumName,
    durationSec: rec.duration,
    hasSynced: Boolean(rec.syncedLyrics?.trim()),
    hasPlain: Boolean(rec.plainLyrics?.trim()),
    syncedLyrics: rec.syncedLyrics ?? undefined,
    plainLyrics: rec.plainLyrics ?? undefined,
    instrumental: rec.instrumental,
  }));
}

export async function fetchLrclibLyrics(
  query: TrackQuery,
  options: { signal?: AbortSignal } = {},
): Promise<LyricDocument | null> {
  const params = new URLSearchParams({
    artist_name: query.artist,
    track_name: query.title,
  });
  if (query.album) {
    params.set("album_name", query.album);
  }
  if (query.durationMs && query.durationMs > 0) {
    params.set("duration", String(Math.round(query.durationMs / 1000)));
  }

  const exactRes = await fetch(`${BASE_URL}/api/get?${params.toString()}`, {
    headers: lrclibHeaders(),
    signal: options.signal,
  });

  if (exactRes.ok) {
    const rec = (await exactRes.json()) as LrclibRecord;
    const doc = lrclibResultToDocument(rec);
    if (doc) return doc;
  } else if (exactRes.status !== 404) {
    throw new Error(`LRCLIB lookup failed (${exactRes.status})`);
  }

  const results = await searchLrclib(`${query.title} ${query.artist}`, options.signal);
  const withLyrics = results.filter((r) => r.hasSynced || r.hasPlain || r.instrumental);
  // Prefer synced lyrics when scoring candidates
  const syncedFirst = withLyrics.filter((r) => r.hasSynced);
  const best =
    pickBestCandidate(query, syncedFirst) ??
    pickBestCandidate(query, withLyrics);

  return best ? lrclibResultToDocument(best) : null;
}
