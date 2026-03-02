import { afterEach, describe, expect, it } from "vitest";
import { AppError } from "../../src/core/errors.js";
import { createTestContext } from "../helpers.js";

const contexts: Array<ReturnType<typeof createTestContext>> = [];

afterEach(() => {
  while (contexts.length > 0) {
    contexts.pop()!.cleanup();
  }
});

describe("SqliteMemoryService", () => {
  it("rejects empty content on write", async () => {
    const context = createTestContext();
    contexts.push(context);

    await expect(
      context.service.writeMemory({
        kind: "episode",
        content: "   ",
      }),
    ).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
  });

  it("supersedes the previous fact when canonicalKey is reused", async () => {
    const context = createTestContext();
    contexts.push(context);

    const first = await context.service.writeMemory({
      kind: "fact",
      content: "Favorite editor is Vim.",
      canonicalKey: "favorite-editor",
    });
    const second = await context.service.writeMemory({
      kind: "fact",
      content: "Favorite editor is Neovim.",
      canonicalKey: "favorite-editor",
    });

    expect(first.status).toBe("stored");
    expect(second.status).toBe("superseded_previous");

    const original = await context.service.readMemory({
      id: first.memoryId,
      includeHistory: true,
    });
    const latest = await context.service.readMemory({
      id: second.memoryId,
      includeHistory: true,
    });

    expect(original.results[0]?.memory.status).toBe("superseded");
    expect(latest.results[0]?.provenance).toEqual([
      {
        relation: "supersedes",
        targetId: first.memoryId,
      },
    ]);
  });

  it("falls back to keyword retrieval when no embedding provider is available", async () => {
    const context = createTestContext({
      remoteInferenceMode: "opt-in",
    });
    contexts.push(context);

    await context.service.writeMemory({
      kind: "episode",
      content: "Remember to buy groceries after work.",
    });

    const result = await context.service.readMemory({
      query: "groceries",
      allowExternalModel: true,
    });

    expect(result.total).toBe(1);
    expect(result.results[0]?.memory.content).toContain("buy groceries");
    expect(result.results[0]?.match.vectorScore).toBeNull();
    expect(result.results[0]?.match.keywordScore).not.toBeNull();
  });
});
