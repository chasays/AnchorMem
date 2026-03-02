import { nanoid } from "nanoid";
import type { AppConfig } from "../config.js";
import { AppError } from "./errors.js";
import { contentHash, memoryTextForModels, nowIso } from "./helpers.js";
import { combineScores, cosineSimilarity } from "./ranking.js";
import { scanForSensitiveContent } from "./sensitivity.js";
import type {
  EmbeddingProvider,
  ExportMemoryInput,
  ExtractionProvider,
  ForgetMemoryInput,
  ForgetMemoryResult,
  MemoryEmbeddingRecord,
  MemoryExport,
  MemoryRecord,
  MemoryService,
  ReadMemoryInput,
  ReadMemoryItem,
  ReadMemoryResult,
  WriteMemoryInput,
  WriteMemoryResult,
} from "../types.js";
import { EmbeddingsRepo } from "../storage/repositories/embeddingsRepo.js";
import { EventsRepo } from "../storage/repositories/eventsRepo.js";
import { LinksRepo } from "../storage/repositories/linksRepo.js";
import { MemoriesRepo } from "../storage/repositories/memoriesRepo.js";
import type { SqliteDatabase } from "../storage/db.js";

interface MemoryServiceDependencies {
  config: AppConfig;
  db: SqliteDatabase;
  memoriesRepo: MemoriesRepo;
  eventsRepo: EventsRepo;
  linksRepo: LinksRepo;
  embeddingsRepo: EmbeddingsRepo;
  embeddingProvider: EmbeddingProvider;
  extractionProvider: ExtractionProvider;
}

function shouldUseRemoteModel(
  config: AppConfig,
  allowExternalModel: boolean | undefined,
): boolean {
  return (
    Boolean(allowExternalModel) &&
    config.remoteInferenceMode !== "off"
  );
}

function filterMemories(
  memories: MemoryRecord[],
  input: Pick<
    ReadMemoryInput,
    "includeDeleted" | "includeHistory" | "kinds" | "tags" | "timeFrom" | "timeTo"
  >,
): MemoryRecord[] {
  return memories.filter((memory) => {
    if (!input.includeDeleted && memory.status === "deleted") {
      return false;
    }
    if (!input.includeHistory && memory.status === "superseded") {
      return false;
    }
    if (input.kinds && input.kinds.length > 0 && !input.kinds.includes(memory.kind)) {
      return false;
    }
    if (
      input.tags &&
      input.tags.length > 0 &&
      !input.tags.every((tag) => memory.tags.includes(tag))
    ) {
      return false;
    }
    if (input.timeFrom && memory.createdAt < input.timeFrom) {
      return false;
    }
    if (input.timeTo && memory.createdAt > input.timeTo) {
      return false;
    }
    return true;
  });
}

function buildFtsQuery(query: string): string | null {
  const tokens = query
    .trim()
    .split(/\s+/)
    .map((token) => token.replace(/[^\p{L}\p{N}_-]/gu, ""))
    .filter(Boolean);

  if (tokens.length === 0) {
    return null;
  }

  return tokens.map((token) => `"${token}"`).join(" OR ");
}

function takeTopVectorCandidates(
  queryVector: number[],
  embeddings: MemoryEmbeddingRecord[],
  limit: number,
): Map<string, number> {
  return new Map(
    embeddings
      .map((record) => [record.memoryId, cosineSimilarity(queryVector, record.vector)] as const)
      .sort((left, right) => right[1] - left[1])
      .slice(0, limit)
      .filter(([, score]) => score > 0)
      .map(([memoryId, score]) => [memoryId, score]),
  );
}

export class SqliteMemoryService implements MemoryService {
  private readonly writeTransaction: ReturnType<SqliteDatabase["transaction"]>;
  private readonly forgetSoftTransaction: ReturnType<SqliteDatabase["transaction"]>;
  private readonly forgetHardTransaction: ReturnType<SqliteDatabase["transaction"]>;
  private readonly exportEventTransaction: ReturnType<SqliteDatabase["transaction"]>;

