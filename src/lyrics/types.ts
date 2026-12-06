export type LyricSourceId = "lrc.red" | "lrclib";

export type SyncType = "word" | "line" | "plain";

export interface TrackQuery {
  title: string;
  artist: string;
  album?: string;
  durationMs?: number;
  isrc?: string;
  appleMusicId?: string;
  artworkUrl?: string;
}

export interface LyricWord {
  text: string;
  startMs: number;
  endMs: number;
  tail?: string;
}

export interface LyricLine {
  id: string;
  startMs: number;
  endMs?: number;
  text: string;
  words?: LyricWord[];
  isBackground?: boolean;
  agent?: string;
  part?: string;
}

export interface LyricDocument {
  source: LyricSourceId;
  syncType: SyncType;
  lines: LyricLine[];
  plainText?: string;
  isrc?: string;
  trackTitle?: string;
  artistName?: string;
  attributionLabel: string;
  attributionUrl: string;
  instrumental?: boolean;
}

export interface LyricSearchResult {
  source: LyricSourceId;
  id: string;
  title: string;
  artist: string;
  album?: string;
  durationSec?: number;
  isrc?: string;
  hasSynced?: boolean;
  hasPlain?: boolean;
  syncedLyrics?: string;
  plainLyrics?: string;
  instrumental?: boolean;
}
