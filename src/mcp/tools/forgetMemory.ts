import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { AppError } from "../../core/errors.js";
import type { MemoryService } from "../../types.js";
import { toolError, toolSuccess } from "../toolResult.js";

export function registerForgetMemoryTool(
  server: McpServer,
  service: MemoryService,
): void {
  server.tool(
    "forget_memory",
    {
      id: z.string(),
      mode: z.enum(["soft", "hard"]).optional(),
      reason: z.string().optional(),
    },
    async (args) => {
      try {
        const result = await service.forgetMemory(args);
        return toolSuccess(result);
      } catch (error) {
        if (error instanceof AppError) {
          return toolError(error.code, error.message, error.details);
        }
        return toolError("INTERNAL_ERROR", "forget_memory failed.");
      }
    },
  );
}
