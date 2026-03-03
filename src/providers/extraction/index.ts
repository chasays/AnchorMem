import type { AppConfig } from "../../config.js";
import type { ExtractionProvider } from "../../types.js";
import { NoopExtractionProvider } from "./noop.js";
import { OpenAiCompatibleExtractionProvider } from "./openaiCompatible.js";

export function createExtractionProvider(config: AppConfig): ExtractionProvider {
  if (
    config.openAiCompatApiKey &&
    config.openAiCompatBaseUrl &&
    config.openAiCompatExtractionModel
  ) {
    return new OpenAiCompatibleExtractionProvider({
      apiKey: config.openAiCompatApiKey,
      baseUrl: config.openAiCompatBaseUrl,
      model: config.openAiCompatExtractionModel,
      timeoutMs: config.openAiCompatTimeoutMs,
    });
  }

  return new NoopExtractionProvider();
}
