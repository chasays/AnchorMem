import { afterEach, describe, expect, it } from "vitest";
import path from "node:path";
import os from "node:os";
import { mkdtempSync, rmSync } from "node:fs";
import { createTestContext, StubEmbeddingProvider, StubExtractionProvider } from "../helpers.js";

const contexts: Array<ReturnType<typeof createTestContext>> = [];
const tempDirs: string[] = [];

afterEach(() => {
  while (contexts.length > 0) {
    contexts.pop()!.cleanup();
  }

  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("service integration", () => {
  it("persists memories across restarts", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "anchormem-persist-"));
    tempDirs.push(dir);
    const dbPath = path.join(dir, "memory.db");

    const first = createTestContext({ dbPath });
    const writeResult = await first.service.writeMemory({
      kind: "episode",
      content: "Persist this memory across restarts.",
    });
    first.cleanup();

    const reopened = createTestContext({ dbPath });
    contexts.push(reopened);
    const readResult = await reopened.service.readMemory({
      id: writeResult.memoryId,
    });

    expect(readResult.results[0]?.memory.content).toBe(
      "Persist this memory across restarts.",
    );
  });

  it("supports query + tag filtering", async () => {
    const context = createTestContext();
    contexts.push(context);

    await context.service.writeMemory({
      kind: "episode",
      content: "Review the TypeScript server changes.",
      tags: ["work", "code"],
    });
    await context.service.writeMemory({
      kind: "episode",
      content: "Buy groceries for dinner.",
      tags: ["personal"],
    });

    const result = await context.service.readMemory({
      query: "server",
      tags: ["work"],
    });

    expect(result.total).toBe(1);
    expect(result.results[0]?.memory.tags).toContain("work");
  });

  it("supports semantic search with a stub embedding provider", async () => {
    const context = createTestContext({
      remoteInferenceMode: "opt-in",
      embeddingProvider: new StubEmbeddingProvider(),
    });
    contexts.push(context);

    await context.service.writeMemory({
      kind: "episode",
      content: "Buy groceries after work.",
      allowExternalModel: true,
    });

    const result = await context.service.readMemory({
      query: "purchase groceries",
      allowExternalModel: true,
    });

    expect(result.total).toBe(1);
    expect(result.results[0]?.match.vectorScore).not.toBeNull();
    expect(result.results[0]?.memory.content).toContain("Buy groceries");
  });

  it("returns extracted candidates without storing them as memories", async () => {
    const context = createTestContext({
      remoteInferenceMode: "opt-in",
      extractionProvider: new StubExtractionProvider(),
    });
    contexts.push(context);

    const result = await context.service.writeMemory({
      kind: "episode",
      content: "I like coffee in the morning.",
      extractCandidates: true,
      allowExternalModel: true,
    });

    expect(result.candidateMemories).toHaveLength(1);

    const exportResult = await context.service.exportMemory({
      includeEvents: true,
    });

    expect(exportResult.memories).toHaveLength(1);
    expect(exportResult.memories[0]?.kind).toBe("episode");
  });

  it("hides soft-deleted memories by default and reveals them when requested", async () => {
    const context = createTestContext();
    contexts.push(context);

    const created = await context.service.writeMemory({
      kind: "episode",
      content: "Soft delete me.",
    });

    await context.service.forgetMemory({
      id: created.memoryId,
      mode: "soft",
    });

    const defaultRead = await context.service.readMemory({
      query: "delete",
    });
    const deletedRead = await context.service.readMemory({
      id: created.memoryId,
      includeDeleted: true,
    });

    expect(defaultRead.total).toBe(0);
    expect(deletedRead.results[0]?.memory.status).toBe("deleted");
  });

  it("hard deletes content but keeps a tombstone event", async () => {
    const context = createTestContext();
    contexts.push(context);

    const created = await context.service.writeMemory({
      kind: "episode",
      content: "Hard delete me.",
    });

    await context.service.forgetMemory({
      id: created.memoryId,
      mode: "hard",
    });

    await expect(
      context.service.readMemory({
        id: created.memoryId,
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });

    const events = context.eventsRepo.listForMemory(created.memoryId);
    expect(events.map((event) => event.eventType)).toContain("memory_hard_deleted");
  });

  it("exports only non-deleted memories by default", async () => {
    const context = createTestContext();
    contexts.push(context);

    const kept = await context.service.writeMemory({
      kind: "episode",
      content: "Keep me in export.",
    });
    const removed = await context.service.writeMemory({
      kind: "episode",
      content: "Remove me from default export.",
    });

    await context.service.forgetMemory({
      id: removed.memoryId,
      mode: "soft",
    });

    const withoutDeleted = await context.service.exportMemory({});
    const withDeleted = await context.service.exportMemory({
      includeDeleted: true,
    });

    expect(withoutDeleted.memories.map((memory) => memory.id)).toEqual([kept.memoryId]);
    expect(withDeleted.memories.map((memory) => memory.id)).toEqual(
      expect.arrayContaining([kept.memoryId, removed.memoryId]),
    );
  });
});
