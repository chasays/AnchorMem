import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { AppError } from "../../core/errors.js";
import type { MemoryService } from "../../types.js";
import {
  forgetMemoryInputSchema,
  forgetMemoryOutputSchema,
} from "../schemas.js";
import { toolError, toolSuccess } from "../toolResult.js";

export function registerForgetMemoryTool(
  server: McpServer,
  service: MemoryService,
): void {
  server.registerTool(
    "forget_memory",
    {
      description: "Soft-delete or hard-delete a memory.",
      inputSchema: forgetMemoryInputSchema,
      outputSchema: forgetMemoryOutputSchema,
    },
    async (args) => {
      try {
        const result = forgetMemoryOutputSchema.parse(
          await service.forgetMemory(args),
        );
        return toolSuccess(
          result,
          `Deleted memory ${result.id} with mode ${result.mode}.`,
        );
      } catch (error) {
        if (error instanceof AppError) {
          return toolError(error.code, error.message, error.details);
        }
        return toolError("INTERNAL_ERROR", "forget_memory failed.");
      }
    },
  );
}
