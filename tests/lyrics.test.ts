import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseLrc } from "../src/lyrics/lrc.ts";
import { pickBestCandidate } from "../src/lyrics/matching.ts";
import { parseTtml, parseTtmlTimeMs } from "../src/lyrics/ttml.ts";

describe("TTML parser", () => {
  it("parses various TTML time formats", () => {
    assert.equal(parseTtmlTimeMs("01:02.500"), 62500);
    assert.equal(parseTtmlTimeMs("00:01:02.5"), 62500);
    assert.equal(parseTtmlTimeMs("12.34s"), 12340);
    assert.equal(parseTtmlTimeMs("500ms"), 500);
  });

  it("extracts word-synced lines and background vocals", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata">
  <body>
    <div>
      <p begin="00:05.000" end="00:08.000">
        <span begin="00:05.000" end="00:05.800">Hello</span>
        <span begin="00:05.900" end="00:07.000">world</span>
        <span ttm:role="x-bg" begin="00:07.100" end="00:08.000"><span begin="00:07.100" end="00:08.000">(yeah)</span></span>
      </p>
    </div>
  </body>
</tt>`;
    const parsed = parseTtml(xml);
    assert.equal(parsed.syncType, "word");
    assert.equal(parsed.lines.length, 2);
    assert.equal(parsed.lines[0].text, "Hello world");
    assert.equal(parsed.lines[0].words?.length, 2);
    assert.equal(parsed.lines[0].words?.[1].startMs, 5900);
    assert.equal(parsed.lines[1].isBackground, true);
    assert.equal(parsed.lines[1].text, "(yeah)");
  });
});

describe("LRC parser", () => {
  it("parses synced LRC and computes end times", () => {
    const raw = `[ti:Test]\n[00:10.00]First line\n[00:15.50]Second line`;
    const parsed = parseLrc(raw);
    assert.equal(parsed.syncType, "line");
    assert.equal(parsed.lines.length, 2);
    assert.equal(parsed.lines[0].startMs, 10000);
    assert.equal(parsed.lines[0].endMs, 15500);
    assert.equal(parsed.lines[1].text, "Second line");
  });

  it("handles enhanced LRC word tags", () => {
    const raw = `[00:01.00]<00:01.00>One <00:01.50>Two`;
    const parsed = parseLrc(raw);
    assert.equal(parsed.syncType, "word");
    assert.equal(parsed.lines[0].text, "One Two");
    assert.equal(parsed.lines[0].words?.length, 2);
  });

  it("falls back to plain lyrics when no timestamps exist", () => {
    const parsed = parseLrc("Line one\nLine two");
    assert.equal(parsed.syncType, "plain");
    assert.equal(parsed.lines.length, 2);
  });
});

describe("Candidate matching", () => {
  it("prefers matching title, artist, and duration", () => {
    const query = { title: "Creep", artist: "Radiohead", durationMs: 238_640 };
    const best = pickBestCandidate(query, [
      { title: "Creep (Live Acoustic)", artist: "Someone Else", durationSec: 300 },
      { title: "Creep", artist: "Radiohead", durationSec: 238.6 },
    ]);
    assert.equal(best?.artist, "Radiohead");
  });
});
