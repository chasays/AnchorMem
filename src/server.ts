import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMcpServer } from "./app/createMcpServer.js";
import { createRuntime } from "./app/createRuntime.js";

async function main(): Promise<void> {
  const runtime = createRuntime();
  const server = createMcpServer(runtime.service);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  process.stdin.on("close", () => {
    runtime.close();
    server.close();
  });
}

main().catch((error) => {
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
});
