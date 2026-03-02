import { createHash } from "node:crypto";

export function nowIso(): string {
  return new Date().toISOString();
}

export function contentHash(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function memoryTextForModels(title: string | null | undefined, content: string): string {
  return title ? `${title}\n\n${content}` : content;
}
