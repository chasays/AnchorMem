import type { ExtractedCandidate, ExtractionProvider } from "../../types.js";

export class NoopExtractionProvider implements ExtractionProvider {
  isEnabled(): boolean {
    return false;
  }

  async extractCandidates(_text: string): Promise<ExtractedCandidate[]> {
    throw new Error("Extraction provider is disabled.");
  }

  modelId(): string {
    return "noop";
  }
}
