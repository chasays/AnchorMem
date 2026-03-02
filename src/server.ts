import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { createMemoryService } from "./core/memoryService.js";
import { registerTools } from "./mcp/registerTools.js";
import { createEmbeddingProvider } from "./providers/embedding/index.js";
import { createExtractionProvider } from "./providers/extraction/index.js";
import { openDatabase } from "./storage/db.js";
import { EmbeddingsRepo } from "./storage/repositories/embeddingsRepo.js";
import { EventsRepo } from "./storage/repositories/eventsRepo.js";
import { LinksRepo } from "./storage/repositories/linksRepo.js";
import { MemoriesRepo } from "./storage/repositories/memoriesRepo.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const db = openDatabase(config);

  const service = createMemoryService({
    config,
    db,
    memoriesRepo: new MemoriesRepo(db),
    eventsRepo: new EventsRepo(db),
    linksRepo: new LinksRepo(db),
    embeddingsRepo: new EmbeddingsRepo(db),
    embeddingProvider: createEmbeddingProvider(config),
    extractionProvider: createExtractionProvider(config),
  });

  const server = new McpServer({
    name: "AnchorMem",
    version: "0.1.0",
  });

  registerTools(server, service);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  process.stdin.on("close", () => {
    db.close();
    server.close();
  });
}

main().catch((error) => {
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
});
