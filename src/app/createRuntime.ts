import type { AppConfig, RemoteInferenceMode } from "../config.js";
import { loadConfig } from "../config.js";
import { createMemoryService } from "../core/memoryService.js";
import { createEmbeddingProvider } from "../providers/embedding/index.js";
import { createExtractionProvider } from "../providers/extraction/index.js";
import { openDatabase } from "../storage/db.js";
import type { SqliteDatabase } from "../storage/db.js";
import { EmbeddingsRepo } from "../storage/repositories/embeddingsRepo.js";
import { EventsRepo } from "../storage/repositories/eventsRepo.js";
import { LinksRepo } from "../storage/repositories/linksRepo.js";
import { MemoriesRepo } from "../storage/repositories/memoriesRepo.js";
import type { EmbeddingProvider, ExtractionProvider, MemoryService } from "../types.js";

export interface ProviderCapabilities {
  baseUrlConfigured: boolean;
  embeddingEnabled: boolean;
  extractionEnabled: boolean;
  remoteInferenceMode: RemoteInferenceMode;
}

export interface AnchorMemRuntime {
  config: AppConfig;
  db: SqliteDatabase;
  service: MemoryService;
  embeddingProvider: EmbeddingProvider;
  extractionProvider: ExtractionProvider;
  providerCapabilities: ProviderCapabilities;
  close(): void;
}

function getProviderWarnings(config: AppConfig): string[] {
  const warnings: string[] = [];

  if (config.openAiCompatBaseUrl && !config.openAiCompatApiKey) {
    warnings.push(
      "OPENAI_COMPAT_BASE_URL is configured without OPENAI_COMPAT_API_KEY; remote provider calls are disabled.",
    );
  }

  if (
    config.openAiCompatBaseUrl &&
    config.openAiCompatApiKey &&
    !config.openAiCompatEmbeddingModel
  ) {
    warnings.push(
      "OPENAI_COMPAT_EMBEDDING_MODEL is not configured; semantic retrieval remains disabled.",
    );
  }

  if (
    config.openAiCompatBaseUrl &&
    config.openAiCompatApiKey &&
    !config.openAiCompatExtractionModel
  ) {
    warnings.push(
      "OPENAI_COMPAT_EXTRACTION_MODEL is not configured; candidate extraction remains disabled.",
    );
  }

  return warnings;
}

export function getProviderCapabilities(params: {
  config: AppConfig;
  embeddingProvider: EmbeddingProvider;
  extractionProvider: ExtractionProvider;
}): ProviderCapabilities {
  return {
    baseUrlConfigured: Boolean(params.config.openAiCompatBaseUrl),
    embeddingEnabled: params.embeddingProvider.isEnabled(),
    extractionEnabled: params.extractionProvider.isEnabled(),
    remoteInferenceMode: params.config.remoteInferenceMode,
  };
}

export function createRuntime(config = loadConfig()): AnchorMemRuntime {
  const db = openDatabase(config);
  const memoriesRepo = new MemoriesRepo(db);
  const eventsRepo = new EventsRepo(db);
  const linksRepo = new LinksRepo(db);
  const embeddingsRepo = new EmbeddingsRepo(db);
  const embeddingProvider = createEmbeddingProvider(config);
  const extractionProvider = createExtractionProvider(config);
  const providerCapabilities = getProviderCapabilities({
    config,
    embeddingProvider,
    extractionProvider,
  });

  for (const warning of getProviderWarnings(config)) {
    console.warn(`[AnchorMem] ${warning}`);
  }

  const service = createMemoryService({
    config,
    db,
    memoriesRepo,
    eventsRepo,
    linksRepo,
    embeddingsRepo,
    embeddingProvider,
    extractionProvider,
  });

  return {
    config,
    db,
    service,
    embeddingProvider,
    extractionProvider,
    providerCapabilities,
    close() {
      db.close();
    },
  };
}
