import type { ToolErrorCode } from "../types.js";

export class AppError extends Error {
  code: ToolErrorCode;
  details?: Record<string, unknown>;

  constructor(
    code: ToolErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.details = details;
  }
}
