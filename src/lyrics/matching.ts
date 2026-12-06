import type { TrackQuery } from "./types.ts";

export interface CandidateMetadata {
  title: string;
  artist: string;
  album?: string;
  durationSec?: number;
}

const NOISE_PARENS_RE = /\s*[\[(](?:feat\.?|ft\.?|featuring|remaster(?:ed)?(?:\s+\d{4})?|deluxe(?:\s+edition)?|explicit|clean|version|bonus\s+track|live(?:\s+at\s+[^)\]]+)?|mono|stereo)[^\])]*[\])]/gi;

export function normalizeText(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeTitle(value: string): string {
  return normalizeText(value.replace(NOISE_PARENS_RE, " "));
}

function tokenOverlapScore(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return 0.85;

  const tokensA = new Set(a.split(" ").filter(Boolean));
  const tokensB = new Set(b.split(" ").filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let overlap = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) overlap++;
  }
  return (2 * overlap) / (tokensA.size + tokensB.size);
}

/**
 * Scores how well a candidate track matches the currently playing Cider track.
 * Returns a value roughly in [-1, 1.3], where >= 0.55 is a confident match.
 */
export function scoreCandidate(query: TrackQuery, candidate: CandidateMetadata): number {
  const qTitle = normalizeTitle(query.title);
  const cTitle = normalizeTitle(candidate.title);
  const titleScore = tokenOverlapScore(qTitle, cTitle);

  const qArtist = normalizeText(query.artist);
  const cArtist = normalizeText(candidate.artist);
  const artistScore = tokenOverlapScore(qArtist, cArtist);

  if (titleScore < 0.35 || artistScore < 0.25) {
    return -1;
  }

  let score = titleScore * 0.6 + artistScore * 0.4;

  if (query.album && candidate.album) {
    const albumScore = tokenOverlapScore(normalizeTitle(query.album), normalizeTitle(candidate.album));
    score += albumScore * 0.1;
  }

  if (query.durationMs && candidate.durationSec && candidate.durationSec > 0) {
    const querySec = query.durationMs / 1000;
    const diffSec = Math.abs(querySec - candidate.durationSec);
    if (diffSec <= 2) {
      score += 0.2;
    } else if (diffSec <= 5) {
      score += 0.08;
    } else if (diffSec > 15) {
      score -= 0.45;
    } else if (diffSec > 8) {
      score -= 0.2;
    }
  }

  return score;
}

export function pickBestCandidate<T extends CandidateMetadata>(
  query: TrackQuery,
  candidates: T[],
  minScore = 0.55,
): T | null {
  let best: T | null = null;
  let bestScore = minScore;

  for (const candidate of candidates) {
    const score = scoreCandidate(query, candidate);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best;
}
