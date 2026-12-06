import { fetchLrcRedByIsrc, fetchLrcRedLyrics, searchLrcRed } from "./clients/lrc-red.ts";
import { fetchLrclibLyrics, lrclibResultToDocument, searchLrclib } from "./clients/lrclib.ts";
import type { LyricDocument, LyricSearchResult, LyricSourceId, TrackQuery } from "./types.ts";

export type SourcePriority = "lrc.red-first" | "lrclib-first" | "lrc.red-only" | "lrclib-only";

export function getSourceOrder(priority: SourcePriority): LyricSourceId[] {
  switch (priority) {
    case "lrc.red-first":
      return ["lrc.red", "lrclib"];
    case "lrclib-first":
      return ["lrclib", "lrc.red"];
    case "lrc.red-only":
      return ["lrc.red"];
    case "lrclib-only":
      return ["lrclib"];
  }
}

export async function fetchFromSource(
  source: LyricSourceId,
  query: TrackQuery,
  options: { preferWordSync?: boolean; signal?: AbortSignal } = {},
): Promise<LyricDocument | null> {
  if (source === "lrc.red") {
    return fetchLrcRedLyrics(query, options);
  }
  return fetchLrclibLyrics(query, options);
}

export async function searchAllSources(
  queryText: string,
  signal?: AbortSignal,
): Promise<LyricSearchResult[]> {
  const [lrcRedRes, lrclibRes] = await Promise.allSettled([
    searchLrcRed(queryText, signal),
    searchLrclib(queryText, signal),
  ]);

  const combined: LyricSearchResult[] = [];
  if (lrcRedRes.status === "fulfilled") combined.push(...lrcRedRes.value);
  if (lrclibRes.status === "fulfilled") combined.push(...lrclibRes.value);
  return combined;
}

export async function loadSearchResultDocument(
  result: LyricSearchResult,
  options: { preferWordSync?: boolean; signal?: AbortSignal } = {},
): Promise<LyricDocument | null> {
  if (result.source === "lrc.red") {
    return fetchLrcRedByIsrc(result.isrc ?? result.id, options);
  }
  return lrclibResultToDocument(result);
}

export * from "./types.ts";
