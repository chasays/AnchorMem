import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { AppError } from "../../core/errors.js";
import type { MemoryService } from "../../types.js";
import { toolError, toolSuccess } from "../toolResult.js";

export function registerExportMemoryTool(
  server: McpServer,
  service: MemoryService,
): void {
  server.tool(
    "export_memory",
    {
      format: z.literal("json").optional(),
      kinds: z
        .array(z.enum(["episode", "fact", "preference", "procedure"]))
        .optional(),
      includeDeleted: z.boolean().optional(),
      includeEvents: z.boolean().optional(),
      since: z.string().datetime().optional(),
    },
    async (args) => {
      try {
        const result = await service.exportMemory(args);
        return toolSuccess(result);
      } catch (error) {
        if (error instanceof AppError) {
          return toolError(error.code, error.message, error.details);
        }
        return toolError("INTERNAL_ERROR", "export_memory failed.");
      }
    },
  );
}