  constructor(private readonly deps: MemoryServiceDependencies) {
    this.writeTransaction = this.deps.db.transaction(
      (params: {
        memory: Parameters<MemoriesRepo["create"]>[0];
        previousMemoryId: string | null;
        eventId: string;
        supersededEventId: string | null;
        linkId: string | null;
        createdAt: string;
      }) => {
        if (params.previousMemoryId) {
          this.deps.memoriesRepo.markSuperseded(
            params.previousMemoryId,
            params.createdAt,
          );
          this.deps.eventsRepo.append({
            id: params.supersededEventId!,
            memoryId: params.memory.id,
            eventType: "memory_superseded",
            payload: {
              previousMemoryId: params.previousMemoryId,
            },
            createdAt: params.createdAt,
          });
          this.deps.linksRepo.create({
            id: params.linkId!,
            fromMemoryId: params.memory.id,
            toMemoryId: params.previousMemoryId,
            relation: "supersedes",
            createdAt: params.createdAt,
          });
          this.deps.embeddingsRepo.deleteByMemoryId(params.previousMemoryId);
        }

        this.deps.memoriesRepo.create(params.memory);
        this.deps.memoriesRepo.upsertFts(
          params.memory.id,
          params.memory.title,
          params.memory.content,
        );
        this.deps.eventsRepo.append({
          id: params.eventId,
          memoryId: params.memory.id,
          eventType: "memory_written",
          payload: {
            kind: params.memory.kind,
            status: params.previousMemoryId ? "superseded_previous" : "stored",
          },
          createdAt: params.createdAt,
        });
      },
    );

    this.forgetSoftTransaction = this.deps.db.transaction(
      (params: { id: string; deletedAt: string; eventId: string; reason?: string }) => {
        this.deps.memoriesRepo.markDeleted(params.id, params.deletedAt);
        this.deps.eventsRepo.append({
          id: params.eventId,
          memoryId: params.id,
          eventType: "memory_soft_deleted",
          payload: {
            reason: params.reason ?? null,
          },
          createdAt: params.deletedAt,
        });
      },
    );

    this.forgetHardTransaction = this.deps.db.transaction(
      (params: { id: string; deletedAt: string; eventId: string; reason?: string }) => {
        this.deps.memoriesRepo.deleteFts(params.id);
        this.deps.embeddingsRepo.deleteByMemoryId(params.id);
        this.deps.linksRepo.deleteForMemory(params.id);
        this.deps.memoriesRepo.deleteById(params.id);
        this.deps.eventsRepo.append({
          id: params.eventId,
          memoryId: params.id,
          eventType: "memory_hard_deleted",
          payload: {
            reason: params.reason ?? null,
          },
          createdAt: params.deletedAt,
        });
      },
    );

    this.exportEventTransaction = this.deps.db.transaction(
      (params: { eventId: string; createdAt: string; count: number }) => {
        this.deps.eventsRepo.append({
          id: params.eventId,
          memoryId: null,
          eventType: "memory_exported",
          payload: {
            exportedMemoryCount: params.count,
          },
          createdAt: params.createdAt,
        });
      },
    );
  }

