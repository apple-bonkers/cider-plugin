# Cider Lyrics Sources (`lrc.red` & `LRCLIB`)

A Cider plugin that adds **[lrc.red](https://lrc.red)** (word- and line-synced TTML/LRC) and **[LRCLIB](https://lrclib.net)** (synced LRC & plain lyrics) as selectable lyric sources in Cider's Immersive Mode.

## Features

- **lrc.red integration**: Looks up tracks directly by ISRC (`/s/{isrc}.json`) with search fallback (`/search.json`), preferring word/syllable-timed TTML (`/s/{isrc}.ttml`) with `.lrc` fallback.
- **LRCLIB integration**: Looks up tracks via `/api/get` with `/api/search` fallback, supporting synced LRC, plain lyrics, and instrumental indicators.
- **Immersive Layout (`lrc.red & LRCLIB`)**: Word-by-word and line-by-line synced scrolling, click-to-seek, source switcher (`Auto` / `lrc.red` / `LRCLIB`), manual search & rematch drawer, and source attribution links.
- **Configurable Settings**: Source priority order, lyric font size, word-sync preference, background vocals toggle, and auto-scroll.

## Development & Build

```bash
npm install
npm test
npm run build
```

To package a `.zip` for Cider (`publish/dev.cider.lyrics-sources.zip`):

```bash
npm run prepare-marketplace
```
