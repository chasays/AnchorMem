import type { ToolErrorCode } from "../types.js";

export function toolSuccess<T extends object>(payload: T, summary: string) {
  return {
    structuredContent: payload as Record<string, unknown>,
    content: [
      {
        type: "text" as const,
        text: summary,
      },
    ],
  };
}

export function toolError(
  code: ToolErrorCode,
  message: string,
  details?: Record<string, unknown>,
) {
  const payload = {
    code,
    message,
    ...(details ? { details } : {}),
  };

  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}
