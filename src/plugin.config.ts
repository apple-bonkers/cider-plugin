/**
 * Cider plugin configuration.
 */
export default {
  ce_prefix: "cider-lyrics-sources",
  identifier: "dev.cider.lyrics-sources",
  name: "Lyrics Sources (lrc.red & LRCLIB)",
  description: "Adds lrc.red (word- & line-synced TTML/LRC) and LRCLIB as synchronized lyric sources in Cider.",
  version: "1.0.0",
  author: "cider-lyrics-sources",
  repo: "https://github.com/ciderapp/cider-lyrics-sources",
  pluginKitVersion: "4",
  entry: {
    "plugin.js": {
      type: "main",
    },
  },
};
