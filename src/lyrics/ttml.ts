import type { LyricLine, LyricWord, SyncType } from "./types.ts";

/**
 * Parses TTML timestamp strings such as:
 * - "01:23.456" / "1:23.45" / "00:01:23.456"
 * - "83.45s" / "83450ms" / "83.45"
 */
export function parseTtmlTimeMs(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value) return null;

  if (value.endsWith("ms")) {
    const ms = Number(value.slice(0, -2));
    return Number.isFinite(ms) ? Math.round(ms) : null;
  }

  if (value.endsWith("s")) {
    const sec = Number(value.slice(0, -1));
    return Number.isFinite(sec) ? Math.round(sec * 1000) : null;
  }

  if (value.includes(":")) {
    const parts = value.split(":");
    if (parts.length === 2) {
      const min = Number(parts[0]);
      const sec = Number(parts[1]);
      if (Number.isFinite(min) && Number.isFinite(sec)) {
        return Math.round((min * 60 + sec) * 1000);
      }
    } else if (parts.length === 3) {
      const hr = Number(parts[0]);
      const min = Number(parts[1]);
      const sec = Number(parts[2]);
      if (Number.isFinite(hr) && Number.isFinite(min) && Number.isFinite(sec)) {
        return Math.round((hr * 3600 + min * 60 + sec) * 1000);
      }
    }
    return null;
  }

  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.round(numeric * 1000) : null;
}

interface ParsedXmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: (ParsedXmlNode | string)[];
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const match of raw.matchAll(attrRe)) {
    attrs[match[1]] = decodeXmlEntities(match[2] ?? match[3] ?? "");
  }
  return attrs;
}

/**
 * Lightweight XML parser for TTML documents so parsing works identically in
 * browser/Cider and in Node unit tests without requiring jsdom.
 */
function parseXmlTree(xml: string): ParsedXmlNode {
  const root: ParsedXmlNode = { tag: "root", attrs: {}, children: [] };
  const stack: ParsedXmlNode[] = [root];
  const tokenRe = /<(\/?)([a-zA-Z0-9_:-]+)([^>]*?)(\/?)>|([^<]+)/g;

  for (const match of xml.matchAll(tokenRe)) {
    const [, closing, rawTag, rawAttrs, selfClosing, text] = match;
    const current = stack[stack.length - 1];

    if (text !== undefined) {
      current.children.push(decodeXmlEntities(text));
      continue;
    }

    const tag = rawTag.toLowerCase();
    if (tag.startsWith("?") || tag.startsWith("!")) continue;

    if (closing) {
      if (stack.length > 1 && current.tag === tag) {
        stack.pop();
      }
      continue;
    }

    const node: ParsedXmlNode = {
      tag,
      attrs: parseAttrs(rawAttrs ?? ""),
      children: [],
    };
    current.children.push(node);
    if (!selfClosing) {
      stack.push(node);
    }
  }

  return root;
}

function collectText(node: ParsedXmlNode | string): string {
  if (typeof node === "string") return node;
  return node.children.map(collectText).join("");
}

function collectNodesByTag(node: ParsedXmlNode, tag: string, out: ParsedXmlNode[] = []): ParsedXmlNode[] {
  for (const child of node.children) {
    if (typeof child === "string") continue;
    if (child.tag === tag || child.tag.endsWith(`:${tag}`)) {
      out.push(child);
    }
    collectNodesByTag(child, tag, out);
  }
  return out;
}

function extractWords(pNode: ParsedXmlNode): { words: LyricWord[]; text: string } {
  const words: LyricWord[] = [];
  const textParts: string[] = [];

  for (let i = 0; i < pNode.children.length; i++) {
    const child = pNode.children[i];
    if (typeof child === "string") {
      if (words.length > 0 && /^\s+$/.test(child)) {
        words[words.length - 1].tail = (words[words.length - 1].tail ?? "") + child;
      }
      textParts.push(child);
      continue;
    }

    if (child.tag === "span" || child.tag.endsWith(":span")) {
      const role = child.attrs["ttm:role"] ?? child.attrs.role;
      // Background vocal spans are handled separately or inline if not timed
      if (role === "x-bg") {
        continue;
      }
      const wordText = collectText(child);
      const startMs = parseTtmlTimeMs(child.attrs.begin);
      const endMs = parseTtmlTimeMs(child.attrs.end);
      textParts.push(wordText);

      if (startMs !== null) {
        const nextChild = pNode.children[i + 1];
        const tail = typeof nextChild === "string" && /^\s+$/.test(nextChild) ? nextChild : "";
        words.push({
          text: wordText,
          startMs,
          endMs: endMs ?? startMs + 250,
          tail: tail || undefined,
        });
      }
    } else {
      const nestedText = collectText(child);
      textParts.push(nestedText);
    }
  }

  return {
    words,
    text: textParts.join("").replace(/\s+/g, " ").trim(),
  };
}

export function parseTtml(xml: string): { lines: LyricLine[]; syncType: SyncType } {
  const tree = parseXmlTree(xml);
  const paragraphs = collectNodesByTag(tree, "p");
  const lines: LyricLine[] = [];
  let hasWordSync = false;
  let hasLineSync = false;

  paragraphs.forEach((pNode, index) => {
    const startMs = parseTtmlTimeMs(pNode.attrs.begin);
    const endMs = parseTtmlTimeMs(pNode.attrs.end) ?? undefined;
    const part = pNode.attrs["itunes:songPart"] ?? pNode.attrs.songPart;
    const agent = pNode.attrs["ttm:agent"] ?? pNode.attrs.agent;

    const { words, text } = extractWords(pNode);
    if (words.length > 0) hasWordSync = true;
    if (startMs !== null) hasLineSync = true;

    if (text) {
      lines.push({
        id: `ttml-${index}`,
        startMs: startMs ?? 0,
        endMs,
        text,
        words: words.length > 0 ? words : undefined,
        agent,
        part,
      });
    }

    // Extract any nested background vocal spans (ttm:role="x-bg") as distinct lines
    for (const child of pNode.children) {
      if (typeof child === "string") continue;
      const role = child.attrs["ttm:role"] ?? child.attrs.role;
      if (role !== "x-bg") continue;

      const bgStart = parseTtmlTimeMs(child.attrs.begin) ?? startMs ?? 0;
      const bgEnd = parseTtmlTimeMs(child.attrs.end) ?? endMs;
      const bgExtracted = extractWords(child);
      if (bgExtracted.words.length > 0) hasWordSync = true;
      if (bgExtracted.text) {
        lines.push({
          id: `ttml-${index}-bg`,
          startMs: bgStart,
          endMs: bgEnd,
          text: bgExtracted.text,
          words: bgExtracted.words.length > 0 ? bgExtracted.words : undefined,
          isBackground: true,
          agent,
          part,
        });
      }
    }
  });

  const syncType: SyncType = hasWordSync ? "word" : hasLineSync ? "line" : "plain";
  return { lines, syncType };
}