  async writeMemory(input: WriteMemoryInput): Promise<WriteMemoryResult> {
    const content = input.content.trim();
    if (!content) {
      throw new AppError("INVALID_INPUT", "content must not be empty.");
    }

    const title = input.title?.trim() || null;
    const canonicalKey = input.canonicalKey?.trim() || null;
    const tags = [...new Set((input.tags ?? []).map((tag) => tag.trim()).filter(Boolean))];
    const importance = input.importance ?? 3;
    const sensitivity = input.sensitivity ?? "low";

    const scan = scanForSensitiveContent(memoryTextForModels(title, content));
    const warnings = [...scan.warnings];

    const canUseRemoteModel =
      shouldUseRemoteModel(this.deps.config, input.allowExternalModel) &&
      (!scan.hasSensitiveContent || Boolean(input.allowExternalModel));

    const createdAt = nowIso();
    const memoryId = `mem_${nanoid(10)}`;
    const previous =
      canonicalKey && ["fact", "preference", "procedure"].includes(input.kind)
        ? this.deps.memoriesRepo.findActiveByCanonicalKey(canonicalKey)
        : null;

    this.writeTransaction({
      memory: {
        id: memoryId,
        kind: input.kind,
        status: "active",
        title,
        content,
        canonicalKey,
        importance,
        sensitivity,
        source: input.source ?? {},
        metadata: input.metadata ?? {},
        tags,
        createdAt,
        updatedAt: createdAt,
      },
      previousMemoryId: previous?.id ?? null,
      eventId: `evt_${nanoid(10)}`,
      supersededEventId: previous ? `evt_${nanoid(10)}` : null,
      linkId: previous ? `lnk_${nanoid(10)}` : null,
      createdAt,
    });

    let vectorIndexed = false;
    if (canUseRemoteModel && this.deps.embeddingProvider.isEnabled()) {
      try {
        const vector = await this.deps.embeddingProvider.embed(
          memoryTextForModels(title, content),
        );
        this.deps.embeddingsRepo.upsert({
          memoryId,
          modelId: this.deps.embeddingProvider.modelId(),
          vector,
          contentHash: contentHash(memoryTextForModels(title, content)),
          createdAt: nowIso(),
        });
        vectorIndexed = true;
      } catch (error) {
        warnings.push(
          error instanceof Error
            ? `Semantic indexing skipped: ${error.message}`
            : "Semantic indexing skipped.",
        );
      }
    }

    let candidateMemories: WriteMemoryResult["candidateMemories"] = [];
    if (input.extractCandidates) {
      if (canUseRemoteModel && this.deps.extractionProvider.isEnabled()) {
        try {
          candidateMemories = await this.deps.extractionProvider.extractCandidates(
            memoryTextForModels(title, content),
          );
          this.deps.eventsRepo.append({
            id: `evt_${nanoid(10)}`,
            memoryId,
            eventType: "candidate_extracted",
            payload: {
              count: candidateMemories.length,
              modelId: this.deps.extractionProvider.modelId(),
            },
            createdAt: nowIso(),
          });
        } catch (error) {
          warnings.push(
            error instanceof Error
              ? `Candidate extraction skipped: ${error.message}`
              : "Candidate extraction skipped.",
          );
        }
      } else {
        warnings.push(
          "Candidate extraction skipped because no external extraction model is enabled for this request.",
        );
      }
    }

    if (input.allowExternalModel && !canUseRemoteModel) {
      warnings.push(
        "External model usage was requested but remote inference is disabled by configuration.",
      );
    }

    return {
      memoryId,
      status: previous ? "superseded_previous" : "stored",
      kind: input.kind,
      indexed: {
        keyword: true,
        vector: vectorIndexed,
      },
      warnings,
      candidateMemories,
    };
  }

  async readMemory(input: ReadMemoryInput): Promise<ReadMemoryResult> {
    const limit = Math.min(input.limit ?? 10, this.deps.config.maxReadLimit);

    if (!input.id && !input.query) {
      throw new AppError("INVALID_INPUT", "Either id or query must be provided.");
    }

    if (input.id) {
      const memory = this.deps.memoriesRepo.getById(input.id);
      if (!memory) {
        throw new AppError("NOT_FOUND", `Memory ${input.id} was not found.`);
      }
      if (memory.status === "deleted" && !input.includeDeleted) {
        throw new AppError("NOT_FOUND", `Memory ${input.id} was not found.`);
      }

      const result = await this.buildReadItem(memory, 1, null, null, Boolean(input.includeHistory));
      return {
        results: [result],
        total: 1,
      };
    }

    const query = input.query!.trim();
    if (!query) {
      throw new AppError("INVALID_INPUT", "query must not be empty.");
    }

    const keywordScores = new Map<string, number>();
    const ftsQuery = buildFtsQuery(query);
    if (ftsQuery) {
      const keywordResults = this.deps.memoriesRepo.searchKeyword(
        ftsQuery,
        this.deps.config.keywordCandidateLimit,
      );

      keywordResults.forEach((row, index) => {
        keywordScores.set(
          row.memory_id,
          1 / (1 + Math.max(0, row.rank)) || Math.max(0.05, 1 - index / Math.max(keywordResults.length, 1)),
        );
      });
    }

    const scan = scanForSensitiveContent(query);
    const canUseRemoteModel =
      shouldUseRemoteModel(this.deps.config, input.allowExternalModel) &&
      (!scan.hasSensitiveContent || Boolean(input.allowExternalModel)) &&
      this.deps.embeddingProvider.isEnabled();

    let vectorScores = new Map<string, number>();
    if (canUseRemoteModel) {
      try {
        const queryVector = await this.deps.embeddingProvider.embed(query);
        vectorScores = takeTopVectorCandidates(
          queryVector,
          this.deps.embeddingsRepo.listActive(),
          this.deps.config.keywordCandidateLimit,
        );
      } catch {
        vectorScores = new Map();
      }
    }

    const candidateIds = [...new Set([...keywordScores.keys(), ...vectorScores.keys()])];
    const candidateMemories =
      candidateIds.length > 0
        ? this.deps.memoriesRepo.listByIds(candidateIds)
        : this.deps.memoriesRepo.listAll(
            Boolean(input.includeDeleted),
            Boolean(input.includeHistory),
          );

    const filteredMemories = filterMemories(candidateMemories, input);
    const ranked = combineScores(filteredMemories, keywordScores, vectorScores)
      .slice(0, limit);

    const results: ReadMemoryItem[] = [];
    for (const entry of ranked) {
      results.push(
        await this.buildReadItem(
          entry.memory,
          entry.score,
          entry.keywordScore,
          entry.vectorScore,
          Boolean(input.includeHistory),
        ),
      );
    }

    return {
      results,
      total: results.length,
    };
  }

