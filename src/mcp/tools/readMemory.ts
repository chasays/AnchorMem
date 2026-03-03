import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { AppError } from "../../core/errors.js";
import type { MemoryService } from "../../types.js";
import {
  readMemoryInputSchema,
  readMemoryOutputSchema,
} from "../schemas.js";
import { toolError, toolSuccess } from "../toolResult.js";

export function registerReadMemoryTool(
  server: McpServer,
  service: MemoryService,
): void {
  server.registerTool(
    "read_memory",
    {
      description: "Read a memory by id or search memories by query.",
      inputSchema: readMemoryInputSchema,
      outputSchema: readMemoryOutputSchema,
    },
    async (args) => {
      try {
        const result = readMemoryOutputSchema.parse(await service.readMemory(args));
        return toolSuccess(result, `Found ${result.total} memory results.`);
      } catch (error) {
        if (error instanceof AppError) {
          return toolError(error.code, error.message, error.details);
        }
        return toolError("INTERNAL_ERROR", "read_memory failed.");
      }
    },
  );
}
