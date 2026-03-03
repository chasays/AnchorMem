import type { AppConfig } from "../../config.js";
import type { EmbeddingProvider } from "../../types.js";
import { NoopEmbeddingProvider } from "./noop.js";
import { OpenAiCompatibleEmbeddingProvider } from "./openaiCompatible.js";

export function createEmbeddingProvider(config: AppConfig): EmbeddingProvider {
  if (
    config.openAiCompatApiKey &&
    config.openAiCompatBaseUrl &&
    config.openAiCompatEmbeddingModel
  ) {
    return new OpenAiCompatibleEmbeddingProvider({
      apiKey: config.openAiCompatApiKey,
      baseUrl: config.openAiCompatBaseUrl,
      model: config.openAiCompatEmbeddingModel,
      timeoutMs: config.openAiCompatTimeoutMs,
    });
  }

  return new NoopEmbeddingProvider();
}