  async forgetMemory(input: ForgetMemoryInput): Promise<ForgetMemoryResult> {
    const existing = this.deps.memoriesRepo.getById(input.id);
    if (!existing) {
      throw new AppError("NOT_FOUND", `Memory ${input.id} was not found.`);
    }

    const mode = input.mode ?? "soft";
    const deletedAt = nowIso();

    if (mode === "soft") {
      this.forgetSoftTransaction({
        id: input.id,
        deletedAt,
        eventId: `evt_${nanoid(10)}`,
        reason: input.reason,
      });
    } else {
      this.forgetHardTransaction({
        id: input.id,
        deletedAt,
        eventId: `evt_${nanoid(10)}`,
        reason: input.reason,
      });
    }

    return {
      id: input.id,
      mode,
      status: "deleted",
    };
  }

  async exportMemory(input: ExportMemoryInput): Promise<MemoryExport> {
    const exportedAt = nowIso();
    const memories = this.deps.memoriesRepo.listForExport(
      input.kinds,
      Boolean(input.includeDeleted),
      input.since,
    );
    const memoryIds = memories.map((memory) => memory.id);
    const links = this.deps.linksRepo.listForExport(memoryIds);
    const events =
      input.includeEvents === false
        ? []
        : this.deps.eventsRepo.listForExport(memoryIds, input.since);

    this.exportEventTransaction({
      eventId: `evt_${nanoid(10)}`,
      createdAt: exportedAt,
      count: memories.length,
    });

    return {
      schemaVersion: "memory-export-v1",
      exportedAt,
      memories,
      links,
      events,
    };
  }

  private async buildReadItem(
    memory: MemoryRecord,
    score: number,
    keywordScore: number | null,
    vectorScore: number | null,
    includeHistory: boolean,
  ): Promise<ReadMemoryItem> {
    const links = this.deps.linksRepo.listForMemory(memory.id);
    const provenance = links
      .filter((link) => link.fromMemoryId === memory.id)
      .map((link) => ({
        relation: link.relation,
        targetId: link.toMemoryId,
      }));

    const history = includeHistory
      ? this.resolveHistory(memory.id, links)
      : [];

    return {
      memory,
      score,
      match: {
        keywordScore,
        vectorScore,
      },
      provenance,
      history,
    };
  }

  private resolveHistory(memoryId: string, links = this.deps.linksRepo.listForMemory(memoryId)): MemoryRecord[] {
    const relatedIds = [
      ...new Set(
        links
          .filter((link) => link.relation === "supersedes")
          .map((link) =>
            link.fromMemoryId === memoryId ? link.toMemoryId : link.fromMemoryId,
          ),
      ),
    ];

    return this.deps.memoriesRepo.listByIds(relatedIds);
  }
}

export function createMemoryService(
  deps: MemoryServiceDependencies,
): MemoryService {
  return new SqliteMemoryService(deps);
}
