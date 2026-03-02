import type { ToolErrorCode } from "../types.js";

export function toolSuccess<T>(payload: T) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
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
