import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { MemoryService } from "../types.js";
import { registerTools } from "../mcp/registerTools.js";

export const ANCHORMEM_SERVER_INFO = {
  name: "AnchorMem",
  version: "0.1.0",
} as const;

export function createMcpServer(service: MemoryService): McpServer {
  const server = new McpServer(ANCHORMEM_SERVER_INFO);
  registerTools(server, service);
  return server;
}
