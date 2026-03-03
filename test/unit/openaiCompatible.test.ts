import { describe, expect, it } from "vitest";
import {
  OpenAiCompatibleClient,
  buildOpenAiCompatibleUrl,
  parseEmbeddingPayload,
  parseExtractionPayload,
} from "../../src/providers/openaiCompatible/client.js";

describe("OpenAI-compatible client helpers", () => {
  it("preserves the /v1 prefix when joining endpoint paths", () => {
    const url = buildOpenAiCompatibleUrl(
      "https://example.com/custom/v1",
      "/embeddings",
    );

    expect(url.toString()).toBe("https://example.com/custom/v1/embeddings");
  });

  it("times out with a readable error", async () => {
    const client = new OpenAiCompatibleClient({
      apiKey: "test",
      baseUrl: "https://example.com/v1",
      timeoutMs: 10,
      fetchImpl: async (_url, init) =>
        await new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    });

    await expect(client.postJson("embeddings", {})).rejects.toThrow(/timed out/i);
  });

  it("rejects empty embedding vectors", () => {
    expect(() =>
      parseEmbeddingPayload({
        data: [{ embedding: [] }],
      }),
    ).toThrow();
  });

  it("accepts fenced JSON extraction output", () => {
    const extracted = parseExtractionPayload({
      choices: [
        {
          message: {
            content: "```json\n[{\"kind\":\"preference\",\"content\":\"Likes coffee\",\"confidence\":0.9,\"evidence\":\"Said they like coffee\"}]\n```",
          },
        },
      ],
    });

    expect(extracted).toEqual([
      {
        kind: "preference",
        content: "Likes coffee",
        confidence: 0.9,
        evidence: "Said they like coffee",
      },
    ]);
  });

  it("rejects malformed extraction JSON with a readable message", () => {
    expect(() =>
      parseExtractionPayload({
        choices: [
          {
            message: {
              content: "```json\n{not valid}\n```",
            },
          },
        ],
      }),
    ).toThrow(/valid JSON/i);
  });
});
