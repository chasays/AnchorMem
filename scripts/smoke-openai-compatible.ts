import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { loadConfig } from "../src/config.js";
import { getProviderCapabilities } from "../src/app/createRuntime.js";
import { createEmbeddingProvider } from "../src/providers/embedding/index.js";
import { createExtractionProvider } from "../src/providers/extraction/index.js";

type TransportMode = "stdio" | "http";

function parseArgs(argv: string[]): { transport: TransportMode; url?: string } {
  const args = Object.fromEntries(
    argv
      .filter((argument) => argument.startsWith("--"))
      .map((argument) => {
        const [key, value] = argument.replace(/^--/, "").split("=", 2);
        return [key, value ?? "true"];
      }),
  );

  const transport = (args.transport as TransportMode | undefined) ?? "stdio";
  if (!["stdio", "http"].includes(transport)) {
    throw new Error(`Unsupported transport "${transport}". Use stdio or http.`);
  }

  return {
    transport,
    url: typeof args.url === "string" ? args.url : undefined,
  };
}

function assertStructuredContent(
  value: {
    structuredContent?: Record<string, unknown>;
    toolResult?: unknown;
    content?: unknown;
  },
): Record<string, unknown> {
  if (!value.structuredContent) {
    throw new Error("Expected structuredContent in MCP tool result.");
  }

  return value.structuredContent;
}

async function main(): Promise<void> {
  const { transport, url } = parseArgs(process.argv.slice(2));
  const config = loadConfig();
  const embeddingProvider = createEmbeddingProvider(config);
  const extractionProvider = createExtractionProvider(config);
  const providerCapabilities = getProviderCapabilities({
    config,
    embeddingProvider,
    extractionProvider,
  });

  console.log(
    JSON.stringify(
      {
        transport,
        providerCapabilities,
      },
      null,
      2,
    ),
  );

  const client = new Client({
    name: "anchormem-smoke-client",
    version: "0.1.0",
  });

  const transportImpl =
    transport === "http"
      ? new StreamableHTTPClientTransport(
          new URL(url ?? `http://${config.httpHost}:${config.httpPort}/mcp`),
        )
      : new StdioClientTransport({
          command: process.execPath,
          args: ["--import", "tsx", "src/server.ts"],
          cwd: process.cwd(),
          env: process.env as Record<string, string>,
          stderr: "inherit",
        });

  await client.connect(transportImpl);

  const writeResult = await client.callTool({
    name: "write_memory",
    arguments: {
      kind: "episode",
      content:
        "I prefer pour-over coffee, usually buy beans on Friday, and dislike dark roasts.",
      tags: ["smoke", "provider"],
      extractCandidates: true,
      allowExternalModel: true,
    },
  });
  const writePayload = assertStructuredContent(writeResult);
  const indexed = (writePayload.indexed ?? {}) as Record<string, unknown>;

  if (indexed.vector !== true) {
    throw new Error("Smoke failed: embedding indexing was not enabled.");
  }

  const candidateMemories = Array.isArray(writePayload.candidateMemories)
    ? writePayload.candidateMemories
    : [];
  if (providerCapabilities.extractionEnabled && candidateMemories.length === 0) {
    throw new Error("Smoke failed: extraction returned zero candidates.");
  }

  const readResult = await client.callTool({
    name: "read_memory",
    arguments: {
      query: "coffee preference and bean buying habit",
      allowExternalModel: true,
    },
  });
  const readPayload = assertStructuredContent(readResult);
  const results = Array.isArray(readPayload.results)
    ? readPayload.results
    : [];

  if (results.length === 0) {
    throw new Error("Smoke failed: semantic read returned zero results.");
  }

  const topResult = results[0] as Record<string, unknown>;
  const match = topResult.match as Record<string, unknown> | undefined;
  const memory = topResult.memory as Record<string, unknown> | undefined;

  if (match?.vectorScore == null) {
    throw new Error("Smoke failed: top result did not include a vector score.");
  }

  if (memory?.id !== writePayload.memoryId) {
    throw new Error("Smoke failed: top result did not match the written memory.");
  }

  console.log(
    JSON.stringify(
      {
        status: "ok",
        memoryId: writePayload.memoryId,
        candidateCount: candidateMemories.length,
        topScore: topResult.score,
      },
      null,
      2,
    ),
  );

  if ("close" in transportImpl && typeof transportImpl.close === "function") {
    await transportImpl.close();
  }
  await client.close();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
