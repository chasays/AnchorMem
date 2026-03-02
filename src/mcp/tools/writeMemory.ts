import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { AppError } from "../../core/errors.js";
import type { MemoryService } from "../../types.js";
import { toolError, toolSuccess } from "../toolResult.js";

export function registerWriteMemoryTool(
  server: McpServer,
  service: MemoryService,
): void {
  server.tool(
    "write_memory",
    {
      kind: z.enum(["episode", "fact", "preference", "procedure"]),
      content: z.string(),
      title: z.string().optional(),
      canonicalKey: z.string().optional(),
      tags: z.array(z.string()).optional(),
      importance: z.number().int().min(1).max(5).optional(),
      sensitivity: z.enum(["low", "medium", "high"]).optional(),
      source: z
        .object({
          app: z.string().optional(),
          conversationId: z.string().optional(),
          messageId: z.string().optional(),
          uri: z.string().optional(),
          actor: z.string().optional(),
        })
        .optional(),
      metadata: z.record(z.string(), z.unknown()).optional(),
      extractCandidates: z.boolean().optional(),
      allowExternalModel: z.boolean().optional(),
    },
    async (args) => {
      try {
        const result = await service.writeMemory(args);
        return toolSuccess(result);
      } catch (error) {
        if (error instanceof AppError) {
          return toolError(error.code, error.message, error.details);
        }
        return toolError("INTERNAL_ERROR", "write_memory failed.");
      }
    },
  );
}
