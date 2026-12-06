import { parseLrc } from "../lrc.ts";
import { pickBestCandidate } from "../matching.ts";
import { parseTtml } from "../ttml.ts";
import type { LyricDocument, LyricSearchResult, TrackQuery } from "../types.ts";

const BASE_URL = "https://lrc.red";
const CLIENT_ID = "cider-lyrics-sources/1.0.0 (https://github.com/ciderapp/cider-lyrics-sources)";

interface LrcRedSearchHit {
  isrc: string;
  title: string;
  artist: string;
  album?: string;
  year?: number;
  duration?: number;
  cover?: string;
}

interface LrcRedSearchResponse {
  hits?: LrcRedSearchHit[];
  next?: string | null;
}

interface LrcRedTrackResponse {
  isrc: string;
  title: string;
  artist: string;
  album?: string;
  duration?: number;
  sync?: string;
  page?: string;
  files?: {
    ttml?: string;
    lrc?: string;
    lyricsfile?: string;
  };
}

function lrcRedHeaders(): HeadersInit {
  return {
    "X-Client-ID": CLIENT_ID,
  };
}

async function fetchText(url: string, signal?: AbortSignal): Promise<string | null> {
  const res = await fetch(url, { headers: lrcRedHeaders(), signal });
  if (!res.ok) return null;
  return res.text();
}

export async function fetchLrcRedByIsrc(
  isrc: string,
  options: { preferWordSync?: boolean; signal?: AbortSignal } = {},
): Promise<LyricDocument | null> {
  const cleanIsrc = isrc.trim().toUpperCase();
  if (!cleanIsrc) return null;

  const metaRes = await fetch(`${BASE_URL}/s/${encodeURIComponent(cleanIsrc)}.json`, {
    headers: lrcRedHeaders(),
    signal: options.signal,
  });

  if (metaRes.status === 404) return null;
  if (!metaRes.ok) {
    throw new Error(`lrc.red track lookup failed (${metaRes.status})`);
  }

  const meta = (await metaRes.json()) as LrcRedTrackResponse;
  const preferWordSync = options.preferWordSync ?? true;
  const ttmlUrl = meta.files?.ttml ?? `${BASE_URL}/s/${encodeURIComponent(cleanIsrc)}.ttml`;
  const lrcUrl = meta.files?.lrc ?? `${BASE_URL}/s/${encodeURIComponent(cleanIsrc)}.lrc`;

  if (preferWordSync) {
    const ttml = await fetchText(ttmlUrl, options.signal);
    if (ttml) {
      const parsed = parseTtml(ttml);
      if (parsed.lines.length > 0) {
        return {
          source: "lrc.red",
          syncType: parsed.syncType,
          lines: parsed.lines,
          isrc: meta.isrc,
          trackTitle: meta.title,
          artistName: meta.artist,
          attributionLabel: "lrc.red",
          attributionUrl: meta.page ?? `${BASE_URL}/s/${encodeURIComponent(meta.isrc)}`,
        };
      }
    }
  }

  const lrc = await fetchText(lrcUrl, options.signal);
  if (lrc) {
    const parsed = parseLrc(lrc);
    if (parsed.lines.length > 0) {
      return {
        source: "lrc.red",
        syncType: parsed.syncType,
        lines: parsed.lines,
        isrc: meta.isrc,
        trackTitle: meta.title,
        artistName: meta.artist,
        attributionLabel: "lrc.red",
        attributionUrl: meta.page ?? `${BASE_URL}/s/${encodeURIComponent(meta.isrc)}`,
      };
    }
  }

  if (!preferWordSync) {
    const ttml = await fetchText(ttmlUrl, options.signal);
    if (ttml) {
      const parsed = parseTtml(ttml);
      if (parsed.lines.length > 0) {
        return {
          source: "lrc.red",
          syncType: parsed.syncType,
          lines: parsed.lines,
          isrc: meta.isrc,
          trackTitle: meta.title,
          artistName: meta.artist,
          attributionLabel: "lrc.red",
          attributionUrl: meta.page ?? `${BASE_URL}/s/${encodeURIComponent(meta.isrc)}`,
        };
      }
    }
  }

  return null;
}

export async function searchLrcRed(query: string, signal?: AbortSignal): Promise<LyricSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const res = await fetch(`${BASE_URL}/search.json?q=${encodeURIComponent(trimmed)}`, {
    headers: lrcRedHeaders(),
    signal,
  });

  if (!res.ok) {
    throw new Error(`lrc.red search failed (${res.status})`);
  }

  const data = (await res.json()) as LrcRedSearchResponse;
  return (data.hits ?? []).map((hit) => ({
    source: "lrc.red",
    id: hit.isrc,
    isrc: hit.isrc,
    title: hit.title,
    artist: hit.artist,
    album: hit.album,
    durationSec: hit.duration,
    hasSynced: true,
  }));
}

export async function fetchLrcRedLyrics(
  query: TrackQuery,
  options: { preferWordSync?: boolean; signal?: AbortSignal } = {},
): Promise<LyricDocument | null> {
  if (query.isrc) {
    const direct = await fetchLrcRedByIsrc(query.isrc, options);
    if (direct) return direct;
  }

  const hits = await searchLrcRed(`${query.title} ${query.artist}`, options.signal);

  let best = pickBestCandidate(query, hits);
  if (!best && query.title) {
    const titleHits = await searchLrcRed(query.title, options.signal);
    best = pickBestCandidate(query, titleHits);
  }

  if (!best?.isrc) return null;
  return fetchLrcRedByIsrc(best.isrc, options);
}
