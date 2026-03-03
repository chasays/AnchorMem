import { mkdtempSync, rmSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import {
  spawn,
  type ChildProcessByStdio,
} from "node:child_process";
import type { Readable } from "node:stream";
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
    openAiCompatTimeoutMs: 15000,
    httpHost: "127.0.0.1",
    httpPort: 3000,
    httpMode: "both",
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

export async function getFreePort(): Promise<number> {
  return await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("Failed to allocate a free port."));
        return;
      }
      const { port } = address;
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(port);
      });
    });
    server.on("error", reject);
  });
}

export interface HttpServerHandle {
  port: number;
  process: ChildProcessByStdio<null, Readable, Readable>;
  dbPath: string;
  stop(): Promise<void>;
}

export async function startHttpServer(options?: {
  httpMode?: AppConfig["httpMode"];
  remoteInferenceMode?: RemoteInferenceMode;
  additionalEnv?: Record<string, string>;
}): Promise<HttpServerHandle> {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "anchormem-http-"));
  const dbPath = path.join(tempDir, "memory.db");
  const port = await getFreePort();
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "src/httpServer.ts"],
    {
      cwd: path.resolve(process.cwd()),
      env: {
        ...process.env,
        MEMORY_DB_PATH: dbPath,
        ANCHORMEM_HTTP_HOST: "127.0.0.1",
        ANCHORMEM_HTTP_PORT: String(port),
        ANCHORMEM_HTTP_MODE: options?.httpMode ?? "both",
        REMOTE_INFERENCE_MODE: options?.remoteInferenceMode ?? "off",
        ...options?.additionalEnv,
      } as Record<string, string>,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  let stderrBuffer = "";
  child.stderr.on("data", (chunk) => {
    stderrBuffer += chunk.toString();
  });

  const healthUrl = `http://127.0.0.1:${port}/healthz`;
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`HTTP server exited early: ${stderrBuffer}`);
    }

    try {
      const response = await fetch(healthUrl);
      if (response.ok) {
        return {
          port,
          process: child,
          dbPath,
          async stop() {
            if (child.exitCode !== null) {
              rmSync(tempDir, { recursive: true, force: true });
              return;
            }

            await new Promise<void>((resolve) => {
              child.once("exit", () => resolve());
              child.kill("SIGTERM");
            });
            rmSync(tempDir, { recursive: true, force: true });
          },
        };
      }
    } catch {
      // Keep polling until the server is ready.
    }

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  child.kill("SIGTERM");
  throw new Error(`Timed out waiting for HTTP server readiness. ${stderrBuffer}`);
}
