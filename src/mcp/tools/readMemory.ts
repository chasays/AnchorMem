import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { AppError } from "../../core/errors.js";
import type { MemoryService } from "../../types.js";
import { toolError, toolSuccess } from "../toolResult.js";

export function registerReadMemoryTool(
  server: McpServer,
  service: MemoryService,
): void {
  server.tool(
    "read_memory",
    {
      id: z.string().optional(),
      query: z.string().optional(),
      kinds: z
        .array(z.enum(["episode", "fact", "preference", "procedure"]))
        .optional(),
      tags: z.array(z.string()).optional(),
      limit: z.number().int().min(1).max(50).optional(),
      includeDeleted: z.boolean().optional(),
      includeHistory: z.boolean().optional(),
      timeFrom: z.string().datetime().optional(),
      timeTo: z.string().datetime().optional(),
      allowExternalModel: z.boolean().optional(),
    },
    async (args) => {
      try {
        const result = await service.readMemory(args);
        return toolSuccess(result);
      } catch (error) {
        if (error instanceof AppError) {
          return toolError(error.code, error.message, error.details);
        }
        return toolError("INTERNAL_ERROR", "read_memory failed.");
      }
    },
  );
}
