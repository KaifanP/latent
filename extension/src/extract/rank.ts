import type { CandidateItem } from "@/types/candidate";

export type RankInput = {
  item: CandidateItem;
  inViewport: boolean;
  inMain: boolean;
  inNav: boolean;
  isPage: boolean;
};

export function scoreCandidate(input: RankInput): number {
  let score = 0;
  if (input.isPage) score += 20;
  if (input.inViewport) score += 12;
  if (input.inMain) score += 8;
  if (input.inNav) score -= 25;
  if (input.item.thumbnail) score += 3;
  if (input.item.snippet) score += 2;
  if (input.item.textSnapshot) score += 8;
  const titleLen = input.item.title?.length ?? 0;
  if (titleLen >= 8 && titleLen <= 140) score += 2;
  if (titleLen > 0 && titleLen < 4) score -= 8;
  if (!input.item.url) score -= 50;
  return score;
}

export function rankCandidates(inputs: RankInput[], limit = 20): CandidateItem[] {
  return [...inputs]
    .map((entry) => ({ entry, score: scoreCandidate(entry) }))
    .filter((row) => row.score > -10)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((row) => row.entry.item);
}
