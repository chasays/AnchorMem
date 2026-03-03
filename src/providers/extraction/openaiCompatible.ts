import type { ExtractedCandidate, ExtractionProvider } from "../../types.js";
import {
  OpenAiCompatibleClient,
  parseExtractionPayload,
} from "../openaiCompatible/client.js";

interface OpenAiCompatibleExtractionConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

export class OpenAiCompatibleExtractionProvider implements ExtractionProvider {
  private readonly client: OpenAiCompatibleClient;

  constructor(private readonly config: OpenAiCompatibleExtractionConfig) {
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

  async extractCandidates(text: string): Promise<ExtractedCandidate[]> {
    const payload = await this.client.postJson("chat/completions", {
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
    });

    return parseExtractionPayload(payload);
  }
}
