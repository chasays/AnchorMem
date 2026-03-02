import { normalizeVector } from "../../core/ranking.js";
import type { EmbeddingProvider } from "../../types.js";

interface OpenAiCompatibleEmbeddingConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export class OpenAiCompatibleEmbeddingProvider implements EmbeddingProvider {
  constructor(private readonly config: OpenAiCompatibleEmbeddingConfig) {}

  isEnabled(): boolean {
    return Boolean(
      this.config.baseUrl && this.config.apiKey && this.config.model,
    );
  }

  modelId(): string {
    return this.config.model;
  }

  async embed(text: string): Promise<number[]> {
    const response = await fetch(new URL("/embeddings", this.config.baseUrl), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.config.model,
        input: text,
      }),
    });

    if (!response.ok) {
      throw new Error(`Embedding request failed with status ${response.status}.`);
    }

    const payload = (await response.json()) as {
      data?: Array<{ embedding?: number[] }>;
    };
    const embedding = payload.data?.[0]?.embedding;

    if (!embedding || embedding.length === 0) {
      throw new Error("Embedding response did not include a vector.");
    }

    return normalizeVector(embedding);
  }
}
