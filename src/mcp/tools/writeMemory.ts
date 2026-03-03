import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { AppError } from "../../core/errors.js";
import type { MemoryService } from "../../types.js";
import {
  writeMemoryInputSchema,
  writeMemoryOutputSchema,
} from "../schemas.js";
import { toolError, toolSuccess } from "../toolResult.js";

export function registerWriteMemoryTool(
  server: McpServer,
  service: MemoryService,
): void {
  server.registerTool(
    "write_memory",
    {
      description: "Store a memory item in AnchorMem.",
      inputSchema: writeMemoryInputSchema,
      outputSchema: writeMemoryOutputSchema,
    },
    async (args) => {
      try {
        const result = writeMemoryOutputSchema.parse(await service.writeMemory(args));
        return toolSuccess(
          result,
          `Stored ${result.kind} memory ${result.memoryId}.`,
        );
      } catch (error) {
        if (error instanceof AppError) {
          return toolError(error.code, error.message, error.details);
        }
        return toolError("INTERNAL_ERROR", "write_memory failed.");
      }
    },
  );
}
