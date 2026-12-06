import type { LyricLine, LyricWord, SyncType } from "./types.ts";

const LINE_TAG_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const WORD_TAG_RE = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;

function timestampToMs(minStr: string, secStr: string, fracStr?: string): number {
  const min = Number(minStr);
  const sec = Number(secStr);
  let ms = 0;
  if (fracStr) {
    ms = fracStr.length === 1 ? Number(fracStr) * 100 : fracStr.length === 2 ? Number(fracStr) * 10 : Number(fracStr);
  }
  return Math.round((min * 60 + sec) * 1000 + ms);
}

function parseEnhancedWords(rawText: string, lineStartMs: number): { text: string; words?: LyricWord[] } {
  const matches = [...rawText.matchAll(WORD_TAG_RE)];
  if (matches.length === 0) {
    return { text: rawText.trim() };
  }

  const words: LyricWord[] = [];
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    const startMs = timestampToMs(match[1], match[2], match[3]);
    const contentStart = (match.index ?? 0) + match[0].length;
    const contentEnd = i + 1 < matches.length ? (matches[i + 1].index ?? rawText.length) : rawText.length;
    const chunk = rawText.slice(contentStart, contentEnd);
    const trimmed = chunk.trimEnd();
    const tail = chunk.slice(trimmed.length);
    const nextStartMs =
      i + 1 < matches.length
        ? timestampToMs(matches[i + 1][1], matches[i + 1][2], matches[i + 1][3])
        : Math.max(startMs, lineStartMs) + 400;

    if (trimmed.length > 0) {
      words.push({
        text: trimmed,
        startMs,
        endMs: Math.max(startMs + 50, nextStartMs),
        tail: tail || undefined,
      });
    }
  }

  const cleanText = rawText.replace(WORD_TAG_RE, "").replace(/\s+/g, " ").trim();
  return { text: cleanText, words: words.length > 0 ? words : undefined };
}

export function parseLrc(raw: string): { lines: LyricLine[]; syncType: SyncType } {
  const timedLines: LyricLine[] = [];
  const rawLines = raw.replace(/\r\n/g, "\n").split("\n");
  let hasWordSync = false;

  for (const rawLine of rawLines) {
    const tags = [...rawLine.matchAll(LINE_TAG_RE)];
    if (tags.length === 0) continue;

    const textContent = rawLine.replace(LINE_TAG_RE, "").trim();
    // Skip metadata tags like [ar:Artist], [ti:Title], [by:Author]
    if (!textContent && tags.length === 1) continue;

    for (const tag of tags) {
      const startMs = timestampToMs(tag[1], tag[2], tag[3]);
      const parsed = parseEnhancedWords(textContent, startMs);
      if (parsed.words) hasWordSync = true;
      timedLines.push({
        id: `lrc-${startMs}-${timedLines.length}`,
        startMs,
        text: parsed.text || "♪",
        words: parsed.words,
      });
    }
  }

  if (timedLines.length === 0) {
    const plainLines = rawLines
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text, index) => ({
        id: `plain-${index}`,
        startMs: 0,
        text,
      }));
    return { lines: plainLines, syncType: "plain" };
  }

  timedLines.sort((a, b) => a.startMs - b.startMs);
  for (let i = 0; i < timedLines.length - 1; i++) {
    timedLines[i].endMs = timedLines[i + 1].startMs;
  }

  return {
    lines: timedLines,
    syncType: hasWordSync ? "word" : "line",
  };
}
