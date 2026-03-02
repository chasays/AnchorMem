import type { MemoryRecord } from "../types.js";

export interface RankingEntry {
  memory: MemoryRecord;
  keywordScore: number | null;
  vectorScore: number | null;
  score: number;
}

export function normalizeVector(vector: number[]): number[] {
  const magnitude = Math.sqrt(
    vector.reduce((sum, value) => sum + value * value, 0),
  );

  if (!Number.isFinite(magnitude) || magnitude === 0) {
    return vector;
  }

  return vector.map((value) => value / magnitude);
}

export function cosineSimilarity(left: number[], right: number[]): number {
  if (left.length !== right.length || left.length === 0) {
    return 0;
  }

  let dot = 0;
  for (let index = 0; index < left.length; index += 1) {
    dot += left[index] * right[index];
  }

  return dot;
}

export function toKeywordScore(rank: number, index: number, total: number): number {
  if (!Number.isFinite(rank)) {
    return Math.max(0.05, 1 - index / Math.max(total, 1));
  }

  const normalizedRank = Math.max(0, rank);
  return 1 / (1 + normalizedRank);
}

export function combineScores(
  memories: MemoryRecord[],
  keywordScores: Map<string, number>,
  vectorScores: Map<string, number>,
): RankingEntry[] {
  return memories
    .map((memory) => {
      const keywordScore = keywordScores.get(memory.id) ?? null;
      const vectorScore = vectorScores.get(memory.id) ?? null;
      const score =
        vectorScore === null
          ? keywordScore ?? 0
          : 0.65 * vectorScore + 0.35 * (keywordScore ?? 0);

      return {
        memory,
        keywordScore,
        vectorScore,
        score,
      };
    })
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }
      return right.memory.createdAt.localeCompare(left.memory.createdAt);
    });
}
