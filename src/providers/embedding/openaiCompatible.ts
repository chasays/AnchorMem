import { normalizeVector } from "../../core/ranking.js";
import type { EmbeddingProvider } from "../../types.js";
import {
  OpenAiCompatibleClient,
  parseEmbeddingPayload,
} from "../openaiCompatible/client.js";

interface OpenAiCompatibleEmbeddingConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

export class OpenAiCompatibleEmbeddingProvider implements EmbeddingProvider {
  private readonly client: OpenAiCompatibleClient;

  constructor(private readonly config: OpenAiCompatibleEmbeddingConfig) {
    this.client = new OpenAiCompatibleClient({
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      timeoutMs: config.timeoutMs,
    });
  }

  isEnabled(): boolean {
    return Boolean(
      this.config.baseUrl && this.config.apiKey && this.config.model,
    );
  }

  modelId(): string {
    return this.config.model;
  }

  async embed(text: string): Promise<number[]> {
    const payload = await this.client.postJson("embeddings", {
      model: this.config.model,
      input: text,
    });
    return normalizeVector(parseEmbeddingPayload(payload));
  }
}
