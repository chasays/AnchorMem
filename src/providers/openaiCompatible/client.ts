import { z } from "zod";
import type { ExtractedCandidate } from "../../types.js";

export interface OpenAiCompatibleClientConfig {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
}

const EmbeddingPayloadSchema = z.object({
  data: z
    .array(
      z.object({
        embedding: z.array(z.number()).min(1),
      }),
    )
    .min(1),
});

const CompletionPayloadSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z
          .object({
            content: z.string().nullable().optional(),
          })
          .optional(),
      }),
    )
    .min(1),
});

const ExtractedCandidateSchema = z
  .array(
    z.object({
      kind: z.enum(["fact", "preference"]),
      content: z.string().min(1),
      confidence: z.number().min(0).max(1),
      evidence: z.string().min(1),
    }),
  )
  .max(5);

export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
}

export function buildOpenAiCompatibleUrl(
  baseUrl: string,
  endpoint: string,
): URL {
  return new URL(endpoint.replace(/^\/+/, ""), normalizeBaseUrl(baseUrl));
}

function stripMarkdownFences(text: string): string {
  return text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function parseEmbeddingPayload(payload: unknown): number[] {
  const parsed = EmbeddingPayloadSchema.parse(payload);
  return parsed.data[0]!.embedding;
}

export function parseExtractionPayload(payload: unknown): ExtractedCandidate[] {
  const parsed = CompletionPayloadSchema.parse(payload);
  const rawContent = parsed.choices[0]?.message?.content;

  if (!rawContent) {
    throw new Error("Extraction response did not contain any content.");
  }

  let extractedJson: unknown;
  try {
    extractedJson = JSON.parse(stripMarkdownFences(rawContent));
  } catch (error) {
    throw new Error(
      `Extraction response was not valid JSON: ${toErrorMessage(error)}`,
    );
  }

  return ExtractedCandidateSchema.parse(extractedJson);
}

export class OpenAiCompatibleClient {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly config: OpenAiCompatibleClientConfig) {
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  async postJson(endpoint: string, payload: Record<string, unknown>): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const response = await this.fetchImpl(
        buildOpenAiCompatibleUrl(this.config.baseUrl, endpoint),
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.config.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        },
      );

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        const suffix = errorText ? ` ${errorText}` : "";
        throw new Error(
          `OpenAI-compatible request failed with status ${response.status}.${suffix}`.trim(),
        );
      }

      return await response.json();
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === "AbortError" || error.message.toLowerCase().includes("abort"))
      ) {
        throw new Error(
          `OpenAI-compatible request to ${endpoint} timed out after ${this.config.timeoutMs}ms.`,
        );
      }

      throw error instanceof Error ? error : new Error(String(error));
    } finally {
      clearTimeout(timeout);
    }
  }
}
