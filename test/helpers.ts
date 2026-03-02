import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AppConfig, RemoteInferenceMode } from "../src/config.js";
import { createMemoryService } from "../src/core/memoryService.js";
import { normalizeVector } from "../src/core/ranking.js";
import type {
  EmbeddingProvider,
  ExtractedCandidate,
  ExtractionProvider,
  MemoryService,
} from "../src/types.js";
import { openDatabase } from "../src/storage/db.js";
import type { SqliteDatabase } from "../src/storage/db.js";
import { EmbeddingsRepo } from "../src/storage/repositories/embeddingsRepo.js";
import { EventsRepo } from "../src/storage/repositories/eventsRepo.js";
import { LinksRepo } from "../src/storage/repositories/linksRepo.js";
import { MemoriesRepo } from "../src/storage/repositories/memoriesRepo.js";

function semanticVector(text: string): number[] {
  const normalized = text.toLowerCase();
  const groups = [
    /\b(buy|purchase|shop|shopping|groceries)\b/g,
    /\b(project|code|engineering|typescript|server)\b/g,
    /\b(coffee|tea)\b/g,
    /\b(prefer|like|love|enjoy)\b/g,
  ];

  return normalizeVector(
    groups.map((pattern) => normalized.match(pattern)?.length ?? 0),
  );
}

export class StubEmbeddingProvider implements EmbeddingProvider {
  isEnabled(): boolean {
    return true;
  }

  async embed(text: string): Promise<number[]> {
    return semanticVector(text);
  }

  modelId(): string {
    return "stub-embedding";
  }
}

export class StubExtractionProvider implements ExtractionProvider {
  isEnabled(): boolean {
    return true;
  }

  async extractCandidates(text: string): Promise<ExtractedCandidate[]> {
    if (!/prefer|like|love/i.test(text)) {
      return [];
    }

    return [
      {
        kind: "preference",
        content: "User likes coffee",
        confidence: 0.82,
        evidence: "The input explicitly says the user likes coffee.",
      },
    ];
  }

  modelId(): string {
    return "stub-extraction";
  }
}

export interface TestContext {
  config: AppConfig;
  db: SqliteDatabase;
  service: MemoryService;
  eventsRepo: EventsRepo;
  memoriesRepo: MemoriesRepo;
  cleanup(): void;
}

export function createTestContext(options?: {
  dbPath?: string;
  remoteInferenceMode?: RemoteInferenceMode;
  embeddingProvider?: EmbeddingProvider;
  extractionProvider?: ExtractionProvider;
}): TestContext {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "anchormem-"));
  const dbPath = options?.dbPath ?? path.join(tempDir, "memory.db");
  const config: AppConfig = {
    dbPath,
    remoteInferenceMode: options?.remoteInferenceMode ?? "off",
    keywordCandidateLimit: 20,
    maxReadLimit: 50,
  };

  const db = openDatabase(config);
  const memoriesRepo = new MemoriesRepo(db);
  const eventsRepo = new EventsRepo(db);
  const linksRepo = new LinksRepo(db);
  const embeddingsRepo = new EmbeddingsRepo(db);

  const service = createMemoryService({
    config,
    db,
    memoriesRepo,
    eventsRepo,
    linksRepo,
    embeddingsRepo,
    embeddingProvider: options?.embeddingProvider ?? {
      isEnabled: () => false,
      embed: async () => {
        throw new Error("disabled");
      },
      modelId: () => "noop",
    },
    extractionProvider: options?.extractionProvider ?? {
      isEnabled: () => false,
      extractCandidates: async () => {
        throw new Error("disabled");
      },
      modelId: () => "noop",
    },
  });

  return {
    config,
    db,
    service,
    eventsRepo,
    memoriesRepo,
    cleanup() {
      try {
        db.close();
      } catch {
        // Ignore duplicate close attempts in restart-style tests.
      }
      rmSync(tempDir, { recursive: true, force: true });
    },
  };
}
