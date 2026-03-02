import { describe, expect, it } from "vitest";
import { combineScores } from "../../src/core/ranking.js";
import type { MemoryRecord } from "../../src/types.js";

const baseMemory = (id: string, createdAt: string): MemoryRecord => ({
  id,
  kind: "episode",
  status: "active",
  title: null,
  content: id,
  canonicalKey: null,
  tags: [],
  importance: 3,
  sensitivity: "low",
  source: {},
  metadata: {},
  createdAt,
  updatedAt: createdAt,
  deletedAt: null,
  supersededAt: null,
});

describe("combineScores", () => {
  it("keeps a stable descending order by score then recency", () => {
    const memories = [
      baseMemory("one", "2026-03-01T00:00:00.000Z"),
      baseMemory("two", "2026-03-02T00:00:00.000Z"),
      baseMemory("three", "2026-03-03T00:00:00.000Z"),
    ];

    const keywordScores = new Map([
      ["one", 0.4],
      ["two", 0.4],
      ["three", 0.1],
    ]);
    const vectorScores = new Map([
      ["one", 0.8],
      ["two", 0.8],
      ["three", 0.2],
    ]);

    const ranked = combineScores(memories, keywordScores, vectorScores);
    expect(ranked.map((entry) => entry.memory.id)).toEqual(["two", "one", "three"]);
  });
});
