import { z } from "zod";
import type { ExtractedCandidate, ExtractionProvider } from "../../types.js";

interface OpenAiCompatibleExtractionConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

const CandidateSchema = z
  .array(
    z.object({
      kind: z.enum(["fact", "preference"]),
      content: z.string().min(1),
      confidence: z.number().min(0).max(1).default(0.5),
      evidence: z.string().min(1),
    }),
  )
  .max(5);

function stripMarkdownFences(text: string): string {
  return text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
}

export class OpenAiCompatibleExtractionProvider implements ExtractionProvider {
  constructor(private readonly config: OpenAiCompatibleExtractionConfig) {}

  isEnabled(): boolean {
    return Boolean(
      this.config.baseUrl && this.config.apiKey && this.config.model,
    );
  }

  modelId(): string {
    return this.config.model;
  }

  async extractCandidates(text: string): Promise<ExtractedCandidate[]> {
    const response = await fetch(
      new URL("/chat/completions", this.config.baseUrl),
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: this.config.model,
          temperature: 0,
          messages: [
            {
              role: "system",
              content:
                "Extract up to 5 candidate long-term memories from the user text. Return only a JSON array. Each item must include kind (fact|preference), content, confidence (0-1), and evidence.",
            },
            {
              role: "user",
              content: text,
            },
          ],
        }),
      },
    );

    if (!response.ok) {
      throw new Error(
        `Candidate extraction failed with status ${response.status}.`,
      );
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const content = payload.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error("Extraction response did not contain any content.");
    }

    const parsed = CandidateSchema.parse(JSON.parse(stripMarkdownFences(content)));
    return parsed;
  }
}
