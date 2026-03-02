import path from "node:path";
import { mkdirSync } from "node:fs";
import { z } from "zod";

export type RemoteInferenceMode = "off" | "opt-in" | "always";

const ConfigSchema = z.object({
  MEMORY_DB_PATH: z.string().optional(),
  REMOTE_INFERENCE_MODE: z
    .enum(["off", "opt-in", "always"])
    .optional()
    .default("off"),
  OPENAI_COMPAT_BASE_URL: z.string().url().optional(),
  OPENAI_COMPAT_API_KEY: z.string().optional(),
  OPENAI_COMPAT_EMBEDDING_MODEL: z.string().optional(),
  OPENAI_COMPAT_EXTRACTION_MODEL: z.string().optional(),
});

export interface AppConfig {
  dbPath: string;
  remoteInferenceMode: RemoteInferenceMode;
  openAiCompatBaseUrl?: string;
  openAiCompatApiKey?: string;
  openAiCompatEmbeddingModel?: string;
  openAiCompatExtractionModel?: string;
  keywordCandidateLimit: number;
  maxReadLimit: number;
}

export function defaultDbPath(cwd = process.cwd()): string {
  return path.join(cwd, ".anchormem", "memory.db");
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = ConfigSchema.parse(env);

  return {
    dbPath: parsed.MEMORY_DB_PATH ?? defaultDbPath(),
    remoteInferenceMode: parsed.REMOTE_INFERENCE_MODE,
    openAiCompatBaseUrl: parsed.OPENAI_COMPAT_BASE_URL,
    openAiCompatApiKey: parsed.OPENAI_COMPAT_API_KEY,
    openAiCompatEmbeddingModel: parsed.OPENAI_COMPAT_EMBEDDING_MODEL,
    openAiCompatExtractionModel: parsed.OPENAI_COMPAT_EXTRACTION_MODEL,
    keywordCandidateLimit: 20,
    maxReadLimit: 50,
  };
}

export function ensureDatabaseDirectory(dbPath: string): void {
  mkdirSync(path.dirname(dbPath), { recursive: true });
}
