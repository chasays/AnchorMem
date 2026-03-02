import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { MemoryService } from "../types.js";
import { registerExportMemoryTool } from "./tools/exportMemory.js";
import { registerForgetMemoryTool } from "./tools/forgetMemory.js";
import { registerReadMemoryTool } from "./tools/readMemory.js";
import { registerWriteMemoryTool } from "./tools/writeMemory.js";

export function registerTools(server: McpServer, service: MemoryService): void {
  registerWriteMemoryTool(server, service);
  registerReadMemoryTool(server, service);
  registerForgetMemoryTool(server, service);
  registerExportMemoryTool(server, service);
}
