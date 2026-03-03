import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { AppError } from "../../core/errors.js";
import type { MemoryService } from "../../types.js";
import {
  exportMemoryInputSchema,
  exportMemoryOutputSchema,
} from "../schemas.js";
import { toolError, toolSuccess } from "../toolResult.js";

export function registerExportMemoryTool(
  server: McpServer,
  service: MemoryService,
): void {
  server.registerTool(
    "export_memory",
    {
      description: "Export memories, links, and events as structured JSON.",
      inputSchema: exportMemoryInputSchema,
      outputSchema: exportMemoryOutputSchema,
    },
    async (args) => {
      try {
        const result = exportMemoryOutputSchema.parse(await service.exportMemory(args));
        return toolSuccess(
          result,
          `Exported ${result.memories.length} memories.`,
        );
      } catch (error) {
        if (error instanceof AppError) {
          return toolError(error.code, error.message, error.details);
        }
        return toolError("INTERNAL_ERROR", "export_memory failed.");
      }
    },
  );
}
