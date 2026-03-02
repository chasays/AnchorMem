import type { EmbeddingProvider } from "../../types.js";

export class NoopEmbeddingProvider implements EmbeddingProvider {
  isEnabled(): boolean {
    return false;
  }

  async embed(_text: string): Promise<number[]> {
    throw new Error("Embedding provider is disabled.");
  }

  modelId(): string {
    return "noop";
  }
}
